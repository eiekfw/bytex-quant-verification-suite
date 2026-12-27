# feat(community): add LinReg R2 Donchian breakout JSON v2 strategy (eiekfw)

## Summary
Contributes an original BYTEX Engine v2 JSON strategy document under `examples/community/eiekfw-linreg-r2-donchian-breakout/` with full deterministic backtest evidence on **4 years of real Binance Spot 4h data** (`2023-01-01` → `2026-12-01`, 8,580 closed bars covering bull, choppy, and bear regimes), controlled 4-stage ablation analysis, blind cross-asset `ETHUSDT` verification, and exact 8-decimal fill-to-balance reconciliation.

## Highlights
- **Original Multi-Factor Regime Architecture**:
  - `ind.donchian(period=20, excludeCurrent=true)` — strictly causal breakout trigger
  - `ind.ema(period=200)` — macro trend regime filter
  - `ind.linreg(period=20)` — requires `slope > 0` AND `rSquared >= 0.30` to reject choppy whipsaws
  - `ind.atr(period=14)` + `ind.math` — dynamic stop anchor (`close - 2.5 × ATR`) feeding `act.order` `riskPercent` sizing (`1.5%`, capped at `maxPercentOfBalance: 50%`)
  - Two-phase state machine (`hunting` ↔ `managing`) with `risk.exit` (`2.5 × ATR` stop, uncapped upside, `3.0 × ATR` trail after `+1.2R`, `120`-bar time stop)
- **Checkable Results (`result.json`, `BINANCE/BTCUSDT` 4h, 10 bps fees)**:
  - **Ending balance**: `151,504.46332184 USDT` (`+51.50%` from `100,000 USDT`)
  - **Closed positions**: `65` (`47.7%` win rate, `130` fills, `0` open)
  - **Max drawdown**: `12.65%` (`18,944.25 USDT`) | **Sharpe**: `0.86` | **Sortino**: `1.51` | **Profit Factor**: `1.75`
  - **Out-of-sample (2025–2026 chop & bear)**: `+7,710.05 USDT` (`PF 1.22`) on BTC; **`+28,749.91 USDT` (`PF 1.84`)** on blind cross-asset `ETHUSDT` (`+53.68%` overall, `MaxDD 11.40%`, `Sharpe 0.85`, `PF 1.83`)
  - **4-Asset Untouched Generalization (34,320 real 4h bars)**: Profitable with strictly higher PF and strictly lower MaxDD than baseline Donchian on **4/4 assets** (`BTC +51.50% PF 1.75`, `ETH +53.68% PF 1.83`, `SOL +24.85% PF 1.32 [DD -10.10 pp]`, `BNB +4.21% PF 1.06 [baseline -9.20% PF 0.90]`)
  - **15-Cell Parameter Stability Plateau**: **15/15 cells profitable** (`+27.36%` to `+53.05%`, `PF 1.48–1.82`, `MaxDD 12.65%–13.87%`) across `breakoutPeriod ∈ {15,20,30}` × `minRSquared ∈ {0.15..0.50}`
  - **Fee & Friction Stress Test (0 bps → 30 bps / side)**: Stays strongly profitable even at **3× Binance Spot taker fees (`30 bps` / side = `60 bps` round-trip)**: `BTCUSDT +34.39% (PF 1.47, Sharpe 0.61)` and blind `ETHUSDT +39.84% (PF 1.59, Sharpe 0.67)`
  - **48-Month Tail Asymmetry**: `BTCUSDT` best month `+18.96%` vs worst `-5.26%` (`24` pos / `9` flat / `15` neg); blind `ETHUSDT` best `+16.74%` vs worst `-4.37%` (`25` pos / `10` flat / `13` neg)
  - **Independent fill reconciliation**: exact `0.00000000 USDT` residual diff across all 130 fills
- **Validation**:
  - `bytex documents validate --catalog ./catalog` -> `valid (0 warnings)`
  - `ShippedExampleTests` & `ShippedArtifactsTests` -> ALL PASS (validates `strategy.json`, `backtest.json`, and `result.json` schema + zero forbidden strings)
  - Bit-exact determinism verified across two consecutive runs.
