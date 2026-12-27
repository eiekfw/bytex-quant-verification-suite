# feat(indicators): add TRIX indicator and ind.trix document node

## Summary
Implements the **TRIX** oscillator (`Bytex.Indicators.Trix`) per `.github/hackathon/issues/trix.md`, registers it in `BuiltinIndicatorFactory` under `"TRIX"`, exposes the matching `ind.trix` strategy-document node in `Bytex.Documents`, updates the public API surface snapshot (`api/Bytex.Indicators.txt`) and indicator guide (`docs/concepts/indicators.md`), and adds an independently verified unit test suite backed by an arbitrary-precision `BigInteger` rational oracle.

## Mathematical & Lifecycle Conventions
- **Formula**: Three cascaded `ExponentialMovingAverage(period, priceType)` stages using the engine's first-value EMA seed (`alpha = 2 / (period + 1)`), reporting the one-period percentage change of the third stage:
  - `TRIX[t] = 100 * (EMA3[t] - EMA3[t-1]) / EMA3[t-1]`
- **Warm-up / First valid observation**: `IsInitialized` transitions to `true` on input `period + 1`, the first bar with two consecutive initialized third-stage EMA values (matching the engine's `RateOfChange` and first-value-seeded EMA conventions; `Period = 1` reduces to 1-bar percentage ROC on input `2`).
- **Zero-previous convention**: When `EMA3[t-1] == 0`, `Value` reports `0m` instead of throwing `DivideByZeroException`, and `IsInitialized` remains monotonically `true`.
- **Precision**: Fixed-point `decimal` throughout (`Scales.Percent`); no `double`/`float` arithmetic.

## Files Changed
- `src/Bytex.Indicators/Oscillators.cs` — `Trix` indicator class (`DefaultPeriod = 15`, `Period`, `Value`, `UpdateRaw`, `Reset`)
- `src/Bytex.Indicators/IndicatorFactory.cs` — `"TRIX"` factory registration (`period`, `priceType`)
- `src/Bytex.Documents/Catalog/Types/IndicatorNodes.cs` — `ind.trix` built-in document node
- `api/Bytex.Indicators.txt` — updated public API surface snapshot
- `docs/concepts/indicators.md` — documented `TRIX` row, warm-up bar count, and zero-previous convention
- `tests/Bytex.Indicators.Tests/TrixTests.cs` — numerical test (`period=3`, seven `8`s then `16` -> `12.5`), exact `BigInteger` rational oracle across periods `1, 3, 5, 15`, hostile comma-decimal culture test, period-1 ROC equivalence, constant/zero-previous/negative-period edge cases, tick/quote priceType routing, factory & `Reset()` replay parity
- `tests/Bytex.Documents.Tests/TrixDocumentNodeTests.cs` — end-to-end `DocumentStrategy` backtest verifying `ind.trix` outputs exact `12.5m` on the official numerical spec sequence
- `tests/Bytex.Indicators.Tests/Support/Check.cs`, `BuiltinIndicatorFactoryTests.cs`, `IndicatorContractTests.cs` — full contract & factory sweep integration
- `tests/Bytex.Documents.Tests/CatalogTests.cs` — updated built-in indicator node count (`28 -> 29`, total `88 -> 89`)

## Verification
- `dotnet build` -> **0 warnings, 0 errors** (.NET 10.0.405 on Windows 11 x64)
- `dotnet test tests/Bytex.Indicators.Tests/Bytex.Indicators.Tests.csproj` -> **534 passed, 0 failed, 0 skipped** (332 ms)
- `dotnet test tests/Bytex.Documents.Tests/Bytex.Documents.Tests.csproj` -> **637 passed, 0 failed, 0 skipped** (8 s; includes `CatalogTests`, `WhatANodeOutputMeansTests`, `EveryNodeTypeRunsTests`, and `TrixDocumentNodeTests`)
- `dotnet test tests/Bytex.Cli.Tests/Bytex.Cli.Tests.csproj --filter "PublicSurfaceTests|ShippedArtifactsTests|ShippedExampleTests"` -> **55 passed, 0 failed, 0 skipped** (3 s; confirms `api/Bytex.Indicators.txt` matches compiled assembly)
