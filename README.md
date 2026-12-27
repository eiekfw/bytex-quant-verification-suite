# BYTEX Quant Verification Suite (`BYTEX-TRADE/bytex` Hackathon)

Four verified, zero-warning upstream contributions to **`BYTEX-TRADE/bytex`** (Engine `v1.0.1`, `.NET 10.0.405`) paired with an interactive, **100% browser-local Verification Workbench** built on **34,320 real 4-hour Binance Spot bars (2023–2026)**.

## Upstream Contributions (`pr-deliverables/`)

| Track | Branch / Deliverable | Key Verified Evidence |
|---|---|---|
| **PR #1 — Community Strategy** | `feat/community-linreg-r2-donchian-breakout` ([patch](pr-deliverables/pr-1-community-strategy/community-strategy.patch)) | Pure JSON v2 strategy (`ind.donchian` + `EMA(200)` + `ind.linreg` $R^2 \ge 0.30$ + ATR risk exit). BTC `+51.50%` (`PF 1.75`, `MaxDD 12.65%`), blind ETH `+53.68%` (`PF 1.83`), profitable on **4/4 majors** (`BTC/ETH/SOL/BNB`), **15/15** stability grid profitable, survives **3× Binance fees (`30 bps`/side)**, `0.00000000 USDT` fill reconciliation diff, `36/36` CLI tests PASS. |
| **PR #2 — Indicator** | `feat/indicator-trix` ([patch](pr-deliverables/pr-2-indicator-trix/trix-indicator.patch)) | `Trix` triple-EMA rate-of-change indicator, `BuiltinIndicatorFactory("TRIX")`, `ind.trix` document node, `CultureInfo.InvariantCulture` + hostile `CommaDecimalCulture` test, BigInteger exact-rational verification (`0.0e+0` error on official `trix.md` spec), `534/534` indicator + `637/637` document + `55/55` CLI tests PASS (`0 warnings`). |
| **PR #3 — Exchange Sandbox** | `feat/sandbox-bitget` ([patch](pr-deliverables/pr-3-sandbox-bitget/sandbox-bitget.patch)) | `examples/configs/sandbox-bitget-ema-cross.json` + `docs/integrations/bitget.md` linkage + `BitgetSandboxConfigTests.cs` (`58/58` CLI tests PASS) + **18-minute continuous live Bitget WebSocket capture** (`27,739` processed events, `17` heartbeats, `0` backlog, `25` REST 1m candles cross-checked). |
| **Issue #1 — Run Report** | [ISSUE_BODY.md](pr-deliverables/issue-1-run-report/ISSUE_BODY.md) | Windows 11 + `.NET 10.0.405` clean build, 5,000-bar EMA quick-start reconciled to `0.00000000 USDT` across 257 fills, and **`72/72` live venue tests PASS** across all 8 exchanges. |

## Interactive Verification Workbench (`dashboard/`)

Launch locally with zero backend dependencies:

```sh
python -m http.server 4173 --bind 127.0.0.1 --directory dashboard
```

- **Strategy Lab**: 5-mode universe switcher (`BTC`, `ETH`, `SOL`, `BNB`, `4-Asset Equal-Weight`), 4-stage live ablation overlay, 48-month calendar heatmap, `0–30 bps` fee-stress chart, 15/15 parameter stability surface, **browser-local `result.json` BigInt 1e8 fill auditor**, **browser-local `strategy.json` topological DAG visualizer & structural validator**, and one-click `.md` PR audit export.
- **TRIX Oracle**: Interactive bar scrubber comparing BYTEX `decimal` output against an exact `BigInteger` rational oracle.
- **Bitget & Venues**: 8-exchange `72/72` live latency audit, 25 live Bitget REST candles, and full 18-minute WebSocket execution log.

## Submission Package (`submission/`)
- **Demo Video (YouTube)**: https://youtu.be/dARbUHPxLhU
- `submission/demo.mp4` — `116.63s`, `1920×1080`, `30 FPS`, H.264 / AAC `48 kHz` with burned English captions
- `submission/cover.png` — Standalone `1920×1080` (16:9) cover artwork
- `submission/subtitles.srt` — 28 synced English cues
- `submission/voiceover_script.md` — Timestamped English voiceover script
- `submission/video_qa_report.md` — `ffprobe` & visual QA report + repo/video title recommendations

## Phase Documentation (`docs/`)
- `docs/01_project_proposal.md`
- `docs/02_design_and_development.md`
- `docs/03_differentiation_upgrade.md`
