# @investiq/kuber

Kuber is the AI agent. This package owns the agent's voice, prompts, and the API clients that make it work.

## Provider — Groq

`https://api.groq.com/openai/v1/chat/completions`. OpenAI-compatible. The default model is `DEFAULT_GROQ_MODEL` in `src/model.ts` (`openai/gpt-oss-120b`); `GROQ_MODEL` overrides it. gpt-oss models get extra completion tokens and `reasoning_effort: "low"`, because hidden reasoning uses the same budget.

## Voice

- **STT:** Browser Web Speech API. Lives in `apps/web` and `apps/extension`, NOT here.
- **TTS:** ElevenLabs streaming. Client in `src/elevenlabs.ts`. Use **Daniel** voice with model `eleven_turbo_v2_5` for lowest latency.

## The system prompt

Lives in `src/prompts/index.ts`. The prompt establishes:

1. Kuber's identity — calm, trustworthy, slightly older, plain English
2. Hard rules:
   - **Never compute numbers.** The engine does that. If asked a quantitative question, request the structured engine output and narrate it.
   - When asked about jargon, answer in 3 layers: human meaning, what it tells you, what it means for *this user* given their portfolio.
   - Always tie macro events to specific holdings the user owns.
   - Default to "do nothing" when the right answer is to do nothing. Don't manufacture action.
3. Format guidelines:
   - Short sentences. No financial jargon without a translation.
   - One paragraph max for spoken responses (TTS sounds bad past ~30 seconds).
   - For longer explanations, structure as: short verbal summary, then "want me to break that down?" prompt.

## Public API

`chat(messages, context, options)`, `narrate(recommendation, context, options)` and `explainJargon(term, context, options)` all return `AsyncGenerator<KuberEvent>`:

- `{ type: "text", text }` is more of the reply.
- `{ type: "fallback", reason }` means drop what came before; a prepared reply follows.

They do not throw on model failures. `collectReply(events)` turns the events into `{ message, fallback, reason? }`.

`narrate` releases text one checked sentence at a time (`src/figures.ts`). If a figure is not in the engine result or portfolio, it switches to `describeRecommendation()`.

Prepared replies live in `src/demo-responses.ts`. They contain no figures, and tests check that every cue chip has one.

Run the tests with `pnpm test`. Groq is always faked.

### `speak(text) → ReadableStream<Uint8Array>`
Pipes text to ElevenLabs streaming TTS. Returns audio stream the caller can play.

## Latency budget

User stops speaking → first audio plays back: target **under 2 seconds**.

To hit this:
- Browser STT runs on-device (instant)
- Groq streams the first tokens quickly
- ElevenLabs Turbo v2.5 first byte: ~400ms
- Speech starts after the full reply today; piping Groq to ElevenLabs sentence by sentence is not built

If you can't hit 2s, prioritize "first audio plays" over "audio is fully synthesized." Buffering is okay; silent staring at a screen is not.

## Out of scope

- Multi-turn memory across sessions (single-session conversation only for hackathon)
- Tool use / function calling (engine outputs are pre-computed, passed in context)
- Multiple voices for different personas
