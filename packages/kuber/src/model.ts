/** The only place the default model is named. `GROQ_MODEL` overrides it. */
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

/** gpt-oss models think first, and those hidden tokens are paid from the same completion budget. */
const REASONING_HEADROOM_TOKENS = 700;

export function resolveGroqModel(override?: string): string {
  return override?.trim() || DEFAULT_GROQ_MODEL;
}

export function completionOptions(model: string, replyTokens: number) {
  if (!model.includes("gpt-oss")) return { max_completion_tokens: replyTokens };
  return { max_completion_tokens: replyTokens + REASONING_HEADROOM_TOKENS, reasoning_effort: "low" as const };
}
