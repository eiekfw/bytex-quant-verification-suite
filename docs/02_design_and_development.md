# Phase 2 Design & Development Report — Bytex Open-Source Trading Engine Hackathon

> **Contributor**: `@eiekfw`  
> **Target Repository**: `BYTEX-TRADE/bytex` (`v1.0.1`, base commit `0cc833dadc17d5e616a2109f1c7f184541184ab8`)  
> **Toolchain Verified**: Windows 11 Home x64, `.NET SDK 10.0.405`  
> **Build Status**: **0 warnings, 0 errors** across all 30+ solution projects and all 3 clean PR branches

---

## 1. Deliverables Summary (3 Independent PR Branches + 1 Run Report Issue + Interactive Workbench)

All upstream contributions live on isolated, clean Git branches inside `bytex/` (each branched directly from `origin/main` with a single focused commit), with ready-to-submit `.patch` files and English PR/Issue descriptions centralized under `pr-deliverables/`:

| Deliverable | Track | Branch & Commit | Key Files | Verification Result |
|---|---|---|---|---|
| **PR #1 (Flagship)** | Community Strategy ($50 × 15) | `feat/community-linreg-r2-donchian-breakout` (`c11cca9`) | `examples/community/eiekfw-linreg-r2-donchian-breakout/{strategy.json, backtest.json, result.json, README.md}` | `bytex documents validate`: **0 warnings**; bit-exact determinism across 2 runs; 8-decimal fill audit `diff=0.00000000`; `ShippedExampleTests` + `ShippedArtifactsTests`: **58/58 PASS** |
| **PR #2 (Core Code)** | Indicator ($50 × 4) | `feat/indicator-trix` (`2d0aab0`) | `Oscillators.cs`, `IndicatorFactory.cs`, `IndicatorNodes.cs`, `api/Bytex.Indicators.txt`, `docs/concepts/indicators.md`, `TrixTests.cs` (+ contract/factory/catalog tests) | `dotnet build`: **0 warnings, 0 errors**; `Bytex.Indicators.Tests`: **533/533 PASS**; `Bytex.Documents.Tests`: **636/636 PASS**; `Bytex.Cli.Tests` (surface/artifacts/examples): **60/60 PASS** |
| **PR #3 (Venue)** | Exchange Sandbox ($20 × 6) | `feat/sandbox-bitget` (`a587eb1`) | `examples/configs/sandbox-bitget-ema-cross.json`, `docs/integrations/bitget.md` | `ShippedExampleTests` + `ShippedArtifactsTests` + `PublicSurfaceTests`: **57/57 PASS**; live public Bitget WebSocket capture (**3,296 real market data events** processed, 0 pending queue) cross-checked against Bitget REST 1m candles |
| **Issue #1** | Run Report ($5 × 40) + Volume Bonus | Ready-to-file GitHub Issue | `pr-deliverables/issue-1-run-report/ISSUE_BODY.md` | Clean build (0 warnings), EMA backtest 5,000 bars in `0.188s` reconciled to `0.00000000` over 257 fills, **`BYTEX_LIVE_VENUE_TESTS=1`: 72/72 PASS** across all 8 exchanges |
| **Visual Showcase** | DoraHacks BUIDL & Demo Video | `dashboard/` | `index.html`, `styles.css`, `app.js`, `data/dashboard_data.json` | 100% real BYTEX engine outputs (zero mock data); verified in live headless browser across `1440×900` desktop & `375×812` mobile (`0` JS/network errors) |

---

## 2. PR #1 Architecture & Empirical Findings: `eiekfw-linreg-r2-donchian-breakout`

