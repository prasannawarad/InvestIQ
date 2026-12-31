# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

InvestIQ is a personal finance AI co-pilot built for the Goldman Sachs / UTD JSOM hackathon (May 2026). The central agent — **Kuber** — explains portfolios in plain language, suggests rebalancing, and provides contextual investing help across three surfaces: a discovery page (`/Kuber`), a floating widget on every page, and a Chrome extension overlay on third-party sites.

## Commands

```bash
# Install all workspace packages (pnpm required)
pnpm install

# Run all apps in dev mode (web on :3000, extension on :1012)
pnpm dev

# Type-check all packages
pnpm type-check

# Lint all packages
pnpm lint

# Build all packages
pnpm build

# Run all tests (engine, kuber, web lib + API routes)
pnpm test

# Extension only
pnpm dev:extension
pnpm build:extension

# Guided first-time setup (copies .env.example, installs deps)
pnpm setup:web
pnpm setup:extension
```

**First-time setup:**
```bash
pnpm install
cp apps/web/.env.example apps/web/.env        # optional: with no keys the app runs in demo mode
cp apps/extension/.env.example apps/extension/.env  # set PLASMO_PUBLIC_APP_URL
pnpm dev
```

## Monorepo Structure

```
apps/web/        # Next.js 16 App Router — main product UI + API routes
apps/extension/  # Plasmo Chrome MV3 extension — contextual chat overlay
packages/kuber/  # Groq streaming client, ElevenLabs TTS, system prompt, context serializer
packages/engine/ # Pure math — rebalancing, scenarios, trade generation (NO LLM calls)
packages/data/   # Zod schemas, mock fixtures, type contracts shared across all packages
packages/ui/     # Design tokens + shared React components
packages/config/ # Shared TypeScript config
```

## Architecture

### Data Flow
1. **Auth** — `@supabase/ssr` on both sides, so the session lives in cookies: `createBrowserClient` in `lib/supabase.ts`, a server client in route handlers. Checked with a faked network only, never against a real project
2. **Portfolio context** — `packages/kuber` serializes `UserProfile + Portfolio + MarketContext` into Groq system prompts via `serializeKuberContext()`
3. **LLM** — Groq, default model `DEFAULT_GROQ_MODEL` in `packages/kuber/src/model.ts` (`openai/gpt-oss-120b`), overridden by `GROQ_MODEL`. Live first; any failure falls back to `demo-responses.ts` or engine-written text — never remove those
4. **Engine** — All rebalancing and scenario math is deterministic (no LLM); only lives in `packages/engine`
5. **Writes** — All go through `apps/web/src/lib/dataStore.ts` (Supabase, or localStorage in demo mode), and only on an explicit Confirm or Save

### Web Routes (`apps/web/src/app/`)

| Path | Purpose |
|---|---|
| `/home` | Dashboard: hero sentence, stats, journey chart, ask-Kuber chips, holdings preview |
| `/current` | Holdings grid with per-holding fit scores |
| `/current/[symbol]` | Holding detail with "How this fits" panel |
| `/Kuber` | Discovery agent: filter → rank → basket → confirm |
| `/Kuber/preview/[symbol]` | Discovery preview research layout |
| `/rebalance` | Drift / scenario / panic modes with trade receipt |
| `/panic` | Calm full-page response to a market shock |
| `/settings` | Preferences, voice switch, and "Reset demo data" (demo mode only) |
| `/profile` | Edit finances; add, edit, delete goals (rules in `lib/profileForm.ts`) |
| `/help` | Glossary (`lib/glossary.ts`, shared with the (i) explanations) + FAQ |
| `/extension` | Extension explainer + install steps; download button only if a build exists on the server |

### API Routes (`apps/web/src/app/api/`)

| Route | Purpose |
|---|---|
| `/api/kuber/chat` | Groq chat with SSE or buffered JSON (widget + extension) |
| `/api/kuber/speak` | ElevenLabs TTS audio stream |
| `/api/kuber/jargon` | Three-layer jargon explanation (JSON, or SSE with `stream: true`) |
| `/api/kuber/narrate` | Number-checked narration of a recommendation (JSON, or SSE with `stream: true`) |
| `/api/engine/matches` | Discovery candidates (POST with filters) |
| `/api/engine/rebalance` | Rebalance math + receipt; send `goals` to get goal impacts |
| `/api/engine/scenario` | What-if scenario projections |
| `/api/status` | `{ app, demo, signedIn }` for the extension popup |
| `/api/extension/download` | Zips `apps/extension/build/chrome-mv3-prod`, or 404 |

