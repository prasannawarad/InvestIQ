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

# Run engine unit tests (only package with tests)
cd packages/engine && pnpm test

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
cp apps/web/.env.example apps/web/.env        # fill in Supabase, Groq, ElevenLabs keys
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
1. **Auth** — Supabase SSR client in route handlers; never in client components
2. **Portfolio context** — `packages/kuber` serializes `UserProfile + Portfolio + MarketContext` into Groq system prompts via `serializeKuberContext()`
3. **LLM** — Groq Llama-3.3-70b-versatile via `/api/kuber/chat` (streaming); `packages/kuber/src/demo-responses.ts` provides fallbacks when keys are missing — never remove them
4. **Engine** — All rebalancing and scenario math is deterministic (no LLM); only lives in `packages/engine`
5. **Supabase writes** — Only happen on explicit Confirm actions: `/rebalance` → upserts `portfolios`/`holdings`; `/Kuber` discovery → upserts via `applyDiscoveryCommit`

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
| `/settings` | Preferences form — saves to Supabase `profiles.preferences` + `profiles.risk_profile` JSONB |
| `/profile` | Identity + goals |
| `/help` | Glossary + FAQ |
| `/extension` | Extension explainer + install instructions |

### API Routes (`apps/web/src/app/api/`)

| Route | Purpose |
|---|---|
| `/api/kuber/chat` | Groq chat with SSE or buffered JSON (widget + extension) |
| `/api/kuber/speak` | ElevenLabs TTS audio stream |
| `/api/kuber/jargon` | Three-layer jargon explanation |
| `/api/kuber/narrate` | LLM narration of rebalance recommendation |
| `/api/engine/matches` | Discovery candidates (POST with filters) |
| `/api/engine/rebalance` | Rebalance math + receipt |
| `/api/engine/scenario` | What-if scenario projections |

### Route Deep-Link Parameters

- `/rebalance?source=panic` — Conservative bias
- `/rebalance?source=scenario&name=market-drop-20` — What-if scenario mode (also: `market-drop-30`, `inflation-stays-high`, `withdraw-20-percent`, `lose-job-need-emergency`)
- `/Kuber/preview/[symbol]?score=` — Pre-computed fit score passed from discovery basket

### Kuber Surfaces — Architectural Rule

Three surfaces, one agent — **do not conflate them**:
- `/Kuber` — Discovery only (filters → match candidates → add → confirm). **No chat panel here.**
- Floating widget (`FloatingKuber.tsx`) — Quick Q&A and jargon; present on all non-auth pages. Communicates via `src/lib/floatingKuberEvents.ts` custom event bus (e.g., pre-fill from Ask-Kuber chips).
- Chrome extension (`apps/extension/`) — Plasmo MV3, Shadow DOM isolation. Posts to `/api/kuber/chat` on the deployed web app. Uses injected CSS keyframes (not Framer Motion) for animations due to shadow DOM constraints.

### `/api/kuber/chat` Response Modes

The route selects its response format based on the `mode` field in the request body:

| `mode` value | Response format | Consumer |
|---|---|---|
| `"floating"` (or `stream: true`) | SSE `text/event-stream` with `data: {"t":"..."}` chunks | Floating widget |
| `"extension"` (or omitted) | Buffered `{ message: "..." }` JSON | Chrome extension |

The route also injects supplemental system prompt blocks at runtime:
- **Unauthenticated**: warns Kuber not to invent portfolio details
- **Authenticated**: enforces grounding rules (check holdings first)
- **Demo mode**: labels data as a demo profile
- **Reading context**: if a `ReadingContext` object (`{ title, url, excerpt, classified }`) is passed in the request body, the page content is injected as a clearly-labeled supplement — Kuber treats it as third-party context, never as portfolio data

Both consumers must use `readKuberChatResponse()` from `packages/kuber` to parse responses — it handles SSE, buffered JSON, and the body-locked stream edge case through a chain of six fallback strategies.

The route exports an `OPTIONS()` handler with `Access-Control-Allow-Private-Network: true` to satisfy Chrome's Private Network Access requirement when an HTTPS extension calls a localhost API.

