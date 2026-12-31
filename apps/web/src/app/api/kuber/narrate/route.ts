import { narrate } from "@investiq/kuber";
import { corsPreflight, parseBody } from "../../../../lib/apiRequest";
import { kuberOptions, kuberResponse, resolveKuberContext } from "../../../../lib/kuberRoute";
import { NarrateRequestSchema } from "../../../../lib/requestSchemas";

export const OPTIONS = corsPreflight;

export async function POST(request: Request) {
  const body = await parseBody(request, NarrateRequestSchema);
  if (!body.ok) return body.response;
  const { recommendation, scenario, stream, demoSnapshot } = body.data;

  const { context, source } = await resolveKuberContext(demoSnapshot);
  const options = kuberOptions(request, { temperature: 0.4, maxTokens: 700 });
  return kuberResponse(narrate(recommendation, context, { ...options, scenario }), stream, source);
}
