import { computeGoalImpact, recommendRebalance } from "@investiq/engine";
import { parseBody } from "../../../../lib/apiRequest";
import { RebalanceRequestSchema } from "../../../../lib/requestSchemas";

export async function POST(request: Request) {
  const body = await parseBody(request, RebalanceRequestSchema);
  if (!body.ok) return body.response;
  const { portfolio, source, goals, target = portfolio.allocation.target_allocation } = body.data;

  const recommendation = recommendRebalance(portfolio, target, source);
  // Goals are stored apart from the portfolio, so the engine needs them passed in to show their impact.
  if (goals) recommendation.goal_impacts = computeGoalImpact(portfolio, recommendation.trades, goals);
  return Response.json({ recommendation });
}
