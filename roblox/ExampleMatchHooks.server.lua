--!strict
--[[
  EXAMPLE ONLY - shows where the telemetry calls go. Adapt the marked lines to your
  real OMO RUN match/score code, then delete what you don't need.
  Place next to OnaruTelemetryService in ServerScriptService.
]]
local Telemetry = require(script.Parent.OnaruTelemetryService)
Telemetry.start()

-- Optional: report NPC count. Replace with however you count your AI runners.
Telemetry.aiCount = function(): number
	return #workspace:WaitForChild("NPCs"):GetChildren()   -- <-- ADAPT
end

local MatchHooks = {}

-- Call when a round is created (lobby ready, crews known). crew_id must be lowercase: alpha, bravo...
function MatchHooks.onMatchCreated(matchId: string, mapName: string)
	Telemetry.matchInit(matchId, {
		title = "Crew Heist", map = mapName,
		crews = {
			{ crew_id = "alpha", name = "Crew Alpha", score = 0 },
			{ crew_id = "bravo", name = "Crew Bravo", score = 0 },
		},
	})
end

-- Call when the round actually begins.
function MatchHooks.onMatchStarted(matchId: string, durationSeconds: number)
	Telemetry.matchStart(matchId, durationSeconds)
end

-- Call whenever a crew's score changes (safe to call often; it is rate-limited to every 2s).
function MatchHooks.onScoreChanged(matchId: string, alphaScore: number, bravoScore: number, alphaObjectives: number, bravoObjectives: number, alphaKills: number, bravoKills: number)
	Telemetry.scoreUpdate(matchId, {
		{ crew_id = "alpha", score = alphaScore, objectives = alphaObjectives, kills = alphaKills },
		{ crew_id = "bravo", score = bravoScore, objectives = bravoObjectives, kills = bravoKills },
	})
end

-- Public highlight text: crew + objective only. NEVER include a player's name.
function MatchHooks.onObjectiveCompleted(matchId: string, crewName: string, what: string)
	Telemetry.highlight(matchId, ("%s %s."):format(crewName, what))   -- e.g. "Crew Alpha secured a major loot."
end

-- Call once when time is up or a crew wins, with the FINAL scores.
function MatchHooks.onMatchEnded(matchId: string, alphaScore: number, bravoScore: number, alphaObjectives: number, bravoObjectives: number, alphaKills: number, bravoKills: number)
	Telemetry.matchEnd(matchId, {
		{ crew_id = "alpha", score = alphaScore, objectives = alphaObjectives, kills = alphaKills },
		{ crew_id = "bravo", score = bravoScore, objectives = bravoObjectives, kills = bravoKills },
	})
end

return MatchHooks