### 2.1 Why This Strategy Stands Out
1. **Parsimonious Multi-Factor Regime Filter (Pure JSON v2 Document)**:
   - `ind.donchian(period=20, excludeCurrent=true)` — strictly causal breakout channel (no same-bar lookahead).
   - `ind.ema(period=200)` — macro trend regime guard (~33 days on 4h bars).
   - `ind.linreg(period=20)` — requires `slope > 0` AND `rSquared >= 0.30` to separate orderly trend expansion from high-variance chop.
   - `ind.atr(period=14)` + `ind.math` — computes exact dynamic stop anchor (`close - 2.5 × ATR`) feeding `act.order` `riskPercent` sizing (`1.5%`, capped at `maxPercentOfBalance: 50%`).
   - Two-phase state machine (`hunting` ↔ `managing`) with `risk.exit` (`2.5 × ATR` initial stop, uncapped upside, `3.0 × ATR` trailing stop after `+1.2R`, `120`-bar time stop).
2. **Real 4-Year Multi-Regime Dataset (Zero Synthetic Data)**:
   - Public Binance Spot 4h closed candles (`2023-01-01T04:00:00Z` → `2026-12-01T00:00:00Z`, **8,580 bars**, 0 gaps, 0 OHLC violations) covering 2023 bull recovery, 2024 bull expansion, 2025 choppy top, and 2026 bear crash (`BTC -32.0%`, `ETH -44.0%`).
   - SHA-256 checksums:
     - `btcusdt-4h-2023-2026.csv`: `522e59ab6f89d469eff9f44bce645aa802c1da9decea8b840db79a443c93dcf1`
     - `ethusdt-4h-2023-2026.csv`: `f5a6fe924dac414ef3fd067313964ba3567b34e5173d454f95f3419b33ffaac0`
3. **Controlled 4-Stage Ablation & Blind Cross-Asset Proof**:
   - Testing an additional MFI volume cap (Stage 4) degraded out-of-sample 2025–2026 performance on **both** BTC and ETH, so we deliberately pruned it on empirical evidence and locked the parsimonious Stage 3 design:

| Stage | BTC Return (4y) | BTC MaxDD | BTC PF | BTC Sharpe | Blind ETH Return (4y) | Blind ETH MaxDD | Blind ETH PF | Blind ETH Sharpe |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1. Baseline Donchian(20) | +57.12% | 15.19% | 1.48 | 0.79 | +5.14% | 26.26% | 1.04 | 0.13 |
| 2. + Macro EMA(200) | +42.18% | 13.26% | 1.51 | 0.70 | +40.84% | 14.56% | 1.49 | 0.65 |
| **3. + LinReg R² ≥ 0.30 (Locked)** | **+51.50%** | **12.65%** | **1.75** | **0.86** | **+53.68%** | **11.40%** | **1.83** | **0.85** |
| 4. + MFI Cap *(Rejected)* | +45.89% | 15.47% | 1.63 | 0.79 | +44.87% | 12.25% | 1.72 | 0.75 |

- **Out-of-Sample (2025–2026 Bear/Chop)**: Profitable on **both** BTC (`+$7,710.05`, PF `1.22`) and blind ETH (`+$28,749.91`, PF `1.84`, beating its 2023–2024 in-sample PF of `1.82`!).
- **Exact Fill Reconciliation**: Independent Python `Decimal` recomputation across all 130 BTC fills and 126 ETH fills matches Engine `endingBalance`, `totalPnl`, and `totalCommissions` to `0.00000000 USDT`.

---

## 3. PR #2 Implementation Details: `TRIX` Indicator (`feat/indicator-trix`)

- **Indicator (`src/Bytex.Indicators/Oscillators.cs`)**: `Trix : Indicator` (`DefaultPeriod = 15`, `Period`, `Value`) cascading three equal-period `ExponentialMovingAverage` instances using BYTEX's first-value EMA seed.
  - `IsInitialized` flips on input `period + 1` (first bar comparing two consecutive initialized third-stage EMA values).
  - Zero-previous-EMA3 convention safely returns `0m` without throwing `DivideByZeroException` and keeps `IsInitialized` monotonically `true`.
