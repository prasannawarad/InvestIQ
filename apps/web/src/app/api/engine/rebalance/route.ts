import { recommendRebalance } from "@investiq/engine";
import { parseBody } from "../../../../lib/apiRequest";
import { RebalanceRequestSchema } from "../../../../lib/requestSchemas";

export async function POST(request: Request) {
  const body = await parseBody(request, RebalanceRequestSchema);
  if (!body.ok) return body.response;
  const { portfolio, source, goals, monthly_savings, target = portfolio.allocation.target_allocation } = body.data;
  return Response.json({
    recommendation: recommendRebalance(portfolio, target, source, { goals, monthlySavings: monthly_savings }),
  });
}
