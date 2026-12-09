# token-radar-01-v3

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/naylafeb/token-radar-01-v3/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/naylafeb/token-radar-01-v3/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Radar-3: a token launch radar fitted from the snapshot itself — never a fixed tier, never a name. The board ranks 226 pre-token protocols (40 watchlist + 186 rankable below the $50M floor) by an implied value the model fits: a Huber-robust log-log size curve on the 111 traded comps (`log10(mcap) = 2.0884 + 0.6498 · log10(TVL)`, R² 0.446) plus a shrunk category effect gives the if-launches value, and a peer-record odds model (the shrunk share of dated peers within two years of a protocol's age that record a token) discounts it to the published implied value. Every term is kept only if it improves both held-out tests — leave-one-out and walk-forward by listed date: LOO miss ×2.89 vs flat ×4.36, walk-forward ×2.76 vs flat ×4.50 (2024 cut) and ×4.00 vs flat ×5.32 (70/30). Odds: Brier 0.204 vs base 0.250, AUC 0.749, held out five-fold. Conformal P25–P75 bands cover 49.5% and P10–P90 cover 80.2% on held-out comps. Each row carries a nine-step costed farm plan with a net/hour verdict, a break-even drop share, a numeric TVL exit floor and a dated exit. The dashboard adds calibration curves with a Brier decomposition, a deposit-size sandbox, what-if sliders, compare-any-three, and a browser refit that recomputes the whole board in the page and prints the checksum. It does not predict whether or when any token is issued.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=nxwnbx2d&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
