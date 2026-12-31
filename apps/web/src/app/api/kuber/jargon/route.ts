import { explainJargon } from "@investiq/kuber";
import { corsPreflight, parseBody } from "../../../../lib/apiRequest";
import { kuberOptions, kuberResponse, resolveKuberContext } from "../../../../lib/kuberRoute";
import { JargonRequestSchema } from "../../../../lib/requestSchemas";

export const OPTIONS = corsPreflight;

export async function POST(request: Request) {
  const body = await parseBody(request, JargonRequestSchema);
  if (!body.ok) return body.response;
  const { term, stream, demoSnapshot } = body.data;

  const { context, source } = await resolveKuberContext(demoSnapshot);
  const options = kuberOptions(request, { temperature: 0.35, maxTokens: 600 });
  return kuberResponse(explainJargon(term, context, options), stream, source);
}
