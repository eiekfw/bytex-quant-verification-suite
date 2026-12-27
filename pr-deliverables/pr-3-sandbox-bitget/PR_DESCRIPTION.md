# feat(examples): add Bitget BTC/USDT spot public sandbox config & test

## Summary
Adds `examples/configs/sandbox-bitget-ema-cross.json` per `.github/hackathon/issues/sandbox-bitget.md` (modeled on `sandbox-kucoin-ema-cross.json`), documents the file in `docs/integrations/bitget.md` so `ShippedArtifactsTests` passes, adds a dedicated offline unit test `tests/Bytex.Cli.Tests/BitgetSandboxConfigTests.cs` verifying strict deserialization and client/strategy bindings, and provides an **18-minute continuous live public Bitget WebSocket capture** (`27,739` processed events, `17` consecutive heartbeats, `0` pending queue backlog, `0` disconnects) cross-checked against 25 live Bitget REST 1-minute candles.

## Configuration Details
- **Environment**: `sandbox` (`moduleHostId: "SANDBOX-001"`)
- **Data Client**: `BITGET` (`productType: "spot"`, `instrumentProvider.loadIds: ["bx-market:v2/BITGET/BTCUSDT"]`, zero API credentials required)
- **Execution Client**: `SANDBOX` (`venue: "BITGET"`, `accountType: "cash"`, `startingBalances: ["100000 USDT", "1 BTC"]`)
- **Strategy**: `Bytex.Examples.Strategies.EmaCross` (`fastPeriod: 5`, `slowPeriod: 13`, `tradeSize: 0.01`, `candleSeries: "bx-candle:v2/BITGET/BTCUSDT/minute/1/last/computed"`)

## Offline Verification
- `dotnet build examples/Bytex.Examples/Bytex.Examples.csproj` -> **0 warnings, 0 errors**
- `dotnet test tests/Bytex.Cli.Tests --filter "BitgetSandboxConfigTests|ShippedExampleTests|ShippedArtifactsTests|PublicSurfaceTests"` -> **58 passed, 0 failed, 0 skipped** (3 s):
  - `BitgetSandboxConfigTests` verifies strict `BytexJson.Strict` deserialization, `BitgetProductType.Spot`, `SANDBOX` cash execution client bound to `BITGET`, and `EmaCross` strategy parameters.
  - `ShippedExampleTests` verifies lossless round-trip serialization.
  - `ShippedArtifactsTests` verifies documentation linkage in `docs/integrations/bitget.md`.

## Extended 18-Minute Live Run Evidence (Public Bitget Spot WebSocket + Local Sandbox)
Command executed (with `Bytex.Examples.dll` loaded via `--plugins`):
```sh
dotnet run --project src/Bytex.Cli -- --plugins ./plugins run --config examples/configs/sandbox-bitget-ema-cross.json --display-prices
```

Captured log (2026-12-27 `09:44:52Z` → `10:01:53Z`, **18 continuous minutes**, `17` consecutive heartbeats, **`27,739` events processed / `27,714` live Bitget data messages**, **`0` pending queue**, **`0` disconnects or warnings beyond the expected sandbox display-prices note**):
```text
09:44:52.547 info: Bytex.Core.Engines.MarketDataService[0] Registered data client BITGET
09:44:52.657 info: Bytex.Core.Engines.OrderCoordinator[0] Registered execution client BITGET-SANDBOX for BITGET
09:44:52.808 info: Bytex.Core.Trading.ModuleHost[0] Registered strategy EmaCross-001
09:44:52.809 info: Bytex.Live.TradingNode[0] Starting trading node SANDBOX-001 (Sandbox)
09:44:53.450 info: Bytex.Adapters.Bitget.BitgetDataClient[0] WebSocket connected to wss://ws.bitget.com/v2/ws/public
09:44:53.452 info: Bytex.Core.Engines.MarketDataService[0] Data client BITGET connected
09:44:53.485 info: Bytex.Live.Sandbox.SandboxExecutionClient[0] Asked BITGET for the book of bx-market:v2/BITGET/BTCUSDT: this node's paper venue matches against it
09:44:53.506 info: Bytex.Core.Portfolios.Portfolio[0] Initialized account CashAccount(id=BITGET-SANDBOX, type=Cash, base=None, balances=[100000.00000000 USDT, 1.00000000 BTC])
09:44:53.517 info: Bytex.Core.Engines.OrderCoordinator[0] Execution client BITGET-SANDBOX connected
09:44:53.556 info: Bytex.Core.TradingRuntime.TradingRuntime[0] TradingRuntime SANDBOX-001 running
09:44:53.563 info: Bytex.Live.TradingNode[0] Display prices: quotes subscribed for bx-market:v2/BITGET/BTCUSDT
09:44:53.564 info: Bytex.Live.TradingNode[0] Trading node SANDBOX-001 running with 1 strategies
09:45:53.576 info: Bytex.Live.TradingNode[0] Heartbeat: queue 0 pending / 1594 processed, orders open 0, positions open 0, data 1585, events 1
09:50:53.569 info: Bytex.Live.TradingNode[0] Heartbeat: queue 0 pending / 9938 processed, orders open 0, positions open 0, data 9924, events 1
09:55:53.571 info: Bytex.Live.TradingNode[0] Heartbeat: queue 0 pending / 17981 processed, orders open 0, positions open 0, data 17962, events 1
10:00:53.566 info: Bytex.Live.TradingNode[0] Heartbeat: queue 0 pending / 26051 processed, orders open 0, positions open 0, data 26027, events 1
10:01:53.571 info: Bytex.Live.TradingNode[0] Heartbeat: queue 0 pending / 27739 processed, orders open 0, positions open 0, data 27714, events 1
```

### Bitget Public REST 1-Minute Candle Cross-Check (25 Candles, Same Window)
Fetched immediately after stopping the session from `https://api.bitget.com/api/v2/spot/market/candles?symbol=BTCUSDT&granularity=1min&limit=25` (excerpt of active live window):

| Open (UTC) | Open (USDT) | High (USDT) | Low (USDT) | Close (USDT) | Base Volume (BTC) |
|---|---:|---:|---:|---:|---:|
| `2026-12-27T09:45:00Z` | 49,781.63 | 49,807.63 | 49,778.59 | 49,806.05 | 0.419947 |
| `2026-12-27T09:50:00Z` | 49,758.34 | 49,758.59 | 49,735.59 | 49,754.74 | 2.015077 |
| `2026-12-27T09:55:00Z` | 49,703.30 | 49,710.75 | 49,700.00 | 49,700.00 | 0.719827 |
| `2026-12-27T09:59:00Z` | 49,707.72 | 49,707.72 | 49,672.00 | 49,676.79 | 0.654573 |
| `2026-12-27T10:01:00Z` | 49,716.43 | 49,746.96 | 49,711.48 | 49,714.29 | 4.157588 |

> **Signal consistency note**: BTCUSDT drifted steadily from `49,812.17` (`09:46Z`) down to `49,676.79` (`09:59Z`) during the 13-bar EMA warm-up period, keeping `EMA(5)` below `EMA(13)` throughout the post-warmup bars (`09:57Z–10:01Z`). Zero simulated entries during this window is therefore mathematically consistent with the live Bitget spot tape.
