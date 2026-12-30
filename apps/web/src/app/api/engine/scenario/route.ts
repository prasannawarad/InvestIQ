import { computeGoalImpact, simulateScenario } from "@investiq/engine";
import { parseBody } from "../../../../lib/apiRequest";
import { ScenarioRequestSchema } from "../../../../lib/requestSchemas";

export async function POST(request: Request) {
  const body = await parseBody(request, ScenarioRequestSchema);
  if (!body.ok) return body.response;
  const { portfolio, goals, scenario } = body.data;
  return Response.json({
    scenario: { ...simulateScenario(portfolio, scenario), goal_impacts: computeGoalImpact(portfolio, [], goals) },
  });
}