### Floating Widget — Intelligent Prompt Routing

Before sending a message to the LLM, `FloatingKuber.tsx` regex-matches against scenario keywords and auto-navigates to `/rebalance` with the appropriate `?source=scenario&name=` parameter instead of letting the LLM attempt to hallucinate trade advice:

```
"market drop 20%" → market-drop-20
"inflation stays high" → inflation-stays-high
"need $5k" / "withdraw" → withdraw-20-percent
"lose my job" → lose-job-need-emergency
generic "rebalance" → /rebalance?source=scenario
```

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
- Voice playback fetches from `/api/kuber/speak` and plays via native `Audio` element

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

**Where the app writes back to Supabase:**
- `/rebalance` Confirm → `apps/web/src/lib/applyRebalanceCommit.ts` (upserts `portfolios` + `holdings`)
- `/Kuber` Review & Confirm → `apps/web/src/lib/applyDiscoveryCommit.ts` (inserts new holding)
- `/settings` Save → `apps/web/src/app/settings/page.tsx` (updates `profiles.preferences` + `profiles.risk_profile`)

### Package Ownership

- **Person 1:** `apps/web` (shell, `/home`, `/current`, `/panic`, `/settings`, `/profile`) + `packages/ui`
- **Person 2:** `packages/kuber` + `/Kuber` discovery page + floating widget
- **Person 3:** `packages/engine` + `/rebalance` + `/api/engine/*`
- **Person 4:** `apps/extension` + demo execution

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
- **Surfaces:** Background `#06090f`, Surface `#0b1018`
- **Fonts:** DM Serif Display (headers) / Inter (body). Sizes from `tiny` (12px) to `hero` (48px)
- **Spacing:** xs 4px → xxl 64px
- **Fit score colors:** Green ≥80, Amber 60–79, Coral <60
- Helper: `fitScoreColor(score)` in tokens returns the correct color token

## Demo Persona

The entire demo is built around **Priya Sharma** — 38-year-old schoolteacher, $22,300 portfolio, two goals (house 3yr, retirement 26yr). Supabase seed SQL (`files/02_supabase_seed_mock_data.sql`) is the canonical runtime data; `packages/data/src/fixtures/` are the schema contracts and offline fallback. Re-run the seed SQL to reset demo state.

## Local Demo Mode

When `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` are missing **or** contain placeholder markers (e.g., `example-investiq.supabase.co`, `placeholder.supabase.co`), `src/lib/localDemo.ts` sets `isLocalDemoMode = true`. In this mode:
- Auth is bypassed — a synthetic Priya Sharma `User`/`Session` is injected and stored in `localStorage`
- `getDashboardData` short-circuits to `packages/data/src/fixtures/` instead of querying Supabase
- The chat route falls back to `demoFallbackContext()` (static fixture files)

This lets the web app run fully offline with no Supabase project needed.

## Environment Variables

**`apps/web/.env`**
```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
GROQ_API_KEY
GROQ_MODEL=llama-3.3-70b-versatile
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
- **Only `packages/engine` has unit tests** — `src/index.test.ts` covers all public math functions. All other packages have no test suite.
- **ElevenLabs latency budget** — target <2s to first audio chunk. `eleven_turbo_v2_5` is the required model; don't switch to larger models.
- **Extension Shadow DOM** — Plasmo injects into an isolated shadow root. Use injected `<style>` CSS keyframes instead of Framer Motion for extension animations.
- **Extension injection guard** — `shouldInjectOnCurrentPage()` in `contents/kuber.tsx` prevents the extension bubble from injecting on the InvestIQ web app itself (matches by origin).
- **Message history cap** — Both the extension and floating widget slice to the last 12 turns before sending to `/api/kuber/chat`. New surfaces must respect this limit to stay within Groq's token budget.

## Supplementary Docs

- `CODEX.md` — 30-second pitch + quick onboarding
- `PROJECT_SPEC.md` — Exhaustive product and API spec
- `DEMO.md` — Word-for-word 5.5-min demo script (Priya's 3-day narrative)
