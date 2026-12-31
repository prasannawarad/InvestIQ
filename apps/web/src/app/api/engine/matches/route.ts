import { generateMatches } from "@investiq/engine";
import { parseBody } from "../../../../lib/apiRequest";
import { MatchesRequestSchema } from "../../../../lib/requestSchemas";

export async function POST(request: Request) {
  const body = await parseBody(request, MatchesRequestSchema);
  if (!body.ok) return body.response;
  const { filters, userProfile, portfolio } = body.data;
  return Response.json({ matches: generateMatches(filters, userProfile, portfolio) });
}
