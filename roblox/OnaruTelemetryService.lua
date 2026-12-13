--!strict
--[[
  OnaruTelemetryService  (ServerScriptService / ModuleScript)

  Sends authenticated, sequenced match telemetry from a Roblox game server to
  ONARU ARENA. Server-side ONLY - never require this from a LocalScript.

  SETUP
  1. Game Settings > Security > Allow HTTP Requests = ON.
  2. Creator Hub > your experience > Secrets: add a secret named
     ONARU_TELEMETRY_SECRET whose value matches ONARU_TELEMETRY_SECRET on the
     Arena server (Vercel env). Roblox keeps the value out of the place file
     and out of logs; it is read with HttpService:GetSecret and never printed.
  3. Events are routed per type to https://arena.onaru.app/api/internal/* (events, results, snapshots, servers).

  USAGE (from your MatchManager / ScoreManager)
    local T = require(path.OnaruTelemetryService)
    T.start()                                   -- once per server
    T.matchInit("m-1042", { title="Crew Heist", map="Rivermont", crews={...} })
    T.matchStart("m-1042")
    T.scoreUpdate("m-1042", { {crew_id="alpha", score=3400}, {crew_id="bravo", score=2800} })
    T.highlight("m-1042", "Crew Alpha secured a major loot.")
    T.matchEnd("m-1042", finalCrews)

  PRIVACY: send crew aggregates and counts only. Never send Roblox usernames,
  user ids, chat, or anything about individual (possibly young) players.
]]

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local MessagingService = game:GetService("MessagingService")

local BASE = "https://arena.onaru.app/api/internal"
local ROUTES = { SERVER_REGISTER = "/servers/register", HEARTBEAT = "/servers/heartbeat", MATCH_SNAPSHOT = "/snapshots", MATCH_END = "/results" }   -- everything else goes to /events
local GAME_ID = "OMO_RUN"
local COMMAND_TOPIC = "onaru-arena-commands"   -- matches ROBLOX_MESSAGING_TOPIC on the Arena side

local CADENCE = { heartbeat = 15, playerCount = 5, timerSync = 10, snapshot = 30, scoreMin = 2 }
local MAX_RETRIES = 4
local QUEUE_LIMIT = 200

export type Crew = { crew_id: string, name: string?, score: number, objectives: number?, kills: number? }
export type MatchInfo = { title: string?, map: string?, crews: { Crew }? }

local Service = {}

local serverId: string = game.JobId ~= "" and game.JobId or ("studio-" .. HttpService:GenerateGUID(false))
local seq: { [string]: number } = {}
local matches: { [string]: { crews: { Crew }, info: MatchInfo, endsAt: number?, lastScoreAt: number, live: boolean } } = {}
local queue: { { body: { [string]: any }, tries: number } } = {}
local started = false

local function hasSecret(): boolean
	return (pcall(function() return HttpService:GetSecret("ONARU_TELEMETRY_SECRET") end))
end

local function humans(): number return #Players:GetPlayers() end

-- Provide this from your NPC system; default 0.
Service.aiCount = function(): number return 0 end

local function envelope(eventType: string, extra: { [string]: any }?): { [string]: any }
	local e: { [string]: any } = {
		schema_version = 1,
		event_id = HttpService:GenerateGUID(false),     -- reused on retry so the server dedupes
		event_type = eventType,
		game_id = GAME_ID,
		server_id = serverId,
		place_id = game.PlaceId,
		sent_at = DateTime.now():ToIsoDate(),
	}
	if extra then for k, v in extra do e[k] = v end end
	return e
end

local function matchEnvelope(eventType: string, matchId: string, extra: { [string]: any }?): { [string]: any }
	seq[matchId] = (seq[matchId] or 0) + 1
	local m = matches[matchId]
	local e = envelope(eventType, {
		match_id = matchId,
		sequence = seq[matchId],
		human_players = humans(),
		ai_participants = Service.aiCount(),
		map = m and m.info.map,
		title = m and m.info.title,
		remaining_seconds = m and m.endsAt and math.max(0, math.floor(m.endsAt - os.time())) or nil,
	})
	if extra then for k, v in extra do e[k] = v end end
	return e
end