### Route Deep-Link Parameters

- `/rebalance?source=panic` — Conservative bias
- `/rebalance?source=scenario&name=market-drop-20` — What-if scenario mode (also: `market-drop-30`, `inflation-stays-high`, `withdraw-20-percent`, `lose-job-need-emergency`)
- `/Kuber/preview/[symbol]?score=` — Pre-computed match score passed from discovery
- `/home?ask=...` — Opens the widget with a question filled in (used by `/panic`)

### Kuber Surfaces — Architectural Rule

Three surfaces, one agent — **do not conflate them**:
- `/Kuber` — Discovery only (filters → match candidates → add → confirm). **No chat panel here.**
- Floating widget (`FloatingKuber.tsx`) — Quick Q&A and jargon; hidden on `/Kuber`, `/rebalance` and `/panic`. Communicates via `src/lib/floatingKuberEvents.ts` custom event bus (e.g., pre-fill from Ask-Kuber chips).
- Chrome extension (`apps/extension/`) — Plasmo MV3, Shadow DOM isolation. Posts to `/api/kuber/chat` on the deployed web app. Uses injected CSS keyframes (not Framer Motion) for animations due to shadow DOM constraints.

### Kuber Route Replies

`chat`, `jargon` and `narrate` share `lib/kuberRoute.ts` and answer in one of two formats:

| Request | Response |
|---|---|
| `stream: true` | SSE: `{"t":"..."}` adds text, `{"fallback":"<reason>"}` means clear what was shown because a prepared reply follows, then `[DONE]` |
| otherwise (extension) | `{ message, fallback, reason? }` |

- Any Groq failure (no key, 404, 429, timeout, empty or cut-off reply) is a **200 with `fallback: true`**. Provider error text stays in `groq.ts`; only a reason code leaves it.
- Parse streams only with `streamKuberReply()` from `packages/kuber`. In the web app use `lib/kuberClient.ts`. The extension reads the JSON form.
- A `ReadingContext` (`{ title, url, excerpt, classified }`) in the chat body is quoted in the prompt as third-party text, never as portfolio data.
- `OPTIONS` sends `Access-Control-Allow-Private-Network: true` so an HTTPS extension page can call localhost.
- **Limits:** bodies over 100 KB get 413, schemas in `lib/requestSchemas.ts` give 400. `lib/rateLimit.ts` allows 20 LLM calls and 10 speech calls per IP per minute, counted in memory per server instance (best effort only). Over the LLM limit visitors get the prepared reply; over the speech limit, a 429.

### Number Check on Narration

`packages/kuber/src/figures.ts` holds narration back until a sentence is complete, then checks its dollar, percent and time figures, bare numbers, "from A to B" order, sooner/later, and simple buy/sell/tax claims against the engine result and portfolio. Anything it cannot check ("half", weeks, other currencies) is refused. One refusal stops the stream and the client gets `describeRecommendation()`, written by code. It is a filter, not a proof: a real figure in the wrong role can still pass. Chat and jargon rely on the prompt alone.

### Floating Widget — Prompt Routing

`lib/promptRouting.ts` sends what-if and rebalance requests ("what if markets drop 20%?", "should I rebalance?") to `/rebalance` before any LLM call. Questions that want an explanation ("how do I rebalance?", "is a 20% expense ratio bad?") stay in chat. Cases are listed in `promptRouting.test.ts`.

### Floating Widget — Custom Event Bus

`src/lib/floatingKuberEvents.ts` defines two events that decouple Kuber surfaces:
- `FLOATING_KUBER_VISIBILITY` (`detail: { open: boolean }`) — FloatingKuber dispatches this when the panel opens/closes so KuberOrb and JourneyAreaChart can pause/resume animations
- `"investiq:open-kuber"` — home page "Ask Kuber" chips dispatch this to pre-fill the widget's prompt input

### Chrome Extension — Persistence & Behavior

`contents/kuber.tsx` manages state that survives page navigation:
- **Chat history**: stored per-hostname via `saveChatSnapshot()` / `loadChatSnapshot()`; sliced to the last **12 turns** before sending to the API (respects Groq token budget)
- **Bubble position**: persisted via `saveBubblePosition()` with viewport collision detection
- Greeting message refreshes when the page fingerprint changes (SPA navigation detection)
- Unread dot appears when page context changes while the panel is collapsed
- Voice playback fetches from `/api/kuber/speak`; the popup has the on/off switch
- **No microphone, on purpose:** a content script would ask for it in the host site's name
- Requests carry no session, so with Supabase on, the extension still gets the demo portfolio

### Voice in the Web App

