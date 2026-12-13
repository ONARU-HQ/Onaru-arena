--[[
  ArenaFeed  (ServerScriptService, next to MatchLoop / TelemetryService; ModuleScript)

  Sends OMO RUN match results to ONARU ARENA so spectators can predict and watch live.
  Separate from TelemetryService (which writes to your own Supabase): this one sends crew totals only.

  PRIVACY: only crew name, crew score and crew kills are sent. No user ids, no usernames, no positions.
  Matches with no real player seated (computer crews only) are sent too, so people can predict them;
  nothing here reads anything back into the match, so predictions can never change a result.

  SETUP
  1. Game Settings > Security > Allow HTTP Requests = ON.
  2. Creator Hub > Secrets: ONARU_TELEMETRY_SECRET (same value as the Vercel env var of that name).
  3. In MatchLoop.server.luau:
       near the top, after "Telemetry.Start()":
         local ArenaFeed = require(script.Parent.ArenaFeed)
         ArenaFeed.Start()
       in fireMatchEvent, right after the line  pcall(Telemetry.OnMatchFeed, ...):
         pcall(ArenaFeed.OnMatchFeed, eventName, match, payload, stats)
]]

local HttpService = game:GetService("HttpService")
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")

local BASE = "https://arena.onaru.app/api/internal"
local GAME_ID = "OMO_RUN"
local SECRET_NAME = "ONARU_TELEMETRY_SECRET"
local ROUTES = {
	SERVER_REGISTER = "/servers/register",
	HEARTBEAT = "/servers/heartbeat",
	MATCH_INIT = "/events",
	MATCH_START = "/events",
	SCORE_UPDATE = "/events",
	MATCH_SNAPSHOT = "/snapshots",
	MATCH_END = "/results",
}
local HEARTBEAT_SECONDS = 15
local MAX_RETRIES = 4
local QUEUE_LIMIT = 200
local SCORE_MIN_SECONDS = 2

local Feed = {}
local started = false
local queue = {}
local seq = {}      -- match id -> last sequence number
local last = {}     -- match id -> {key = string, at = os.clock()} of the last score sent
local serverId = (game.JobId ~= "" and game.JobId) or ("studio-" .. HttpService:GenerateGUID(false))

local function slug(name)
	return (tostring(name):lower():gsub("[^a-z0-9_-]", "")):sub(1, 40)
end

local function now()
	return DateTime.now():ToIsoDate()
end

local function enqueue(eventType, extra)
	local body = {
		schema_version = 1,
		event_id = HttpService:GenerateGUID(false):gsub("[{}]", ""),
		event_type = eventType,
		game_id = GAME_ID,
		server_id = (serverId:gsub("[^%w%-_.:]", "")):sub(1, 100),
		place_id = game.PlaceId,
		sent_at = now(),
	}
	for k, v in pairs(extra or {}) do
		body[k] = v
	end
	if #queue >= QUEUE_LIMIT then
		table.remove(queue, 1)
	end
	table.insert(queue, { body = body, tries = 0 })
end

local function send(item)
	local ok, secret = pcall(function()
		return HttpService:GetSecret(SECRET_NAME)
	end)
	if not ok then
		warn("[ArenaFeed] Secret " .. SECRET_NAME .. " is missing; not sending")
		return true
	end
	item.body.sent_at = now() -- retries stay inside the server's clock window
	local okReq, res = pcall(function()
		return HttpService:RequestAsync({
			Url = BASE .. (ROUTES[item.body.event_type] or "/events"),
			Method = "POST",
			Headers = {
				["Content-Type"] = "application/json",
				["Authorization"] = secret:AddPrefix("Bearer "),
			},
			Body = HttpService:JSONEncode(item.body),
		})
	end)
	if not okReq then
		return false
	end
	if res.Success then
		return true
	end
	if res.StatusCode >= 400 and res.StatusCode < 500 and res.StatusCode ~= 408 and res.StatusCode ~= 429 then
		warn(("[ArenaFeed] rejected (%d) %s: %s"):format(res.StatusCode, item.body.event_type, tostring(res.Body):sub(1, 160)))
		return true -- retrying will not help
	end
	return false
