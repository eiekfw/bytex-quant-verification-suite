# [Run Report] Windows 11 / .NET 10.0.405 — 0.00000000 Audit & 72/72 Live Pass

### Operating system and version
Windows 11 Home (x64), PowerShell 5.1

### .NET SDK version
```
10.0.405
```

### Quick start and EMA backtest
- **Commit tested**: `0cc833dadc17d5e616a2109f1c7f184541184ab8` (Engine `1.0.1`)
- **`dotnet build`**: **Passed** (`0 warnings`, `0 errors`, 41.61s clean restore + build across all projects).
- **`dotnet run --project examples/Bytex.Examples -- backtest-ema-cross`**: **Passed** (5,000 synthetic 1m bars processed in `0.188s`).

Reported Engine summary:
```text
Backtest d7b91fd4d83a492a8ce9d9800416d27f (TRADER-001)
  Period:      2025-01-01T00:01:00.0000000Z -> 2025-01-04T11:20:00.0000000Z
  Iterations:  5000 in 0.188s
  Orders:      178   Positions: 86 (closed 86, open 0)
  Win rate:    22.1 %   Winners: 19   Losers: 67   Avg duration: 00:35:41.8604651
  [USDT] start 1,000,000.00  end 997,033.61810062  pnl -2,966.38189938 (-0.30%)  realized -2,966.38189938  unrealized 0.00  fees 4,544.11309143
           max drawdown 3,103.47734354 (0.31%)  sharpe -12.98  sortino -11.02  profit factor 0.48  expectancy -34.49
  [BTC] start 10.00  end 10.00  pnl 0.00 (0.00%)  realized 0.00  unrealized 0.00  fees 0.00
```

**Independent Fill-by-Fill Decimal Reconciliation** (recomputed in Python `decimal.Decimal` from all 257 logged `OrderFilled` events: 131 buys, 126 sells):
- Recomputed ending USDT: `997033.61810062` (exact match, diff = `0.00000000`)
- Recomputed ending BTC: `10.00000000` (exact match, diff = `0.00000000`)
- Recomputed total fees: `4544.11309143` (exact match, diff = `0.00000000`)
- Recomputed net PnL: `-2966.38189938` (gross PnL `+1577.73119205` minus fees `4544.11309143`, diff = `0.00000000`)

### Live venue results
All **72 / 72** live venue tests passed (`0 failed`, `0 skipped`, total duration `6.3965 minutes`) with `$env:BYTEX_LIVE_VENUE_TESTS = '1'`:

| Venue | Instrument Shape | Derivative / Leverage Checks | History Candle Shape & Boundary | Result |
|---|---|---|---|---|
| **Binance** (`binance-spot`) | Pass (1s) | — | Pass (401ms / 479ms) | **PASS** |
| **Bitget** (`bitget-usdt`) | Pass (1m 33s — 805 contracts @ 10 req/s) | Pass (<1ms) | Pass (1m 33s / 1m 33s) | **PASS** |
| **Bybit** (`bybit-linear`, `bybit-inverse`) | Pass | Pass (<1ms) | Pass (7s / 7s) | **PASS** |
| **Gate** (`gate-futures`) | Pass (608ms) | Pass (<1ms) | Pass (729ms / 643ms) | **PASS** |
| **Hyperliquid** (`hyperliquid`) | Pass (150ms) | Pass (<1ms) | Pass (213ms / 206ms) | **PASS** |
| **Kraken** (`kraken-spot`, `kraken-futures`) | Pass (389ms / 1s) | — | Pass (411ms / 683ms) | **PASS** |
| **KuCoin** (`kucoin-spot`, `kucoin-futures`) | Pass (292ms / 1s) | Pass (<1ms) | Pass (507ms / 223ms) | **PASS** |
| **OKX** (`okx-swap`) | Pass | Pass (<1ms) | Pass (22s / 22s) | **PASS** |

