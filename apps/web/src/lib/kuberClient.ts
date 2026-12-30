/** Browser side of the Kuber routes. Demo mode adds the on-screen portfolio, which the server cannot see. */
import type { RebalanceRecommendation } from "@investiq/data";
import type { ScenarioResult } from "@investiq/engine";
import { streamKuberReply, type ChatMessage, type KuberReply } from "@investiq/kuber";
import { mapDashboardToMarketContext, mapDashboardToPortfolio, mapDashboardToUserProfile } from "./engineAdapter";
import { loadDemoDashboard } from "./demoStore";
import { isLocalDemoMode } from "./localDemo";
import type { DemoSnapshot, ReadingContext } from "./requestSchemas";

type OnUpdate = (reply: KuberReply) => void;

async function demoSnapshot(): Promise<DemoSnapshot | undefined> {
  if (!isLocalDemoMode) return undefined;
  const data = await loadDemoDashboard();
  return {
    userProfile: mapDashboardToUserProfile(data),
    portfolio: mapDashboardToPortfolio(data),
    marketContext: mapDashboardToMarketContext(data),
  };
}

async function askKuber(path: string, body: object, onUpdate?: OnUpdate, signal?: AbortSignal): Promise<KuberReply> {
  const timeout = AbortSignal.timeout(45_000);
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    body: JSON.stringify({ ...body, stream: true, demoSnapshot: await demoSnapshot() }),
  });
  return streamKuberReply(response, onUpdate);
}

export function streamChat(
  input: { messages: ChatMessage[]; context?: ReadingContext },
  onUpdate?: OnUpdate,
  signal?: AbortSignal,
): Promise<KuberReply> {
  return askKuber("/api/kuber/chat", { mode: "floating", ...input }, onUpdate, signal);
}

export function streamNarration(
  input: { recommendation: RebalanceRecommendation; scenario?: ScenarioResult },
  onUpdate?: OnUpdate,
  signal?: AbortSignal,
): Promise<KuberReply> {
  return askKuber("/api/kuber/narrate", input, onUpdate, signal);
}

export function streamJargon(term: string, onUpdate?: OnUpdate, signal?: AbortSignal): Promise<KuberReply> {
  return askKuber("/api/kuber/jargon", { term }, onUpdate, signal);
}
