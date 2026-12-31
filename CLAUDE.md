# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

InvestIQ helps beginner investors understand and rebalance a portfolio. It started at the Goldman Sachs / UTD JSOM hackathon (May 2026). An AI guide named **Kuber** explains things in plain words in three places: the discovery page `/Kuber`, a floating widget in the web app, and a Chrome extension. All math is plain code in `packages/engine`; the LLM only explains it. The demo follows one persona, **Priya Sharma** ($5,000 in 13 holdings, a house goal for 2029 and retirement in 2052).

## Commands

```bash
pnpm install
pnpm dev                # web on :3000 and the extension
pnpm type-check && pnpm lint && pnpm test
pnpm build              # all packages
pnpm build:extension    # apps/extension/build/chrome-mv3-prod
pnpm --filter @investiq/web test    # one package
```

The web app builds and runs with no env files. To use live services, copy each app's env example file (see Environment variables).

## Architecture

```
apps/web/        Next.js 16 App Router: UI and API routes
apps/extension/  Plasmo Chrome MV3 extension
packages/engine/ Portfolio math. No LLM, no network. Rules and signatures: packages/engine/README.md
packages/kuber/  Groq streaming, ElevenLabs, prompts, prepared replies, number check
packages/data/   Zod schemas and the Priya fixtures. Schema changes start here
packages/ui/     Design tokens only (src/tokens.ts). It has no React components
packages/config/ Shared tsconfig
```

Pages are folders in `apps/web/src/app/`, API routes in `apps/web/src/app/api/`. `README.md` has a table of both. Request shapes and size limits are in `lib/requestSchemas.ts`.

**Data flow**
1. `lib/supabaseData.ts` loads rows (Supabase, or the demo store). `lib/engineAdapter.ts` turns them into `@investiq/data` types. It is the first file to change when columns change. It uses the sum of holdings as the total, not the saved summary.
2. The engine works out numbers from those types.
3. Saves go through `lib/dataStore.ts`, only on an explicit Confirm or Save. Pages never branch on demo mode for this.
4. A plan is saved only if the portfolio is still the one it was made from. Otherwise `PortfolioChangedError` is thrown and the page loads a new plan. In Supabase this is a check on `portfolios.updated_at`.
5. Error text shown to people comes from `lib/userError.ts` and `lib/authError.ts`. Raw database text never reaches the page.

**Kuber**
- `chat`, `jargon` and `narrate` share `lib/kuberRoute.ts`. With `stream: true` they send SSE, otherwise JSON. Parse both with `streamKuberReply()`; the format is described in `packages/kuber/src/read-chat-response.ts`.
- Any Groq failure is a 200 with `fallback: true` and a prepared reply. Provider errors stay in `groq.ts`.
- Each reply says whose data it used: `portfolio: "own" | "example" | "none"`. The widget and the extension show a note when it is not the user's own. Keep that: a real user must never get Priya's numbers unlabelled.
- Prompt order matters: portfolio, then page text inside `<web_page>`, then `KUBER_FINAL_RULES` last.
- Narration is checked sentence by sentence in `packages/kuber/src/figures.ts`: money, percent and time figures, bare numbers, order, and simple claims. One refusal switches to `describeRecommendation()`. It is a filter, not a proof: a real figure in the wrong role can pass. Chat and jargon rely on the prompt alone.
- `lib/promptRouting.ts` sends what-if questions to `/rebalance` before any LLM call. Cases are in its test.

**Three surfaces, do not merge them**
- `/Kuber` is discovery only. No chat there.
- The widget (`FloatingKuber.tsx`) is hidden on `/Kuber`, `/rebalance` and `/panic`. Open it with the `investiq:open-kuber` event or `/home?ask=...`.
- The extension posts to `/api/kuber/chat` and sends no session, so it always uses the example portfolio.

## Demo mode

