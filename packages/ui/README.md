# @investiq/ui

Design tokens shared by `apps/web` and `apps/extension`: colors, typography, spacing, radii and shadows, all in `src/tokens.ts`. That file is the source of truth, so no values are copied here.

- The palette is dark only. `backgroundPanic` is the one override, for `/panic`.
- `fitScoreColor(score)` picks green, amber or coral for a fit score.
- There are no shared React components. They live in `apps/web/src/app/components` and `apps/extension/components`.
- Import tokens instead of writing hex values.
