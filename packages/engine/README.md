# @investiq/engine

All portfolio math. **No LLM calls, no network, no randomness.** Kuber explains these numbers and never works them out. The only outside input is today's date, used for goal timing and fit scores.

Used by `/home`, `/current`, `/rebalance` and `/Kuber`, by direct import or through `/api/engine/*`.

```bash
pnpm --filter @investiq/engine test
```

Tests are in `src/index.test.ts` (tsc plus a node script). The checks that money is conserved over random portfolios are in `apps/web/src/lib/moneyConservation.test.ts`, because they include saving the result.

## Public API

| Function | What it returns |
|---|---|
| `simulateScenario(portfolio, scenario)` | Value and mix if the scenario happened. It does not change the portfolio. |
| `recommendRebalance(portfolio, target, source, money?)` | Trades, mix before and after, tax, fees. With `money: { goals, monthlySavings }`, also goal impacts. |
| `resolvePlanTarget(source, scenario, longTermPlan)` | The mix a plan aims for |
| `computeGoalImpact(portfolio, trades, goals, monthlySavings, today?)` | Months sooner or later per goal |
| `computeFitScore(holding, profile)` | 0 to 100 |
| `explainFit(holding, profile)`, `explainStockFit(holdings, profile)` | The reasons behind the score, in plain words |
| `computePortfolioHealth(portfolio, profile)` | Score and verdict |
| `generateMatches(filters, profile, portfolio)` | 6 to 10 ranked candidates from the made-up list in `universe.ts` |

### Scenarios

| Name | Stocks | Bonds | Gold | Other |
|---|---|---|---|---|
| `market-drop-20` | −20% | −5% | +8% | |
| `market-drop-30` | −30% | −8% | +12% | |
| `inflation-stays-high` | 0 | −7% | +10% | |
| `withdraw-20-percent` | | | | 20% of everything is taken out |
| `lose-job-need-emergency` | −10% | −3% | +4% | then 20% of the starting value is taken out |

### Rebalancing (`plan-trades.ts`)

| Source | Acts when a class is off by | Closes |
|---|---|---|
| `drift` | 5 points | the whole gap |
| `scenario` | 5 points | 85% of it |
| `panic` | 3 points | 60% of it, so a worried user makes small moves |

- The gap closed is measured before tax. Tax comes out of what is bought, so the result lands slightly under the target.
- Sales equal purchases plus tax plus fees, to the cent.
- It sells the largest holdings of a class first, and no more than half of each unless the class needs more.
- It buys more of the largest fund in a class. Stock purchases are split evenly over up to four of the smallest stocks, at least $50 each.
- What-if and panic plans never buy stocks.
- Gaps under 1 point and moves under $1 are ignored.
- If a class has no holding to buy into, a starter fund from `asset-classes.ts` is used.

### Goal impact (`goal-impact.ts`)

Monthly savings are shared between goals 3:2:1 by high, medium and low priority. Each goal grows at the average rate of the mix: stocks 8%, bonds 6%, gold 4%, cash 1% a year. The result compares the mix before and after the trades. These rates are assumptions, not forecasts.

### Fit and health

Fit: 40% risk match, 30% time to the nearest goal, 20% size of the position, 10% diversification. Health: 60% average fit, 30% closeness to the target mix, 10% number of asset classes held.

Both use the same steps: 80 and up is strong, 70 to 79 is good, lower is worth a look.

## Simplifications

- Tax is a flat 15% of the gain on every sale, however long it was held (`FLAT_TAX_RATE`). No tax lots, losses or state tax.
- Fees are always $0.
- One expected growth rate per class, no simulation of good and bad years.