- **Input:** `lib/speechInput.ts` + `useSpeechInput.ts` (Web Speech API). The mic is hidden where unsupported, and the text goes into the box without being sent.
- **Playback:** `lib/useKuberVoice.ts`, started by a Listen button. It obeys the Settings voice switch.

### Supabase → Typed Schema Translation

`apps/web/src/lib/engineAdapter.ts` is the mandatory translation layer between raw Supabase JSONB rows (`SupabaseDashboardData`) and the typed `@investiq/data` schema (`UserProfile`, `Portfolio`, `MarketContext`). All three `mapDashboardTo*` functions live here. When Supabase columns change, this is the first file to update.

- `portfolio.summary.total_value` is intentionally overridden in `mapDashboardToPortfolio` to prefer the sum of `holdings[].current_value` when positive — prevents Kuber/engine/UI disagreement when the summary JSONB lags behind holdings.

### Supabase Tables

| Table | Notable columns |
|---|---|
| `profiles` | `app_user_id`, `name`, `age`, `risk_profile` JSONB, `preferences` JSONB |
| `goals` | `external_goal_id`, `target_amount`, `current_progress`, `target_date`, `priority`, `flexibility` |
| `portfolios` | `external_portfolio_id`, `as_of`, `summary`, `allocation`, `risk_metrics` |
| `holdings` | `symbol`, `asset_class`, `current_value`, `unrealized_pnl`, `weight_in_portfolio`, `metadata` |
| `market_contexts` | `as_of`, `market_snapshot` JSONB, `macro_context` JSONB |

All tables have RLS policies scoped to `auth.uid()`.

Schema + RLS: `files/01_supabase_schema_rls.sql`  
Seed data (Priya persona): `files/02_supabase_seed_mock_data.sql` — re-run to reset demo state. Demo credentials after seed: `priya.sharma@example.com` / `InvestIQDemo123!`

**Where the app saves data** (`lib/dataStore.ts` picks Supabase or the browser; pages never branch on demo mode):
- `/rebalance` Confirm → `applyRebalanceCommit.ts`
- `/Kuber` Review & Confirm → `applyDiscoveryCommit.ts`
- `/settings` Save → `savePreferences()`
- `/profile` → `updateFinancialContext()`, `addGoal()`, `updateGoal()`, `deleteGoal()`

Errors shown to people go through `lib/userError.ts`, so raw database text never reaches the page.

## Coding Standards

- TypeScript strict mode everywhere — no `any`, no silent schema mutations
- Zod first: all schema changes start in `packages/data`, then flow to consumers
- No LLM calls in `packages/engine` — engine is pure deterministic math
- No business logic in `apps/web` UI files — keep logic in packages
- `@investiq/ui/tokens` is the single source of truth for colors, spacing, and typography
- Supabase client: use SSR client (`@supabase/ssr`) in route handlers and server components; never expose service role key client-side
- Responsive layout: sidebar is `md:flex`-gated at 240px; all page `<main>` must use `px-4 py-10 md:ml-60 md:px-8 md:py-12` — never bare `ml-60`

## Design Tokens

Dark-first design system via `@investiq/ui/tokens` (injected as CSS variables in `apps/web/src/app/layout.tsx`):
- **Accent:** Teal `#2dd4bf`, Coral `#f08078`
- **Surfaces:** Background `#0b0d12`, Surface `#131722`
- **Fonts:** DM Serif Display (headers) / Inter (body). Sizes from `tiny` (12px) to `hero` (48px)
- **Spacing:** xs 4px → xxl 64px
- **Fit score colors:** Green ≥80, Amber 60–79, Coral <60
- Helper: `fitScoreColor(score)` in tokens returns the correct color token

## Demo Persona

The entire demo is built around **Priya Sharma** — 38-year-old schoolteacher in Dallas, $5,000 in 13 holdings, two goals (house 2029, retirement 2052). Supabase seed SQL (`files/02_supabase_seed_mock_data.sql`) is the canonical runtime data; `packages/data/src/fixtures/` are the schema contracts and offline fallback. Re-run the seed SQL to reset demo state.

## Local Demo Mode

