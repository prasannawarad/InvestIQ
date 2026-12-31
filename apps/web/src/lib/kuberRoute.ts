/** Server side shared by the three Kuber text routes: whose data to use, and how to send the reply. */
import type { MarketContext, Portfolio, UserProfile } from "@investiq/data";
import demoMarketContext from "@investiq/data/fixtures/market_context.json";
import demoPortfolio from "@investiq/data/fixtures/portfolio.json";
import demoUserProfile from "@investiq/data/fixtures/user_profile.json";
import { collectReply, type KuberContext, type KuberEvent, type KuberOptions, type KuberWireEvent } from "@investiq/kuber";
import { corsHeaders } from "./apiRequest";
import { withDeadline } from "./deadline";
import { mapDashboardToMarketContext, mapDashboardToPortfolio, mapDashboardToUserProfile } from "./engineAdapter";
import { isLocalDemoMode } from "./localDemo";
import { allowLlmCall, clientKey } from "./rateLimit";
import type { DemoSnapshot } from "./requestSchemas";
import { getDashboardData } from "./supabaseData";
import { createSupabaseRouteClient } from "./supabaseRoute";

export const demoFixtureContext: KuberContext = {
  userProfile: demoUserProfile as UserProfile,
  portfolio: demoPortfolio as Portfolio,
  marketContext: demoMarketContext as MarketContext,
};

/** `source` travels with the reply, so the screen can say when an answer is not about the user's own money. */
export type KuberData = { context: KuberContext | undefined; source: "own" | "example" | "none" };

/**
 * A snapshot comes only from a browser in demo mode. It is always labelled as the example portfolio, and
 * it shapes nothing but that browser's own reply. Without one: the signed-in user's rows, or no portfolio.
 */
export async function resolveKuberContext(snapshot: DemoSnapshot | undefined): Promise<KuberData> {
  if (snapshot) return { context: snapshot, source: "example" };
  if (isLocalDemoMode) return { context: demoFixtureContext, source: "example" };
  try {
    const dashboard = await withDeadline(signedInDashboard(), 4_000);
    if (!dashboard) return { context: undefined, source: "none" };
    const context = {
      userProfile: mapDashboardToUserProfile(dashboard),
      portfolio: mapDashboardToPortfolio(dashboard),
      marketContext: mapDashboardToMarketContext(dashboard),
    };
    return { context, source: "own" };
  } catch (error) {
    console.warn("[kuber] no portfolio context:", error instanceof Error ? error.message : "unknown error");
    return { context: undefined, source: "none" };
  }
}

async function signedInDashboard() {
  const client = await createSupabaseRouteClient();
  const { data } = await client.auth.getUser();
  return data.user ? getDashboardData(client, data.user.id) : null;
}

export function kuberOptions(request: Request, tuning: { temperature: number; maxTokens: number }): KuberOptions {
  const apiKey = process.env.GROQ_API_KEY;
  return {
    groq: { apiKey, model: process.env.GROQ_MODEL, ...tuning },
    abortSignal: request.signal,
    // Only calls that would reach Groq count towards the limit.
    skipModel: apiKey && !allowLlmCall(clientKey(request)) ? "rate_limited" : undefined,
  };
}

/** SSE when the caller asked for it, otherwise `{ message, fallback, portfolio }`. */
export async function kuberResponse(
  events: AsyncGenerator<KuberEvent>,
  stream: boolean | undefined,
  portfolio: KuberData["source"],
): Promise<Response> {
  if (!stream) return Response.json({ ...(await collectReply(events)), portfolio }, { headers: corsHeaders });

  const encoder = new TextEncoder();
  const send = (event: KuberWireEvent) => encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(send({ portfolio }));
    },
    async pull(controller) {
      const { done, value } = await events.next();
      if (done) {
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      } else {
        controller.enqueue(send(value.type === "text" ? { t: value.text } : { fallback: value.reason }));
      }
    },
    async cancel() {
      await events.return(undefined);
    },
  });
  return new Response(body, {
    headers: {
      ...corsHeaders,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
    },
  });
}