end

local function pump()
	while started do
		local item = queue[1]
		if not item then
			task.wait(0.25)
		elseif send(item) then
			table.remove(queue, 1)
		else
			item.tries += 1
			if item.tries >= MAX_RETRIES then
				table.remove(queue, 1)
			else
				task.wait(math.min(2 ^ item.tries, 15))
			end
		end
	end
end

local function nextSeq(matchId)
	seq[matchId] = (seq[matchId] or 0) + 1
	return seq[matchId]
end

-- Crew totals from the match: banked score (kills pay into it in Shootout) and kills, summed per crew.
local function crewsOf(match, payload, statRows)
	local kills = {}
	for _, row in pairs(statRows or {}) do
		if row.crew then
			kills[row.crew] = (kills[row.crew] or 0) + math.max(0, math.floor(row.kills or 0))
		end
	end
	local crews = {}
	for _, side in ipairs({ "Blue", "Yellow" }) do
		local name = match.names and match.names[side]
		table.insert(crews, {
			crew_id = slug(side),
			name = type(name) == "string" and name:sub(1, 60) or side,
			score = math.max(0, math.floor((payload.Scores and payload.Scores[side]) or 0)),
			kills = math.min(100000, kills[side] or 0),
		})
	end
	return crews
end

local function counts(match)
	local humans, bots = 0, 0
	for _, crew in pairs(match.crews or {}) do
		humans += #crew.humans
		bots += #crew.bots
	end
	return humans, bots
end

local function matchEvent(eventType, match, payload, statRows)
	local matchId = tostring(match.id):gsub("[^%w_.:-]", "")
	local humans, bots = counts(match)
	local remaining
	if type(payload.EndsAt) == "number" then
		remaining = math.max(0, math.floor(payload.EndsAt - os.time()))
	end
	enqueue(eventType, {
		match_id = matchId,
		sequence = nextSeq(matchId),
		map = type(payload.Map) == "string" and payload.Map:sub(1, 60) or nil,
		title = ("Crew Heist " .. tostring(payload.Mode or "")):sub(1, 80),
		remaining_seconds = remaining,
		human_players = math.min(200, humans),
		ai_participants = math.min(500, bots),
		crews = crewsOf(match, payload, statRows),
	})
end

-- Called from MatchLoop's fireMatchEvent with eventName MatchStarted / MatchUpdated / MatchEnded.
function Feed.OnMatchFeed(eventName, match, payload, statRows)
	if not started or not match or not match.id then
		return
	end
	payload = type(payload) == "table" and payload or {}
	local id = tostring(match.id)
	if eventName == "MatchStarted" then
		matchEvent("MATCH_INIT", match, payload, statRows)
		matchEvent("MATCH_START", match, payload, statRows)
		last[id] = { key = "", at = os.clock() }
	elseif eventName == "MatchUpdated" then
		local state = last[id]
		if not state then
			return
		end
		local crews = crewsOf(match, payload, statRows)
		local key = ""
		for _, c in ipairs(crews) do
			key ..= c.crew_id .. ":" .. c.score .. ":" .. c.kills .. ";"
		end
		if key ~= state.key and os.clock() - state.at >= SCORE_MIN_SECONDS then
			state.key, state.at = key, os.clock()
			matchEvent("SCORE_UPDATE", match, payload, statRows)
		end
	elseif eventName == "MatchEnded" then
		matchEvent("MATCH_END", match, payload, statRows)
		last[id] = nil
		task.delay(60, function()
			seq[tostring(match.id):gsub("[^%w_.:-]", "")] = nil
		end)
	end
end

function Feed.Start()
	if started or not RunService:IsServer() then
		return
	end
	started = true
	enqueue("SERVER_REGISTER", { human_players = #Players:GetPlayers() })
	task.spawn(pump)
	task.spawn(function()
		while started do
			task.wait(HEARTBEAT_SECONDS)
			enqueue("HEARTBEAT", { human_players = #Players:GetPlayers() })
		end
	end)
end

return Feed