On when `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` are missing or still placeholders, or when `NEXT_PUBLIC_DEMO_MODE=true` (`src/lib/localDemo.ts`). The app builds and runs with no env vars at all. In this mode:
- Sign-in is a synthetic Priya session flagged in `localStorage`. `supabase.ts` exports a stub that throws if used.
- `getDashboardData` returns the fixtures plus this browser's edits. `demoStore.ts` keeps them under `investiq:demo-data:v1`, checks them with Zod on read and falls back to the fixtures if they are broken. Bump the version when the shape changes. `resetDemoData()` clears them.
- The server cannot see localStorage, so `kuberClient.ts` sends the portfolio as `demoSnapshot` with each Kuber request. It is validated, and ignored when Supabase is configured. The extension has no snapshot, so it always gets the fixtures.
- The fixtures and the SQL seed hold the same $5,000 portfolio. Figures in `DEMO.md`, `README.md` and the spec come from running the engine on it, so re-check them after changing either.
- Example data, labelled in the UI: chart history, stock key stats, `/Kuber` investments. Notifications are never sent.

## Deployment

`apps/web/netlify.toml` holds the Netlify build settings. The site needs its package directory set to `apps/web` in the Netlify UI. Not verified on Netlify, and nothing is deployed now (the old Supabase project is gone).

## Environment Variables

**`apps/web/.env`** (all optional)
```
NEXT_PUBLIC_DEMO_MODE       # "true" forces demo mode even with Supabase set (read at build time)
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
GROQ_API_KEY
GROQ_MODEL                  # optional, default openai/gpt-oss-120b
ELEVENLABS_API_KEY
ELEVENLABS_VOICE_ID
ELEVENLABS_MODEL_ID=eleven_turbo_v2_5
NEXT_PUBLIC_APP_URL
```

**`apps/extension/.env`**
```
PLASMO_PUBLIC_APP_URL=http://localhost:3000   # web app the extension posts to
PLASMO_PUBLIC_EXTENSION_USER_NAME=Priya       # greeting name in the bubble panel
```

## Engine Math Reference (`packages/engine`)

All functions are deterministic — no LLM, no network, no unseeded randomness. Same inputs → same outputs.

| Export | Behavior |
|---|---|
| `recommendRebalance(portfolio, target, source)` | **Drift mode**: triggers when asset class deviates >5%, full rebalance. **Scenario mode**: gentler 0.85× adjustment. **Panic mode**: defensive 3% threshold, 0.6× trims |
| `simulateScenario(portfolio, scenario)` | Scenarios: `market-drop-20`, `market-drop-30`, `inflation-stays-high`, `withdraw-20-percent`, `lose-job-need-emergency` |
| `computeFitScore(holding, profile)` | Weighted: 40% risk alignment + 30% horizon fit + 20% concentration + 10% diversification |
| `computePortfolioHealth(portfolio, profile)` | Score 0–100: 60% avg fit score + 30% allocation alignment + 10% diversification breadth |
| `computeGoalImpact(portfolio, goal, postTradeAllocation)` | Projects months-to-target under post-trade allocation |
| `generateMatches(profile, filters)` | Ranks candidates from `universe.ts` by goal/risk/theme fit |

## Key Constraints

- **Demo-safe by default** — `packages/kuber/src/demo-responses.ts` fallbacks fire when Groq is unavailable. Do not remove them.
- **`packages/engine/src/universe.ts`** is intentionally fictional — it exists only for `generateMatches()` scoring on `/Kuber`. Never use it as real financial data.
- **Tests** — `packages/engine` (plain tsc + node script), `packages/kuber` and `apps/web/src/lib` (vitest, Groq always faked). No tests for React components, the extension, `packages/data` or `packages/ui`. CI (`.github/workflows/ci.yml`) runs type-check, lint, tests and an env-less web build.
- **Groq token limit** — gpt-oss-120b allows 8,000 tokens a minute on small plans, counting prompt + history + reply. Keep `prompts/index.ts` short; `chat()` trims history to 12,000 characters.
- **ElevenLabs latency budget** — target <2s to first audio chunk. `eleven_turbo_v2_5` is the required model; don't switch to larger models.
- **Extension Shadow DOM** — Plasmo injects into an isolated shadow root. Use injected `<style>` CSS keyframes instead of Framer Motion for extension animations.
- **Extension injection guard** — `shouldInjectOnCurrentPage()` in `contents/kuber.tsx` keeps the bubble off the InvestIQ web app (matches by origin) and off Gmail. Plasmo 0.90.5 silently drops `exclude_matches`, so do not rely on it.
- **Message history cap** — Both the extension and floating widget slice to the last 12 turns before sending to `/api/kuber/chat`. New surfaces must respect this limit to stay within Groq's token budget.

## Supplementary Docs

- `CODEX.md` — 30-second pitch + quick onboarding
- `PROJECT_SPEC.md` — Exhaustive product and API spec
- `DEMO.md` — 5.5-min demo script (Priya's 3-day narrative)
- `docs/screenshots/` — README images, taken in demo mode