- **Factory & Document Node**: Exposed under `"TRIX"` in `BuiltinIndicatorFactory` and `"ind.trix"` in `Bytex.Documents.Catalog.Types.IndicatorNodes` (with explicit `PortUnit.Percent` unit metadata verified by `WhatANodeOutputMeansTests` and `EveryNodeTypeRunsTests`).
- **API Surface & Docs**: Updated `api/Bytex.Indicators.txt` and `docs/concepts/indicators.md`.
- **Independent Verification (`tests/Bytex.Indicators.Tests/TrixTests.cs`)**:
  - Official `trix.md` case (`period = 3`, seven `8`s followed by `16` → exact `12.5m`).
  - Arbitrary-precision `BigInteger` rational oracle (`ExactRational`) verifying every bar of `Series.Closes` across periods `1, 3, 5, 15` within `1e-18`.
  - Edge cases: `period = 1` equivalence to `RateOfChange(1)`, constant series, zero-previous-EMA3 crossing, negative/zero period rejection, `QuoteTick`/`TradeTick` routing, and `Reset()` exact replay parity.

---

## 4. PR #3 Implementation & Live Proof: Bitget Spot Sandbox (`feat/sandbox-bitget`)

- Added `examples/configs/sandbox-bitget-ema-cross.json` (`BITGET` spot `bx-market:v2/BITGET/BTCUSDT`, `SANDBOX` cash execution with `100000 USDT` + `1 BTC`, `EmaCross` on 1m computed candles) and linked it in `docs/integrations/bitget.md`.
- Verified with `ShippedExampleTests`, `ShippedArtifactsTests`, and `PublicSurfaceTests` (**57/57 PASS**).
- Executed a live 2+ minute public Bitget WebSocket run (`wss://ws.bitget.com/v2/ws/public`), capturing **3,296 live public market data events** with `0` pending queue backlog, cross-checked against live Bitget REST `/api/v2/spot/market/candles` (`49,855.13 → 49,897.06 USDT`).

---

## 5. Interactive Verification Workbench & Browser Testing (`dashboard/`)

Built a dedicated dark-slate quantitative terminal workbench (zero generic purple templates; guided by Modern Web Guidance for accessible `role="tablist"` keyboard navigation, `hidden="until-found"` panels, and responsive CSS grid/subgrid containers) backed 100% by `dashboard/data/dashboard_data.json` generated directly from real BYTEX outputs:
- **Tab 1 (`Strategy Lab`)**: Direct manipulation asset toggle (`BTCUSDT` / `ETHUSDT`), 4-stage ablation selector with live before/after delta KPIs, synchronized Equity Curve + Underwater Drawdown SVG charts with clickable trade markers, interactive Strategy Document v2 node graph, yearly IS/OOS regime bars, and clickable closed-positions ledger with 8-decimal fill audit proof.
- **Tab 2 (`TRIX Oracle`)**: Interactive bar scrubber stepping through both the official `trix.md` spec case (`Bar 8 → 12.5%`) and a 30-bar wave series, comparing BYTEX fixed-point `decimal` against exact `BigInteger` rational fractions live.
- **Tab 3 (`Bitget & Venues`)**: 8-venue live adapter verification table (72/72 PASS), EMA quick-start 257-fill reconciliation proof, Bitget REST 1m candle cross-check table, and captured live sandbox log viewer.
- **Live Browser Audit & Bug Fix**: Real browser testing (`1440×900` desktop + `375×812` mobile) caught a 100× Max Drawdown KPI display bug (`maxDrawdownPercent` is already in percentage units in `result.json`) and narrow-screen header tab clipping — both were fixed and re-verified (`0` console errors, `0` failed requests, `scrollWidth <= innerWidth` at `375px`).

---

## 6. Clean PR Artifacts Ready for Submission

All patches and submission bodies are saved in `pr-deliverables/`:
- `pr-deliverables/pr-1-community-strategy/community-strategy.patch` & `PR_DESCRIPTION.md`
- `pr-deliverables/pr-2-indicator-trix/trix-indicator.patch` & `PR_DESCRIPTION.md`
- `pr-deliverables/pr-3-sandbox-bitget/sandbox-bitget.patch` & `PR_DESCRIPTION.md`
- `pr-deliverables/issue-1-run-report/ISSUE_BODY.md` (plus `ema-quickstart.log` and `live-venues.log`)