On when the Supabase URL or key is missing or a placeholder, or `NEXT_PUBLIC_DEMO_MODE=true`. A visitor to a site with accounts can also switch it on with "Try the demo" (a localStorage flag; the page reloads because `isLocalDemoMode` is read once). See `lib/localDemo.ts`.

- Edits live in localStorage (`demoStore.ts`, checked with Zod, versioned key). Reset: Settings, or re-run `files/02_supabase_seed_mock_data.sql` for Supabase.
- The server cannot see localStorage, so `kuberClient.ts` sends the portfolio as `demoSnapshot`. The server always labels it as the example portfolio.
- The fixtures and the SQL seed hold the same portfolio. Figures in `DEMO.md`, `README.md` and the spec come from running the engine on it: re-check them after changing either.

## Environment variables

`apps/web`, all optional:

| Name | Use |
|---|---|
| `NEXT_PUBLIC_DEMO_MODE` | `true` forces demo mode (read at build time) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Accounts and saving |
| `GROQ_API_KEY`, `GROQ_MODEL` | Live answers. Default model: `packages/kuber/src/model.ts` |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID` | Reading aloud. Use `eleven_turbo_v2_5` |
| `NEXT_PUBLIC_APP_URL` | App address in links |

`apps/extension`: `PLASMO_PUBLIC_APP_URL` (web app to call, fixed at build time) and `PLASMO_PUBLIC_EXTENSION_USER_NAME` (name in the greeting).

## Gotchas

- **Prepared replies** in `demo-responses.ts` contain no figures on purpose. Do not remove them.
- **Tax** is a flat 15% of the gain. The holding page and the engine share `FLAT_TAX_RATE`.
- **Fit scores**: `fitScoreColor()` uses the same steps as the health verdict (80 and 70). Priya's stocks score 73 because her house goal is under 36 months away. That is right, not a bug.
- **Day change** belongs to the last price update. After a rebalance, `summary.day_change_as_of` keeps that date.
- **Rate limit** (`lib/rateLimit.ts`): 20 LLM and 10 speech calls a minute, in memory per server instance. Per visitor on Netlify only; elsewhere everyone shares one count, because no IP header can be trusted.
- **Groq** allows about 8,000 tokens a minute on small plans, so keep `prompts/index.ts` short. Widget and extension send at most 12 turns.
- **Extension**: closed shadow root, so use inline styles and injected CSS keyframes, not Framer Motion. Plasmo 0.90.5 drops `exclude_matches`, so `shouldInjectOnCurrentPage()` keeps it off Gmail and InvestIQ. No microphone on purpose: Chrome would ask in the host site's name.
- **Paths are case-sensitive**: the page is `/Kuber`. `src/proxy.ts` redirects `/kuber`.
- **Layout**: page `<main>` needs `px-4 py-10 md:ml-60 md:px-8`, because the sidebar is fixed from `md` up.
- **`universe.ts`** is made up. Never present it as real investments.

## Standards

TypeScript strict, no `any`. Logic goes in packages or `lib/`, not in page files. Colours come from `@investiq/ui/tokens`. Service-role keys are never used in the browser.

## What does not exist

- No live deployment. `apps/web/netlify.toml` has never been checked on Netlify, and the old Supabase project is gone.
- Nothing has been checked against a real Supabase, Groq or ElevenLabs account since the December 2026 rewrite. Sign-in is tested with a fake network.
- A Supabase save is several requests, not one transaction. If it fails halfway, holdings can be partly updated.
- No price history or live prices: chart history, stock key stats and `/Kuber` investments are examples and labelled so. No notifications are sent.
- No tests for React components or for `packages/data` and `packages/ui`. The extension has tests for `lib/classify.ts` only.
- CI (`.github/workflows/ci.yml`) runs type-check, lint, tests and a web build. It does not deploy.

## Other docs

`README.md` (setup, routes, database), `PROJECT_SPEC.md` (product spec, with a status table), `DEMO.md` (demo script), `CODEX.md` (short onboarding).