### Live venue test log
```text
$env:BYTEX_LIVE_VENUE_TESTS = '1'
dotnet test tests/Bytex.Adapters.Tests --no-build --filter "FullyQualifiedName~Live" --logger "console;verbosity=normal"

  Passed Bytex.Adapters.Tests.Live.LiveInstrumentShapeTests.What_a_venue_lists_still_has_the_fields_the_recordings_assert(family: "binance-spot", venue: "BINANCE") [1 s]
  Passed Bytex.Adapters.Tests.Live.LiveInstrumentShapeTests.What_a_venue_lists_still_has_the_fields_the_recordings_assert(family: "gate-futures", venue: "GATE") [608 ms]
  Passed Bytex.Adapters.Tests.Live.LiveInstrumentShapeTests.What_a_venue_lists_still_has_the_fields_the_recordings_assert(family: "kraken-futures", venue: "KRAKEN") [1 s]
  Passed Bytex.Adapters.Tests.Live.LiveInstrumentShapeTests.What_a_venue_lists_still_has_the_fields_the_recordings_assert(family: "kraken-spot", venue: "KRAKEN") [389 ms]
  Passed Bytex.Adapters.Tests.Live.LiveInstrumentShapeTests.What_a_venue_lists_still_has_the_fields_the_recordings_assert(family: "kucoin-futures", venue: "KUCOIN") [1 s]
  Passed Bytex.Adapters.Tests.Live.LiveInstrumentShapeTests.What_a_venue_lists_still_has_the_fields_the_recordings_assert(family: "bitget-usdt", venue: "BITGET") [1 m 33 s]
  Passed Bytex.Adapters.Tests.Live.LiveInstrumentShapeTests.What_a_venue_lists_still_has_the_fields_the_recordings_assert(family: "kucoin-spot", venue: "KUCOIN") [292 ms]
  Passed Bytex.Adapters.Tests.Live.LiveInstrumentShapeTests.What_a_venue_lists_still_has_the_fields_the_recordings_assert(family: "hyperliquid", venue: "HYPERLIQUID") [150 ms]
  Passed Bytex.Adapters.Tests.Live.LiveInstrumentShapeTests.What_a_venue_lists_still_has_the_fields_the_recordings_assert(family: "bybit-inverse", venue: "BYBIT") [225 ms]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.A_candle_still_has_the_shape_the_recordings_assert(family: "okx-swap") [22 s]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.A_candle_still_has_the_shape_the_recordings_assert(family: "kraken-spot") [411 ms]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.A_candle_still_has_the_shape_the_recordings_assert(family: "hyperliquid") [213 ms]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.A_candle_still_has_the_shape_the_recordings_assert(family: "binance-spot") [401 ms]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.A_candle_still_has_the_shape_the_recordings_assert(family: "bybit-linear") [7 s]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.A_candle_still_has_the_shape_the_recordings_assert(family: "gate-futures") [729 ms]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.A_candle_still_has_the_shape_the_recordings_assert(family: "bitget-usdt") [1 m 33 s]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.A_candle_still_has_the_shape_the_recordings_assert(family: "kucoin-spot") [507 ms]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.The_last_bar_of_a_window_is_the_one_that_opens_at_its_end(family: "hyperliquid") [206 ms]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.The_last_bar_of_a_window_is_the_one_that_opens_at_its_end(family: "binance-spot") [479 ms]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.The_last_bar_of_a_window_is_the_one_that_opens_at_its_end(family: "kraken-spot") [683 ms]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.The_last_bar_of_a_window_is_the_one_that_opens_at_its_end(family: "okx-swap") [22 s]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.The_last_bar_of_a_window_is_the_one_that_opens_at_its_end(family: "bybit-linear") [7 s]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.The_last_bar_of_a_window_is_the_one_that_opens_at_its_end(family: "gate-futures") [643 ms]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.The_last_bar_of_a_window_is_the_one_that_opens_at_its_end(family: "kucoin-spot") [223 ms]
  Passed Bytex.Adapters.Tests.Live.LiveHistoryShapeTests.The_last_bar_of_a_window_is_the_one_that_opens_at_its_end(family: "bitget-usdt") [1 m 33 s]

Test Run Successful.
Total tests: 72
     Passed: 72
 Total time: 6.3965 Minutes
```

### What worked, what broke, and what was unclear?
- **Worked**:
  - Zero-warning build out of the box on Windows 11 with `.NET 10.0.405`.
  - Fast deterministic EMA backtest (5,000 bars in 188 ms) with exact 8-decimal-place accounting parity when recomputed independently from raw `OrderFilled` events.
  - All 72 live venue tests passed across all 8 exchanges without credentials, including rate-limited Bitget futures instrument tier loading.
- **Broke**:
  - Nothing broke during build, backtest, or live venue verification.
- **Unclear / Suggestions**:
  - Running `LiveHistoryShapeTests` for `bitget-usdt` repeats the ~93s full 805-contract instrument load twice (once in `A_candle_still_has_the_shape_the_recordings_assert` and once in `The_last_bar_of_a_window_is_the_one_that_opens_at_its_end`), accounting for ~3m 06s of the 6.4-minute run (plus 1m 33s in `LiveInstrumentShapeTests` = 4m 39s total). Sharing a fixture cache across live history tests for the same venue family—or passing `loadIds` for the single probed symbol in history tests—would cut live venue check wall time from ~6.4 min to under 2 min while keeping full coverage intact.
  - In `Bytex.Examples`, `backtest-ema-cross` prints `Summary()` to stdout without a `--json` or `--output` flag; adding an optional output directory makes automated fill reconciliation even smoother for first-time contributors.

### Did you use AI during this run?
Yes
