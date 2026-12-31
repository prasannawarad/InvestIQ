// Kuber: InvestIQ's AI guide. Groq chat, prepared fallbacks, number checks and ElevenLabs speech.

import type { RebalanceRecommendation } from "@investiq/data";
import { jargonFallbackReply, kuberFallbackReply } from "./demo-responses";
import { describeRecommendation } from "./describe-recommendation";
import { streamElevenLabsSpeech } from "./elevenlabs";
import { collectAllowedFigures, UnverifiedFigureError, verifiedSentences, type ScenarioSummary } from "./figures";
import { GroqError, streamGroqChat, type GroqFailure, type GroqRuntimeConfig } from "./groq";
import { KUBER_JARGON_PROMPT, KUBER_NARRATION_PROMPT, KUBER_FINAL_RULES, KUBER_SYSTEM_PROMPT } from "./prompts";
import { serializeKuberContext } from "./serialize-context";
import type { KuberContext } from "./types";

export type { KuberContext } from "./types";
export type { ScenarioSummary } from "./figures";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export type FallbackReason = GroqFailure | "unverified_numbers";

/** `fallback` means: drop any text already received, a prepared reply comes next. */
export type KuberEvent = { type: "text"; text: string } | { type: "fallback"; reason: FallbackReason };

export type KuberOptions = {
  groq: GroqRuntimeConfig;
  supplementalSystemBlocks?: string[];
  abortSignal?: AbortSignal;
  /** Skip the model and use the prepared reply, for example when this visitor is over the request limit. */
  skipModel?: FallbackReason;
};

/** About 3,000 tokens of history, so a long chat still fits Groq's per-minute token limit. */
const MAX_HISTORY_CHARS = 12_000;

function recentTurns(messages: ChatMessage[]): ChatMessage[] {
  const kept: ChatMessage[] = [];
  let used = 0;
  for (const message of [...messages].reverse()) {
    used += message.content.length;
    if (kept.length > 0 && used > MAX_HISTORY_CHARS) break;
    kept.unshift(message);
  }
  return kept;
}

function systemPrompt(context: KuberContext | undefined, blocks: string[] = []): string {
  return [KUBER_SYSTEM_PROMPT, context ? serializeKuberContext(context) : "", ...blocks, KUBER_FINAL_RULES]
    .map((block) => block.trim())
    .filter(Boolean)
    .join("\n\n");
}

/** Every Kuber reply goes through here: live text if it works, the prepared reply if anything goes wrong. */
async function* withFallback(
  live: () => AsyncIterable<string>,
  preparedReply: string,
  options: KuberOptions,
): AsyncGenerator<KuberEvent> {
  let reason = options.skipModel;
  if (!reason) {
    try {
      for await (const text of live()) yield { type: "text", text };
      return;
    } catch (error) {
      if (options.abortSignal?.aborted) return;
      reason = error instanceof GroqError || error instanceof UnverifiedFigureError ? error.reason : "unavailable";
      // Reason codes and status only; provider messages are dropped inside groq.ts.
      if (reason !== "no_key") console.warn("[kuber]", error instanceof Error ? error.message : reason);
    }
  }
  yield { type: "fallback", reason };
  yield { type: "text", text: preparedReply };
}

export function chat(
  messages: ChatMessage[],
  context: KuberContext | undefined,
  options: KuberOptions,
): AsyncGenerator<KuberEvent> {
  const lastUser = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  return withFallback(
    () =>
      streamGroqChat(
        systemPrompt(context, options.supplementalSystemBlocks),
        recentTurns(messages),
        options.groq,
        options.abortSignal,
      ),
    kuberFallbackReply(lastUser),
    options,
  );
}

/** Narration is released one checked sentence at a time; see `figures.ts`. */
export function narrate(
  recommendation: RebalanceRecommendation,
  context: KuberContext | undefined,
  options: KuberOptions & { scenario?: ScenarioSummary },
): AsyncGenerator<KuberEvent> {
  const { scenario } = options;
  return withFallback(
    () =>
      verifiedSentences(
        streamGroqChat(
          systemPrompt(context, [
            KUBER_NARRATION_PROMPT(JSON.stringify({ recommendation, scenario })),
            ...(options.supplementalSystemBlocks ?? []),
          ]),
          [{ role: "user", content: "Explain this recommendation to me in plain English." }],
          options.groq,
          options.abortSignal,
        ),
        collectAllowedFigures(recommendation, scenario, context),
      ),
    describeRecommendation(recommendation, scenario),
    options,
  );
}

export function explainJargon(
  term: string,
  context: KuberContext | undefined,
  options: KuberOptions,
): AsyncGenerator<KuberEvent> {
  return withFallback(
    () =>
      streamGroqChat(
        systemPrompt(context, [KUBER_JARGON_PROMPT(term), ...(options.supplementalSystemBlocks ?? [])]),
        [{ role: "user", content: `Explain this term plainly: "${term}"` }],
        options.groq,
        options.abortSignal,
      ),
    jargonFallbackReply(term),
    options,
  );
}

/** Collects an event stream into one reply, for callers that want plain JSON. */
export async function collectReply(
  events: AsyncIterable<KuberEvent>,
): Promise<{ message: string; fallback: boolean; reason?: FallbackReason }> {
  let message = "";
  let reason: FallbackReason | undefined;
  for await (const event of events) {
    if (event.type === "fallback") {
      message = "";
      reason = event.reason;
    } else message += event.text;
  }
  return { message: message.trim(), fallback: reason !== undefined, ...(reason ? { reason } : {}) };
}

export type SpeakEnv = {
  apiKey: string;
  voiceId: string;
  modelId?: string;
};

export function speak(text: string, env: SpeakEnv): Promise<ReadableStream<Uint8Array>> {
  return streamElevenLabsSpeech({
    apiKey: env.apiKey.trim(),
    voiceId: env.voiceId.trim(),
    modelId: env.modelId,
    text,
  });
}

export { describeRecommendation };
export { DEFAULT_GROQ_MODEL, resolveGroqModel } from "./model";
export { demoChatFallback, demoJargonFallback, jargonFallbackReply, kuberFallbackReply } from "./demo-responses";
export * from "./cue-chips";
export { streamKuberReply, type KuberReply, type KuberWireEvent, type PortfolioSource } from "./read-chat-response";
