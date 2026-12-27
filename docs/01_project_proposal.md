# Phase 1 Project Proposal — Bytex Open-Source Trading Engine Hackathon

> **Event**: Bytex Open-Source Trading Engine Hackathon (Bytex × DoraHacks)  
> **Target Repository**: [`BYTEX-TRADE/bytex`](https://github.com/BYTEX-TRADE/bytex) (Engine `v1.0.1`, `.NET 10`)  
> **Submission Deadline**: 2027-01-06 15:59 UTC (HACKATHON_BRIEF) / 23:59 UTC (`.github/hackathon/README.md`) — internal target: complete all PRs, Issue, BUIDL, and video well before **2027-01-06 15:59 UTC**  
> **Proposal Date**: 2026-12-27

---

## 1. Official Rules & Repository Audit

### 1.1 Hackathon Structure & Payout Rules
Verified directly from [`bytex/.github/hackathon/README.md`](../bytex/.github/hackathon/README.md), [`bytex/examples/community/README.md`](../bytex/examples/community/README.md), and `HACKATHON_BRIEF.md`:

- **Mandatory Eligibility Gates**:
  1. All contributions must be opened as **GitHub Pull Requests or Issues directly on `BYTEX-TRADE/bytex`** (fork-only commits or external websites do not score on their own).
  2. Official PR/Issue URLs must be linked in the **DoraHacks BUIDL submission**.
  3. **Must join the official Bytex Discord server** prior to post-deadline eligibility verification (payouts are BEP20 USDT without KYC).
  4. **One claim per person** on both the **Indicator Track** and the **Exchange Sandbox Track** — the participant's **first PR** in each track locks their claim permanently (a later PR cannot replace it).
  5. Track PRs are evaluated locally by the Bytex team and closed without merging; **no reward depends on merge or GitHub Actions CI approval**.
  6. Paid places go to the **strongest accepted submissions** under published quality criteria; timestamps only break ties.

### 1.2 Prize Pool & Live Competition Density (Audited 2026-12-27 via GitHub API)

| Track | Paid Places | Prize / Place | Track Pool | Live Competition Snapshot | Strategic Read |
|---|---:|---:|---:|---|---|
| **Community Strategy** | 15 | $50 | **$750** | ~1,151 strategy PRs | Largest pool (50% of total); high-craft real-data JSON v2 strategies with ablation & fill reconciliation stand out sharply |
| **Indicator** | 4 (across 8) | $50 | **$200** | **TRIX: 19**, CMF: 20, StochRSI: 23, VORTEX: 23, TEMA: 25, KAMA: 30, WILLR: 32, CHOP: 51 | **TRIX** has the lowest competition (19 vs 51 for CHOP) and clean exact-rational verifiability |
| **Exchange Sandbox** | 6 (1/venue) | $20 | **$120** | **Bitget: 28**, Kraken: 32, Bybit: 33, Gate: 36, Hyperliquid: 36, OKX: 49 | **Bitget** has the lowest competition (28 vs 49 for OKX) and clean public WebSocket/REST spot feed |
| **Run Report** | 40 | $5 | **$200** | ~278 reports (`run-report` label) | Fast, deterministic Windows 11 + `.NET 10` + 8-venue live check; earns track eligibility + Volume point |
| **Volume Bonus** | Top 5 | $100/$60/$40/$15/$15 | **$230** | 723 `shortlisted` across all tracks; **3 pts** per qualifying bug report w/ failing test | Submitting across all 4 tracks + organic bug hunt maximizes Volume Bonus probability |

### 1.3 Engineering & Repository Constraints (`BYTEX-TRADE/bytex` v1.0.1)
Audited from `global.json`, `Directory.Build.props`, `CONTRIBUTING.md`, `api/*.txt`, and `tests/`:

- **Runtime / SDK**: `net10.0` (`global.json` pins `10.0.100`, `rollForward: latestFeature`).
  - *Local Environment Finding*: Machine currently has `.NET SDK 3.1.426` and `8.0.405` (no `.NET 10 SDK` yet, no `gh`, no `ffmpeg`). `winget` is available on Windows 11, enabling clean installation of `Microsoft.DotNet.SDK.10` in Phase 2 (and `ffmpeg` in Phase 4).
- **Fixed-Point Arithmetic**: Strictly `decimal` for prices, quantities, balances, and indicator outputs — never `double`/`float` for monetary or core indicator state.
- **Invariant Culture**: All numeric/date formatting and parsing must use `CultureInfo.InvariantCulture` (guarded by `CommaDecimalCulture` hostile-culture tests).
- **Public API Surface Guard (`PublicSurfaceTests`)**: `api/Bytex.Indicators.txt` (and any other modified packable library) is checked via reflection against built assemblies; any added public type/member must update `api/<Library>.txt` in the exact same commit.
- **Indicator Contract (`IndicatorContractTests`)**: Every indicator registered in `BuiltinIndicatorFactory` is automatically tested for initial zero state, `HasInputs`, `IsInitialized` monotonicity, and exact bar-for-bar reproducibility after `Reset()`.
- **No Network in Default Tests**: Unit tests must be 100% offline and deterministic; live exchange checks are gated behind `BYTEX_LIVE_VENUE_TESTS=1`.
- **Strict JSON Config Parsing**: Unknown JSON keys in CLI configs are rejected by name (`bytex` strict reader).

---

## 2. Candidate Contribution Ideation & Evaluation Matrix

We evaluated **6 distinct candidate contributions** spanning all official hackathon tracks and repo extension points:

| # | Candidate Contribution | Track | Originality & Diff vs Existing | Technical Feasibility | Test & Evidence Verifiability | Maintainer Acceptance Likelihood | Expected Value (EV) | Decision |
|---|---|---|---|---|---|---|---|---|
| **1** | **TRIX Indicator (`Trix` / `TRIX`)** + Exact Rational Verification + Guide Row + API Surface Update | Indicator ($50 × 4) | High — lowest competition of all 8 starter indicators (19 PRs); exact `BigInteger` rational test oracle | High — pure `Bytex.Indicators` + `api/Bytex.Indicators.txt` | Very High — official `trix.md` numerical case (`12.5`) + arbitrary-precision rational oracle + `IndicatorContractTests` | Very High | **High** | **SELECTED (PR #2)** |
| **2** | **Chaikin Money Flow (`CMF`)** | Indicator ($50 × 4) | Medium-High (20 PRs; strong recent PR `#5643` already uses `BigInteger` window + `ind.cmf`) | High | Very High | High | Medium-High (1-indicator limit prevents picking both) | Backup for #1 |
| **3** | **Regime-Filtered Linear-Regression ($R^2$) & MFI Volume Breakout Strategy (JSON v2)** | Community Strategy ($50 × 15) | Very High — exploits underused `ind.linreg` (`rSquared` + `slope`) + `ind.mfi` + `ind.donchian(excludeCurrent)` + 2-phase `risk.exit` state machine | High — zero C# plugin friction; native `bytex documents validate` & `bytex backtest` | Very High — reproducible real historical BTCUSDT & ETHUSDT 4h data (SHA-256 archived), 4-stage ablation study, fill-by-fill decimal audit | Very High | **Highest** | **SELECTED (PR #1 — Flagship)** |
| **4** | **Volatility-Targeted Adaptive C# Plugin Strategy** | Community Strategy ($50 × 15) | High, but overlaps recent shortlisted C# plugin PRs (`#5652`, `#5664`) | Medium-High — adds plugin build & DLL loading overhead for reviewers | High | Medium-High | Medium (higher reviewer friction than JSON v2) | Deferred (superseded by #3) |
| **5** | **Bitget BTC/USDT Spot Public Sandbox Config (`sandbox-bitget-ema-cross.json`)** | Exchange Sandbox ($20 × 6) | High — lowest competition of all 6 venues (28 PRs vs 49 OKX) | High — public Bitget v2 WS + REST, no API keys needed | Very High — live run log with positive data heartbeats, computed 1m candles, simulated fills cross-checked against Bitget REST klines + offline config test | Very High | **High** | **SELECTED (PR #3)** |
| **6** | **Windows 11 + `.NET 10` Run Report + Organic Edge-Case Bug Audit** | Run Report ($5 × 40) + Volume Bonus (3 pts/bug) | Standard (Run Report) / High (real bug w/ failing test) | Very High | Very High — exact CLI logs + independent fill reconciliation + `BYTEX_LIVE_VENUE_TESTS=1` | Very High | **High (Low-Cost Multiplier)** | **SELECTED (Issue #1 + Opportunistic Bug Audit)** |

---

## 3. Selected Portfolio Architecture & Specifications

We lock a **4-Submission Multi-Track Portfolio** plus an **Interactive Visual Backtest & Verification Workbench** for DoraHacks BUIDL judging and Phase 4 demo recording:

```mermaid
flowchart LR
    subgraph Upstream["Official PRs & Issue on BYTEX-TRADE/bytex"]
        PR1["PR #1: Community Strategy\nLinReg R² + MFI Donchian Breakout\n(JSON v2 + Real 4h Data + Ablation)"]
        PR2["PR #2: Indicator Track\nTRIX (Trix + Factory + API Surface\n+ Exact Rational Oracle Tests)"]
        PR3["PR #3: Exchange Sandbox\nBitget BTC/USDT Spot Sandbox\n(Live Log + REST Cross-Check)"]
        ISS1["Issue #1: Run Report\nWin11 + .NET 10 + 8-Venue Live Check\n+ Fill Reconciliation"]
    end

    subgraph Showcase["DoraHacks BUIDL Visual Showcase & Demo"]
        DASH["Interactive Web Workbench\n(100% Real BYTEX Engine JSON/CSV Outputs:\nEquity/DD Curves, Trade Scrubber, Ablation\nComparison, TRIX Precision Inspector)"]
        VID["submission/demo.mp4\n(90-120s 1080p Real Runs + Walkthrough)"]
    end

    PR1 --> DASH
    PR2 --> DASH
    PR3 --> DASH
    DASH --> VID
```

---

### 3.1 PR #1 (Flagship — Community Strategy Track): `linreg-r2-mfi-breakout`
- **Target Path**: `examples/community/<github-handle>-linreg-r2-mfi-breakout/`
- **Files**:
  - `strategy.json` — Engine v2 Strategy Document (`schemaVersion: "2.0"`)
  - `backtest.json` — Fully runnable Engine backtest configuration (realistic taker fee `0.001` / 10 bps, starting balance `100000 USDT`, cash account)
  - `result.json` — Exact Engine output from running `bytex backtest`
  - `README.md` — Full quantitative hypothesis, market & timeframe justification, data acquisition command + SHA-256 checksums, exact reproduction commands, key checkable figures (fills, ending equity, realized P&L, commissions, max drawdown, Sharpe/profit factor), 4-variant ablation table, and out-of-sample stability report
- **Trading Architecture (Original Multi-Factor Regime Filter)**:
  1. **Structural Breakout (`ind.donchian`, `excludeCurrent: true`)**: Price closes above the prior $N$-bar Donchian upper channel (default `20` bars on 4h timeframe) — guarantees zero same-bar lookahead.
  2. **Trend Linearity / Quality Gate (`ind.linreg`)**: Requires both positive regression `slope > 0` AND high coefficient of determination `rSquared >= 0.45` over `20` bars, mathematically rejecting noisy choppy ranges where simple EMA/Donchian breakouts suffer whipsaws.
  3. **Volume-Weighted Flow Confirmation (`ind.mfi`)**: Requires `MFI(14) >= 55` and `< 85`, filtering out low-volume fake breakouts while avoiding blow-off exhaustion tops.
  4. **Two-Phase State Machine (`phases` + `transitions`)**:
     - `hunting` (initial phase): Evaluates entry confluence (`cond.all`) and triggers `act.order` with volatility-normalized `riskPercent` sizing (`1.5%` equity risk per trade, capped by `maxPercentOfBalance: 50%`) anchored to an ATR-buffered structural stop.
     - `managing` (on `buy:filled` → returns to `hunting` on `protect:closed`): Managed exclusively by `risk.exit` — initial stop at `2.0 × ATR(14)` below entry, trailing to breakeven after `+1.2R`, profit target at `+3.0R`, and a `48`-bar (`8`-day on 4h) time stop to recycle stagnant capital.
- **Data & Verification Standard**:
  - **Real Historical Market Data**: Multi-year public **Binance `BTCUSDT` 4h** OHLCV candles (e.g., 2023-01-01 to 2026-12-01, ~8,500+ closed 4h bars covering bear-recovery, bull breakout, range chop, and high-volatility regimes), fetched via documented public Binance REST kline script (zero API key required), imported via `bytex catalog import-csv`, with exact SHA-256 checksums recorded in `README.md`.
  - **Walk-Forward / Out-of-Sample & Ablation Audit**: Compare (1) Raw Donchian Breakout baseline, (2) + LinReg $R^2$ Trend Gate, (3) + MFI Volume Filter, (4) Full Strategy with ATR Trail & Time Stop — proving each component's real empirical contribution without parameter overfitting.
  - **Acceptance Criteria**:
    - `dotnet run --project src/Bytex.Cli -- documents validate --document <path>/strategy.json --catalog <catalog>` exits `0` with zero errors.
    - `dotnet run --project src/Bytex.Cli -- backtest --config <path>/backtest.json --output ./reports` completes cleanly and reproduces identical `result.json` across two consecutive runs (100% determinism).
    - Independent Python/C# reconciliation script recomputes final balance, realized P&L, and commissions from `fills.csv` to the last decimal digit.

---

### 3.2 PR #2 (Core Code — Indicator Track): `TRIX` (`Trix`)
- **Official Spec**: [`bytex/.github/hackathon/issues/trix.md`](../bytex/.github/hackathon/issues/trix.md)
- **Mathematical & Lifecycle Specification**:
  - Class: `public sealed class Trix : Indicator` in `src/Bytex.Indicators/Oscillators.cs` (or dedicated file matching repo organization — we will follow `Oscillators.cs` where `RateOfChange` lives).
  - Parameters: `int period = DefaultPeriod` (`DefaultPeriod = 15`, `ArgumentOutOfRangeException.ThrowIfLessThan(period, 1)`), `PriceType priceType = PriceType.Last`.
  - Computation: Three successive `ExponentialMovingAverage(period, priceType)` stages (`EMA1`, `EMA2`, `EMA3`) using BYTEX's exact `decimal` EMA seed.
  - Let $E_3(t)$ be the third-stage EMA value at bar $t$. Once $E_3$ has produced two initialized values (or consecutive stage-3 values after warm-up — verified carefully against `DoubleExponentialMovingAverage` & `IndicatorContractTests` conventions in Phase 2),
    $$\text{TRIX}_t = \begin{cases} 100 \times \dfrac{E_3(t) - E_3(t-1)}{E_3(t-1)} & \text{if } E_3(t-1) \neq 0 \\ 0 & \text{if } E_3(t-1) = 0 \end{cases}$$
  - **Zero-Previous Convention**: Explicitly documented in XML doc comments and `docs/concepts/indicators.md` (when $E_3(t-1) = 0$, `Value` reports `0m` rather than throwing `DivideByZeroException`, avoiding crashes on synthetic/spread/zero-crossing series).
  - **Factory Registration**: `["TRIX"] = p => new Trix(Int(p, "period", Trix.DefaultPeriod), PriceTypeOf(p))` in `BuiltinIndicatorFactory`.
  - **API Surface**: Update `api/Bytex.Indicators.txt` so `PublicSurfaceTests` passes with zero diff.
  - **Documentation**: Add complete row and warm-up / zero-previous note to `docs/concepts/indicators.md`.
- **Acceptance Test Suite (`tests/Bytex.Indicators.Tests/TrixTests.cs`)**:
  1. Official `trix.md` numerical verification: `period = 3`, seven closes of `8` followed by `16` → `EMA1 = 12`, `EMA2 = 10`, `EMA3 = 9`, previous `EMA3 = 8` → `Value == 12.5m`.
  2. Independent exact rational (`BigInteger` numerator/denominator) oracle across a 60-bar non-trivial price sequence, verifying decimal accuracy within exact rounding bounds.
  3. Period `1` edge case (reduces to 1-bar percentage ROC), constant price series (`TRIX == 0m`), zero-previous-`EMA3` crossing (no throw, returns `0m`), negative/zero period constructor validation (`ArgumentOutOfRangeException`).
  4. `HasInputs`, `IsInitialized` exact bar transition, `Reset()` deterministic replay, `QuoteTick`/`TradeTick`/`Bar` price-type routing, and `BuiltinIndicatorFactory` creation + invalid parameter rejection.
  5. Full solution test run (`dotnet test`) passing all 8 test projects including `IndicatorContractTests`, `BuiltinIndicatorFactoryTests`, and `PublicSurfaceTests`.

---

### 3.3 PR #3 (Exchange Sandbox Track): Bitget BTC/USDT Spot Public Sandbox
- **Official Spec**: [`bytex/.github/hackathon/issues/sandbox-bitget.md`](../bytex/.github/hackathon/issues/sandbox-bitget.md)
- **Target File**: `examples/configs/sandbox-bitget-ema-cross.json` (+ optional offline validation test in `tests/Bytex.Cli.Tests/` verifying strict JSON deserialization and schema conformance without network).
- **Configuration Spec**:
  - `tradingRuntime.environment`: `"sandbox"`
  - `dataClients[0]`: `factory: "BITGET"`, `productType: "spot"`, `instrumentProvider.loadIds: ["bx-market:v2/BITGET/BTCUSDT"]`
  - `executionClients[0]`: `factory: "SANDBOX"`, `venue: "BITGET"`, `accountType: "cash"`, `startingBalances: ["100000 USDT", "1 BTC"]`
  - `strategies[0]`: `Bytex.Examples.Strategies.EmaCross`, `marketKey: "bx-market:v2/BITGET/BTCUSDT"`, `candleSeries: "bx-candle:v2/BITGET/BTCUSDT/minute/1/last/computed"`, tuned fast/slow periods (e.g., `5`/`13` matching KuCoin template) so live simulated fills are observable within a reasonable capture window.
- **Live Verification Evidence**:
  - Build `examples/Bytex.Examples` → copy `Bytex.Examples.dll` into `./plugins/` → run live against Bitget public WebSocket/REST for a multi-candle window (`>= 15–30 minutes` or until multiple computed 1m candles + heartbeat positive data counts + simulated fill(s) are logged).
  - Cross-verify logged candle prices/timestamps against Bitget public REST `/api/v2/spot/market/candles` to prove live feed accuracy.

---

### 3.4 Issue #1 (Run Report Track): Windows 11 + `.NET 10` Full Engine Verification
- **Template**: `.github/ISSUE_TEMPLATE/run-report.yml`
- **Deliverables**:
  1. Clean checkout build (`dotnet build`) & `dotnet run --project examples/Bytex.Examples -- backtest-ema-cross` on Windows 11 + `.NET 10`.
  2. Independent fill-by-fill accounting check on the EMA quick-start backtest.
  3. Live public venue test run: `$env:BYTEX_LIVE_VENUE_TESTS = '1'; dotnet test tests/Bytex.Adapters.Tests --filter "FullyQualifiedName~Live"` covering all 8 venues with per-venue pass/fail/latency breakdown and concrete engineering feedback.

---

### 3.5 Interactive DoraHacks Visual Showcase (`dashboard/`)
- **Purpose**: Elevate the DoraHacks BUIDL presentation and Phase 4 demo video far beyond raw terminal logs, following Visual-First & Direct Manipulation principles:
  - Dedicated dark-slate quantitative terminal aesthetic (high-contrast emerald/amber/crimson signal accents, tabular monospace numerals, crisp SVG charts — zero generic AI purple gradients).
  - **100% Real Data**: Loads the actual JSON/CSV outputs emitted by `BYTEX Engine` (`result.json`, `fills.csv`, `orders.csv`, OHLCV archive, ablation results, TRIX rational-vs-decimal trace, and Bitget sandbox capture).
  - **Direct Manipulation**: Interactive strategy variant/ablation toggle (Live Before/After comparison of Equity Curve, Underwater Drawdown, Profit Factor, Max DD), interactive trade & phase inspector on the price chart, and TRIX formula/warm-up step-through scrubber.

---

## 4. Development Sequence & Phase 2 Plan

Once Phase 1 is approved, Phase 2 will execute in strict dependency order:

1. **Step 0 — Environment Setup**: Install `.NET 10 SDK` (`Microsoft.DotNet.SDK.10`), verify `dotnet --version` (`10.0.x`), and verify clean baseline `dotnet build` & `dotnet test` on `BYTEX-TRADE/bytex`.
2. **Step 1 — Run Report Execution (Issue #1)**: Run quick-start EMA backtest + `BYTEX_LIVE_VENUE_TESTS=1` live venue suite; capture exact logs and compile ready-to-post GitHub Issue body.
3. **Step 2 — TRIX Indicator Implementation (PR #2)**: Implement `Trix` on a clean git branch (`feat/indicator-trix`), register in `BuiltinIndicatorFactory`, update `api/Bytex.Indicators.txt` and `docs/concepts/indicators.md`, write exhaustive unit & rational-oracle tests, and verify full solution `dotnet test` passes with zero warnings.
4. **Step 3 — Bitget Sandbox Configuration & Live Verification (PR #3)**: Create `examples/configs/sandbox-bitget-ema-cross.json` on a clean branch (`feat/sandbox-bitget`), add offline config validation test, run live sandbox capture against Bitget public spot feed, and cross-check prices against Bitget REST.
5. **Step 4 — Flagship Community Strategy (`linreg-r2-mfi-breakout`, PR #1)**: Fetch real historical `BTCUSDT` 4h candles (with SHA-256 manifest), build and validate `strategy.json` + `backtest.json`, run deterministic backtest + 4-variant ablation study + independent fill reconciliation, and package cleanly under `examples/community/<github-handle>-linreg-r2-mfi-breakout/` on branch `feat/community-linreg-r2-mfi-breakout`.
6. **Step 5 — Interactive Visual Verification Workbench (`dashboard/`)**: Build and browser-verify the interactive HTML/JS/SVG quantitative analytics dashboard fed by the real BYTEX outputs, then document everything in `docs/02_design_and_development.md`.

---

## 5. Open Questions for Phase 1 Sign-Off

Before entering Phase 2, please confirm:
1. **Your GitHub Username (`<github-handle>`)**: Required for the official community strategy directory name `examples/community/<github-handle>-linreg-r2-mfi-breakout/` and PR branches.
2. **Permission to Install `.NET 10 SDK`**: `BYTEX-TRADE/bytex` requires `.NET 10` (`net10.0`); please confirm it is OK for me to install `Microsoft.DotNet.SDK.10` via `winget` in Phase 2 so we can compile, run all unit tests, execute real backtests, and capture live Bitget sandbox logs natively.
3. **Portfolio Approval**: Confirm you approve the 4-track portfolio (**PR #1**: LinReg $R^2$ + MFI Donchian Breakout JSON v2 Strategy, **PR #2**: TRIX Indicator, **PR #3**: Bitget Spot Sandbox, **Issue #1**: Windows 11 Run Report) + Interactive Visual Showcase.