local function send(body: { [string]: any }): boolean
	if not hasSecret() then warn("[Arena] ONARU_TELEMETRY_SECRET missing; telemetry disabled") return true end
	body.sent_at = DateTime.now():ToIsoDate()   -- refresh so retries stay inside the +/-120s skew window
	local ok, res = pcall(function()
		return HttpService:RequestAsync({
			Url = BASE .. (ROUTES[body.event_type] or "/events"), Method = "POST",
			Headers = { ["Content-Type"] = "application/json", ["Authorization"] = HttpService:GetSecret("ONARU_TELEMETRY_SECRET"):AddPrefix("Bearer ") },
			Body = HttpService:JSONEncode(body),
		})
	end)
	if not ok then return false end
	if res.Success then return true end
	-- 4xx (except 408/429) will never succeed on retry; drop them instead of looping.
	if res.StatusCode >= 400 and res.StatusCode < 500 and res.StatusCode ~= 408 and res.StatusCode ~= 429 then
		warn(("[Arena] telemetry rejected (%d) for %s"):format(res.StatusCode, tostring(body.event_type)))
		return true
	end
	return false
end

local function enqueue(body: { [string]: any })
	if #queue >= QUEUE_LIMIT then table.remove(queue, 1) end   -- shed oldest; snapshots re-sync state
	table.insert(queue, { body = body, tries = 0 })
end

local function pump()
	while started do
		local item = queue[1]
		if not item then task.wait(0.25) continue end
		if send(item.body) then
			table.remove(queue, 1)
		else
			item.tries += 1
			if item.tries >= MAX_RETRIES then table.remove(queue, 1) else task.wait(math.min(2 ^ item.tries, 15)) end
		end
	end
end

-- ---------------------------------------------------------------- public API

function Service.matchInit(matchId: string, info: MatchInfo)
	matches[matchId] = { crews = info.crews or {}, info = info, endsAt = nil, lastScoreAt = 0, live = false }
	enqueue(matchEnvelope("MATCH_INIT", matchId, { crews = info.crews }))
end

function Service.matchStart(matchId: string, durationSeconds: number?)
	local m = matches[matchId]; if not m then return end
	m.live = true
	if durationSeconds then m.endsAt = os.time() + durationSeconds end
	enqueue(matchEnvelope("MATCH_START", matchId, { crews = m.crews }))
end

function Service.scoreUpdate(matchId: string, crews: { Crew })
	local m = matches[matchId]; if not m then return end
	if os.clock() - m.lastScoreAt < CADENCE.scoreMin then m.crews = crews return end   -- coalesce bursts
	m.lastScoreAt = os.clock(); m.crews = crews
	enqueue(matchEnvelope("SCORE_UPDATE", matchId, { crews = crews }))
end

function Service.highlight(matchId: string, text: string)
	-- Public text only: crew names and objectives, never player names.
	enqueue(matchEnvelope("HIGHLIGHT", matchId, { text = string.sub(text, 1, 140) }))
end

function Service.matchEnd(matchId: string, finalCrews: { Crew })
	local m = matches[matchId]; if m then m.live = false end
	enqueue(matchEnvelope("MATCH_END", matchId, { crews = finalCrews }))
end

function Service.snapshot(matchId: string)
	local m = matches[matchId]; if not m then return end
	enqueue(matchEnvelope("MATCH_SNAPSHOT", matchId, { crews = m.crews, status = m.live and "LIVE" or "SCHEDULED" }))
end

function Service.start()
	if started or not RunService:IsServer() then return end
	started = true
	enqueue(envelope("SERVER_REGISTER", { human_players = humans(), ai_participants = Service.aiCount() }))
	task.spawn(pump)

	task.spawn(function()
		while started do
			task.wait(CADENCE.heartbeat)
			enqueue(envelope("HEARTBEAT", { human_players = humans(), ai_participants = Service.aiCount() }))
		end
	end)
	task.spawn(function()
		local tick = 0
		while started do
			task.wait(CADENCE.playerCount)
			tick += CADENCE.playerCount
			for id, m in matches do
				if m.live then
					enqueue(matchEnvelope("PLAYER_COUNT", id))
					if tick % CADENCE.timerSync == 0 then enqueue(matchEnvelope("TIMER_SYNC", id)) end
					if tick % CADENCE.snapshot == 0 then Service.snapshot(id) end
				end
			end
		end
	end)

	-- Open Cloud -> server commands (universe-messaging-service:publish). Optional.
	pcall(function()
		MessagingService:SubscribeAsync(COMMAND_TOPIC, function(msg)
			local ok, cmd = pcall(function() return HttpService:JSONDecode(msg.Data) end)
			if not ok or type(cmd) ~= "table" then return end
			if cmd.cmd == "REQUEST_SNAPSHOT" then
				if cmd.matchId then Service.snapshot(cmd.matchId) else for id in matches do Service.snapshot(id) end end
			end
		end)
	end)

	game:BindToClose(function()
		for id, m in matches do if m.live then enqueue(matchEnvelope("MATCH_SNAPSHOT", id, { crews = m.crews, status = "LIVE" })) end end
		local deadline = os.clock() + 8
		while #queue > 0 and os.clock() < deadline do task.wait(0.2) end
	end)
end

return Service
