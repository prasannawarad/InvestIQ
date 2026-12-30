# InvestIQ

Portfolio management for beginner investors. Built for the Goldman Sachs / UTD JSOM hackathon, May 2026.

InvestIQ helps a non-savvy user track investments, understand risk in plain language, and rebalance with confidence — including during scary headlines. **Kuber** is the AI guide woven through every surface: a calm, patient narrator who never uses jargon without translating it.

The product is intentionally narrow: it follows one user (Priya, a 38-year-old teacher with a $5,000 portfolio, a house goal for 2029 and a retirement goal for 2052) through a three-day demo arc covering education, exploration, and a market shock.

![Home page with total value, today's change and health score](docs/screenshots/home.png)

## Status

**There is no live demo right now.** The old hosting is down because its Supabase project no longer exists. Everything below runs locally with no keys: `pnpm install && pnpm dev`, then "Enter demo account".

| | |
|---|---|
| Works with no keys | Every page, all portfolio math, saving edits in your browser, prepared Kuber answers (labelled as such) |
| Needs a Groq key | Live Kuber answers |
| Needs ElevenLabs keys | Hearing Kuber (the Listen buttons) |
| Built, not checked against the real service | Supabase sign-in and saving, Groq and ElevenLabs since the December 2026 rewrite, Netlify settings |
| Example data | News items, chart history, stock key stats, and every investment on `/Kuber` |
| Not built | Notifications (the preference is saved, nothing is sent), brokerage connections, live prices |

| Rebalance receipt | A holding explained |
|---|---|
| ![Rebalance page for a 20% market drop, with trades and before/after charts](docs/screenshots/rebalance.png) | ![Holding page with fit, tax and a jargon explanation](docs/screenshots/holding.png) |
| **Finding investments** | **Kuber on a news page (extension)** |
| ![Kuber page with ranked matches](docs/screenshots/discovery.png) | ![Extension panel open on a test article](docs/screenshots/extension.png) |

More: [Kuber widget](docs/screenshots/kuber-widget.png), [profile](docs/screenshots/profile.png), [phone view](docs/screenshots/home-mobile.png). All were taken in demo mode with no keys, so Kuber's replies are the prepared ones.

---

## Table of contents

- [Status](#status)
- [What it does](#what-it-does)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Running the apps](#running-the-apps)
- [Routes and APIs](#routes-and-apis)
- [Packages reference](#packages-reference)
- [Supabase setup](#supabase-setup)
- [Demo data and the Priya narrative](#demo-data-and-the-priya-narrative)
- [Scoring rubric](#scoring-rubric)
- [Team](#team)
- [Conventions](#conventions)

---

## What it does

InvestIQ has three Kuber-powered surfaces and one shared portfolio engine.

**Web app surfaces**
- `/home` — dashboard with a plain-language hero sentence, three core stats, a journey chart, ask-Kuber prompt chips, and a holdings preview.
- `/current` — holdings grid with per-holding fit scores; click through to `/current/[symbol]` for a detail page that explains *why* a holding fits (or doesn't) the user's risk profile, horizon, and goals.
- `/Kuber` — discovery agent. Filter by goal, risk, and theme; the engine returns ranked candidates with a `why_match` rationale; tap one for `/Kuber/preview/[symbol]` (research layout); add to a basket and **Review & Confirm** saves the new holdings.
- `/rebalance` — three modes (drift, scenario, panic) with a transparent trade receipt: tax cost, fees, and projected goal impact. Every trade has a "Why this trade" expansion. Nothing is saved until you confirm.
- `/panic` — calm full-page response to a market shock. The default message is "Take a breath. Most of the time, the right thing to do is nothing."
- `/settings` — tone, notification preference, voice on/off and risk level. In demo mode it can also reset the demo data.
- `/profile` — edit your finances; add, edit and delete goals.
- `/help`, `/extension` — glossary and FAQ, and the extension explainer with install steps.

**Floating Kuber widget** — a chat bubble at the bottom right of every page except `/Kuber`, `/rebalance` and `/panic`. It streams replies from Groq, takes speech input where the browser supports it, and can read replies aloud with ElevenLabs.

**Chrome extension** — a Plasmo MV3 build that puts a Kuber button and panel on web pages (not on Gmail or InvestIQ itself). It calls the web app's `/api/kuber/*` endpoints with a short part of the page, so Kuber can answer "what does this mean for my portfolio?" while the user reads the news.

**Engine** — deterministic portfolio math (no LLM, no unseeded RNG). Computes drift, simulates scenarios, generates rebalance recommendations, ranks discovery matches, and projects months-to-goal under post-trade allocation.

---

## Architecture

```
                      ┌───────────────────────────────┐
                      │         Supabase              │
                      │  auth · profiles · goals      │
                      │  portfolios · holdings        │
                      │  market_contexts · RLS        │
                      └──────────────┬────────────────┘
                                     │
                ┌────────────────────┼────────────────────┐
                │                    │                    │
        ┌───────▼────────┐   ┌───────▼────────┐   ┌──────▼─────────┐
        │  apps/web      │   │ apps/extension │   │  packages/     │
        │  Next.js 16    │   │ Plasmo MV3     │   │  engine        │
        │  App Router    │   │ React content  │   │  (math, no LLM)│
        │                │   │ script + popup │   │                │
        │  /api/engine/* │◄──┤                │   └────────────────┘
        │  /api/kuber/*  │◄──┘                            ▲
        │                │                                │
        └───────┬────────┘                                │
                │                                         │
                │   uses ────────────────────────────────►│
                │
        ┌───────▼─────────────────────────────────────────┐
        │  packages/kuber                                 │
        │  Groq streaming chat · ElevenLabs TTS           │
        │  system prompt · context serialization          │
        └─────────────────────────────────────────────────┘
```

Three rules the architecture enforces:
1. **Engine is deterministic.** No LLM calls inside `packages/engine`. Same inputs → same outputs.
2. **LLM is in one place.** `packages/kuber` owns Groq, ElevenLabs, the system prompt, and demo fallbacks. Web and extension both consume it through the same `/api/kuber/*` routes.
3. **One data store.** Pages save through `apps/web/src/lib/dataStore.ts`, which uses Supabase when it is configured and the browser's localStorage in demo mode.

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Web framework | Next.js 16 (App Router, Turbopack) | Server components for Supabase SSR, route handlers for `/api/*` |
| UI | Tailwind 4 + shadcn-style components | Fast iteration, dark-first palette in `@investiq/ui` tokens |
| Charts | Recharts | Sparklines, area charts on `/home` and `/rebalance` |
| Motion / toasts | `framer-motion` + `sonner` | Staggered dashboards, KuberOrb, themed toasts |
| Auth | Supabase Auth (email/password + Google OAuth) | Cookie-based SSR via `@supabase/ssr` |
| Database | Supabase Postgres with RLS | Row-level isolation per user |
| LLM | Groq, default `openai/gpt-oss-120b` | OpenAI-compatible streaming API, low latency |
| Voice | Web Speech API (input, web app only) + ElevenLabs (playback) | No speech model of our own to run |
| Extension | Plasmo 0.90.5 (Chrome MV3) | React content script + popup with hot reload |
| Build | Turborepo + pnpm workspaces | Parallel dev, shared TS config, workspace deps |
| Lang | TypeScript 5 (strict) across all packages | One type system end-to-end |

---

## Repository layout

```
InvestIQ/
├── apps/
│   ├── web/                         # Next.js 16 App Router
│   │   └── src/
│   │       ├── app/                 # Routes, layouts, /api/* handlers
│   │       ├── app/components/      # Web-only components (AppShell, FloatingKuber, etc.)
│   │       └── lib/                 # Supabase clients, applyRebalanceCommit, applyDiscoveryCommit
│   └── extension/                   # Plasmo Chrome MV3
│       ├── popup.tsx                # Toolbar popup
│       ├── background.ts            # Service worker
│       ├── contents/kuber.tsx       # Content script that injects the bubble
│       ├── components/              # KuberBubble, KuberPanel
│       └── lib/                     # page-context, storage, classify
├── packages/
│   ├── ui/                          # Design tokens (colors, typography, spacing)
│   ├── kuber/                       # Groq client, ElevenLabs client, prompts, demo fallbacks
│   ├── engine/                      # Deterministic portfolio math + tests
│   ├── data/                        # Zod schemas + demo fixtures (Priya)
│   └── config/                      # Shared tsconfig.base.json
├── files/
│   ├── 01_supabase_schema_rls.sql   # Schema + RLS policies
│   ├── 02_supabase_seed_mock_data.sql  # Priya seed (auth.users + portfolio)
│   ├── portfolio.json               # Reference fixture
│   ├── user_profile.json
│   └── market_context.json
├── hand-drawn-references/           # Design sketches
├── scripts/
│   ├── setup-web.sh                 # One-time scaffold (idempotent)
│   └── setup-extension.sh           # One-time scaffold (idempotent)
├── docs/screenshots/                # Images used in this README
├── DEMO.md                          # 5.5-min demo script
├── PROJECT_SPEC.md                  # Full product + technical spec
├── CODEX.md                         # 30s onboarding for new contributors
├── pnpm-workspace.yaml
├── turbo.json
└── package.json
```

---

## Getting started

### Prerequisites

- **Node.js ≥ 20** (tested on 24.x)
- **pnpm ≥ 9** — install via `corepack enable && corepack prepare pnpm@9.12.0 --activate`

Optional, for live services:

- A **Supabase project** with the SQL files in [files/](files/) applied
- A **Groq API key** ([console.groq.com](https://console.groq.com))
- An **ElevenLabs API key** and voice ID ([elevenlabs.io](https://elevenlabs.io))

### Clone and install

```bash
git clone https://github.com/prasannawarad/InvestIQ.git investiq
cd investiq
pnpm install
```

The setup scripts (`pnpm setup:web`, `pnpm setup:extension`) are only for first-time scaffolding from an empty repo. **You don't need to run them on a fresh clone** — both apps are already initialized. They are idempotent and will skip if the apps already exist.

### Configure environment

**No keys? Skip this step and the database step.** The web app then runs in demo mode: sign in as Priya, and your changes are saved in your browser.

To use live services, create the env files — see [Environment variables](#environment-variables) below for the full reference.

```bash
# Web app
cp apps/web/.env.example apps/web/.env

# Extension (only if the web app is not on http://localhost:3000)
cp apps/extension/.env.example apps/extension/.env
```

Fill in your Supabase, Groq, and ElevenLabs credentials.

### Apply the database schema

In your Supabase project's SQL editor, run in this order:

1. [files/01_supabase_schema_rls.sql](files/01_supabase_schema_rls.sql) — creates tables + RLS policies
2. [files/02_supabase_seed_mock_data.sql](files/02_supabase_seed_mock_data.sql) — seeds Priya's demo account

Demo credentials after seed: `priya.sharma@example.com` / `InvestIQDemo123!`

### Run

```bash
pnpm dev
```

This starts both apps in parallel via Turborepo. Web at `http://localhost:3000`, extension at `apps/extension/build/chrome-mv3-dev`.

To run only one:

```bash
pnpm --filter @investiq/web dev
pnpm dev:extension
```

### Test

```bash
pnpm type-check && pnpm lint && pnpm test
```

Tests cover the engine, `packages/kuber` and the web app's lib and API routes. Groq is always faked. CI runs the same checks plus a build with no env vars.

### Load the extension in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked**
4. Select `apps/extension/build/chrome-mv3-dev` (while `pnpm dev` runs) or `apps/extension/build/chrome-mv3-prod` (after `pnpm build:extension`)

The app address is fixed when the extension is built, from `PLASMO_PUBLIC_APP_URL`. After a production build, `/extension` also offers it as a zip.

---

## Environment variables

### `apps/web/.env`

```bash
# Force demo mode even when Supabase is set (optional, read at build time)
# NEXT_PUBLIC_DEMO_MODE=true

# Supabase (optional: without it the app runs in demo mode)
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>

# Groq LLM (optional: without it Kuber gives prepared answers)
GROQ_API_KEY=<groq-key>
GROQ_MODEL=openai/gpt-oss-120b            # optional, this is the default

# ElevenLabs TTS (optional — voice narration only)
ELEVENLABS_API_KEY=<elevenlabs-key>
ELEVENLABS_VOICE_ID=<voice-id>
ELEVENLABS_MODEL_ID=eleven_turbo_v2_5     # optional

# App URL (used in extension CTA links)
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### `apps/extension/.env`

```bash
PLASMO_PUBLIC_APP_URL=http://localhost:3000
# Optional greeting override for the bubble panel
# PLASMO_PUBLIC_EXTENSION_USER_NAME=Priya
```

If Groq is not set up or fails, Kuber gives a prepared answer from [packages/kuber/src/demo-responses.ts](packages/kuber/src/demo-responses.ts), or the engine's own summary on `/rebalance`, and the reply is marked as a fallback.

---

## Running the apps

| Command | What it does |
|---|---|
| `pnpm dev` | Run web + extension in parallel via Turbo |
| `pnpm dev:extension` | Plasmo dev server only |
| `pnpm build` | Build all workspaces |
| `pnpm build:extension` | Build just the extension (production) |
| `pnpm lint` | Lint all workspaces |
| `pnpm type-check` | Type-check all workspaces |
| `pnpm clean` | Remove build outputs and `node_modules` |
| `pnpm --filter @investiq/engine test` | Run engine math tests |

---

## Routes and APIs

### Web routes ([apps/web/src/app/](apps/web/src/app/))

| Path | Purpose |
|---|---|
| `/` | Root redirect |
| `/home` | Dashboard: hero sentence, stats, journey chart, ask-Kuber chips |
| `/current` | Holdings grid with fit scores |
| `/current/[symbol]` | Holding detail with "How this fits" panel |
| `/preview/[symbol]` | Legacy redirect → `/Kuber/preview/[symbol]` |
| `/Kuber` | Discovery agent: filter → match → basket |
| `/Kuber/preview/[symbol]` | Discovery preview (research layout) |
| `/rebalance` | Drift / scenario / panic modes with trade receipt |
| `/panic` | Calm full-page response to a market shock |
| `/settings` | Preferences, and demo reset in demo mode |
| `/profile` | Edit finances and goals |
| `/help` | Glossary + FAQ |
| `/extension` | Extension explainer + install instructions |

### API handlers ([apps/web/src/app/api/](apps/web/src/app/api/))

**Engine** (deterministic, no LLM):

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/engine/rebalance` | POST | Compute rebalance recommendation (drift / scenario / panic / discover modes) |
| `/api/engine/scenario` | POST | Simulate a single scenario without committing trades |
| `/api/engine/matches` | POST | Discovery: rank candidates against the user's profile |

**Kuber** (LLM-powered):

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/kuber/chat` | POST | Streaming chat with portfolio + market context injected |
| `/api/kuber/narrate` | POST | Narrate a rebalance recommendation in plain language |
| `/api/kuber/jargon` | POST | Plain explanation of a finance term |
| `/api/kuber/speak` | POST | ElevenLabs TTS for an arbitrary string |

**Extension:**

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/status` | GET | Popup status: demo mode or signed in |
| `/api/extension/download` | GET | The extension build as a zip, or 404 if there is none |

---

## Packages reference

### `@investiq/engine` — [packages/engine](packages/engine)

Deterministic portfolio math. **No LLM, no network calls, no unseeded randomness.**

Exports:
- `simulateScenario(portfolio, scenario)` — scenarios: `market-drop-20`, `market-drop-30`, `inflation-stays-high`, `withdraw-20-percent`, `lose-job-need-emergency`
- `recommendRebalance(portfolio, profile, mode)` — modes: drift (5% threshold), scenario (0.85x adjustment), panic (3% threshold, 0.6x adjustment), discover (3% budget, new money only)
- `computeFitScore(holding, profile)` — weighted: 40% risk alignment + 30% horizon fit + 20% concentration + 10% diversification
- `computeGoalImpact(portfolio, goal, postTradeAllocation)` — projects months-to-target under post-trade allocation
- `generateMatches(profile, filters)` — ranks candidates from `universe.ts` by industry/size/risk/diversification/keyword fit
- `getUniverseCandidateBySymbol(symbol)` — fetch candidate metadata

Run tests: `pnpm --filter @investiq/engine test`

### `@investiq/kuber` — [packages/kuber](packages/kuber)

Single home for the LLM and voice integration.

Exports:
- `chat(messages, context, options)` — streaming Groq chat with serialized portfolio + market context
- `narrate(recommendation, context, options)` — narration whose figures are checked against the engine result
- `explainJargon(term, context, options)` — plain explanation of a finance term
- `speak(text)` — ElevenLabs TTS stream
- `KUBER_SYSTEM_PROMPT` — system prompt enforcing 5-sentence rule, no markdown, no untranslated jargon, warm older-sibling tone
- Demo fallbacks in `demo-responses.ts` for offline/no-key runs

### `@investiq/data` — [packages/data](packages/data)

Zod schemas (Portfolio, Holding, UserProfile, Goal, Trade, RebalanceRecommendation, MarketContext) and demo fixtures (Priya's profile, $5,000 portfolio, market snapshot). Used as schema contracts and offline fallbacks.

### `@investiq/ui` — [packages/ui](packages/ui)

Design tokens only (no shared React components — those live with `apps/web`).

- **Colors:** dark-first palette. Accent teal `#2dd4bf`, coral `#f08078`, success green, amber, background `#0b0d12`, surface `#131722`.
- **Typography:** DM Serif Display (serif) + Inter (sans). Sizes from `tiny` (12px) to `hero` (48px).
- **Spacing:** xs 4px → xxl 64px.

Tokens are injected as CSS variables in `apps/web/src/app/layout.tsx`.

### `@investiq/config` — [packages/config](packages/config)

Shared `tsconfig.base.json` extended by every package and app.

---

## Supabase setup

### Schema ([files/01_supabase_schema_rls.sql](files/01_supabase_schema_rls.sql))

Tables in `public`:

| Table | Purpose | Notable columns |
|---|---|---|
| `profiles` | User identity + preferences | `app_user_id`, `name`, `age`, `risk_profile` JSONB, `preferences` JSONB |
| `goals` | Financial goals | `external_goal_id`, `target_amount`, `current_progress`, `target_date`, `priority`, `flexibility` |
| `portfolios` | Portfolio header | `external_portfolio_id`, `as_of`, `summary`, `allocation`, `risk_metrics` |
| `holdings` | Individual holdings | `symbol`, `asset_class`, `current_value`, `unrealized_pnl`, `weight_in_portfolio`, `metadata` |
| `market_contexts` | Market snapshot | `as_of`, `market_snapshot` JSONB, `macro_context` JSONB |

Every table has RLS policies that scope reads/writes to `auth.uid()`.

### Seed ([files/02_supabase_seed_mock_data.sql](files/02_supabase_seed_mock_data.sql))

Creates Priya's demo account in `auth.users` (with a linked Google identity for OAuth testing) and her portfolio across `profiles`, `goals`, `portfolios`, `holdings`, and `market_contexts`. Re-run any time you want to reset to the demo baseline.

### Where the app writes back

- **`/rebalance` Confirm** → [apps/web/src/lib/applyRebalanceCommit.ts](apps/web/src/lib/applyRebalanceCommit.ts) updates `portfolios` and `holdings`
- **`/Kuber` Review & Confirm** → [apps/web/src/lib/applyDiscoveryCommit.ts](apps/web/src/lib/applyDiscoveryCommit.ts) inserts a new holding
- **`/settings` Save** → [apps/web/src/app/settings/page.tsx](apps/web/src/app/settings/page.tsx) updates `profiles.preferences` + `profiles.risk_profile`
- **`/profile`** → `profiles.financial_context` and `goals`

All of these go through [apps/web/src/lib/dataStore.ts](apps/web/src/lib/dataStore.ts), which saves to the browser in demo mode.

---

## Demo data and the Priya narrative

The demo follows **Priya Sharma**, a 38-year-old schoolteacher in Dallas with $5,000 in 13 holdings (10 stocks, a bond fund, a gold fund and a cash fund). Her mix is 65% stocks, 25% bonds, 5% gold and 5% cash, against a target of 60/30/5/5. She has two goals: a house down payment by June 2029 and retirement in January 2052.

The 5.5-minute demo arc lives in [DEMO.md](DEMO.md):

| Beat | Time | What's shown |
|---|---|---|
| Intro | 30s | Meet Priya — who she is, what she has, what she wants |
| Day 1 — Education | 60s | Priya reads an article about interest rates. The extension panel opens and Kuber relates it to her bond fund (25% of her money). No action needed. |
| Day 2 — Exploration | 90s | `/home` → ask-Kuber chip → `/current` → fit scores → `/current/[symbol]` → jargon explanation |
| Day 3 — Panic | 120s | Scary headlines → `/panic` → "Run a scenario" → `/rebalance` for a 20% drop ($5,000 → about $4,308 if she did nothing) → four small trades, $3 tax → Confirm → `/home` shows $4,997 |
| Outro | 30s | Three surfaces, one Kuber, full transparency |

Presenter notes are at the end of [DEMO.md](DEMO.md).

---

## Scoring rubric

| Weight | Criterion | Where we score |
|---|---|---|
| 30% | UX & empathy | `/home` plain language, "I'm freaking out" CTA, `/panic` calm treatment, jargon translations everywhere |
| 30% | Innovation in rebalancing | `/rebalance` scenario flow with engine-computed projections + Kuber narration |
| 20% | Transparency & trust | Receipt with tax cost, fees, goal impact; "Why this trade" expansion on every trade card |
| 20% | Technical execution | End-to-end working demo across web app + extension |

---

## Team

Built by four people at the hackathon:

| Person | Owned |
|---|---|
| **1: Shell** | `apps/web`, `packages/ui`, the main pages |
| **2: Kuber** | `packages/kuber`, floating widget, voice, `/api/kuber/*` |
| **3: Engine** | `packages/engine`, `/rebalance`, `/api/engine/*` |
| **4: Extension** | `apps/extension`, demo |

---

## Conventions

- **TypeScript strict mode** across every package and app.
- **No silent schema changes.** Schemas live in [packages/data/src/schemas.ts](packages/data/src/schemas.ts); update them in a typed way and let the type errors guide you.
- **No LLM in the engine.** [packages/engine](packages/engine) is deterministic; same inputs → same outputs.
- **Plain language, no jargon.** If a finance term shows up in UI copy, it must have a tooltip or be translated by Kuber.
- **Colors come from `@investiq/ui` tokens.** Don't hardcode hex values in components.

---

## Help

- `/help` — in-app glossary and FAQ
- [PROJECT_SPEC.md](PROJECT_SPEC.md) — full product + technical spec
- [CODEX.md](CODEX.md) — 30-second onboarding for new contributors
- [DEMO.md](DEMO.md) — demo script and demo-day rules
