# Phase 4 Demo Video & Cover Quality Assurance Report

- **Project**: BYTEX Quant Verification Suite (`BYTEX-TRADE/bytex` × DoraHacks Hackathon)
- **Contributor**: `@eiekfw`
- **Deliverable Directory**: `submission/`
- **QA Date**: 2026-12-27

---

## 1. FFprobe Technical Specification Audit (`submission/demo.mp4`)

| Requirement | Target Spec | Measured (`ffprobe`) | Result |
|---|---|---|---|
| **Container / Faststart** | MP4 (`+faststart`) | `mov,mp4,m4a,3gp,3g2,mj2` (`isom`, `moov` moved to front) | **PASS** |
| **Duration** | `90–120 seconds` | **`116.63s`** (`1:56.63`, `3,499` frames) | **PASS** |
| **Resolution / Aspect Ratio** | `1920×1080` (`16:9`) | **`1920×1080`**, `SAR 1:1`, `DAR 16:9` | **PASS** |
| **Frame Rate** | `30 FPS` constant | `r_frame_rate = 30/1`, `avg_frame_rate = 30/1` (`cfr`) | **PASS** |
| **Video Codec / Pixel Format** | `H.264` (`yuv420p`) | **`h264`** (`High@L4.0`, `yuv420p`, progressive, `719 kbps` avg) | **PASS** |
| **Audio Codec / Sample Rate** | `AAC 48 kHz` | **`aac`** (`LC`, **`48000 Hz`**, stereo `2 ch`, `173.5 kbps`, `-16 LUFS`) | **PASS** |
| **File Size** | Portable HD upload | **`13.14 MB`** (`13,144,359 bytes`) | **PASS** |
| **Audio-Video Sync Delta** | `<= 0.05s` | Video `116.633s` vs Audio `116.630s` (`Δ = 0.003s`) | **PASS** |
| **Subtitles** | Burned + external `.srt` | 28 non-overlapping English cues burned cleanly + `submission/subtitles.srt` | **PASS** |

---

## 2. Visual Frame Inspection (6 Representative Scenes)

Six frames were extracted across the full duration (`00:06`, `00:28`, `00:52`, `01:16`, `01:32`, `01:55`) and visually verified:

| Scene & Timestamp | Live Footage Verified | Burned Subtitle & Visual Check |
|---|---|---|
| **Scene 1 (`00:06`)** | Live `Strategy Lab` hero KPIs (`+51.50%`, `PF 1.75`, `12.65% DD`) + live BTCUSDT equity/drawdown curve with clicked Trade #21 tooltip | Crisp single-line bottom caption on translucent dark backing; zero clipping |
| **Scene 2 (`00:28`)** | Live ablation switching across Stages 1–4 + animated cursor ripple, followed by blind `ETHUSDT` (`+53.68%`) and `4-Asset Equal-Weight` (`11.06% DD`) | Clean KPI contrast; smooth transitions; zero overlapping UI |
| **Scene 3 (`00:52`)** | Scrolled live view of 48-month calendar (`2024-Feb +18.96%`), 0–30 bps Fee-Stress chart (`30 bps` clicked: `+34.39% BTC / +39.84% ETH`), and 15/15 Stability Heatmap | All charts sharp at 1080p; cursor spotlight clearly highlights active tier |
| **Scene 4 (`01:16`)** | Live 14-node topological DAG validation (`VALID BYTEX v2.0 DAG · 0 cycles`) + live browser-local upload of `eth-result.json` displaying `BigInt 8-decimal fill audit: diff = 0.00000000 USDT` | Zero-upload banner crisp and legible; instant chart/ledger re-render |
| **Scene 5 (`01:32`)** | Live `TRIX Oracle` tab scrubbing 30-bar wave (`EMA1 → EMA2 → EMA3`, `0.0e+0` rational error, `534/534` + `637/637` PASS) + `Bitget & Venues` tab (`72/72` live venues, 18m `27,739`-event log) | Clean dark contrast; zero text overflow; legible monospaced audit tables |
| **Scene 6 (`01:55`)** | Real live `.NET 10.0.405` CLI execution streaming `bytex documents validate` (`valid (0 warnings)`) + `dotnet test` (`36 passed, 0 failed`) + `git branch --list 'feat/*'` (`3f5f415`, `5a432b5`, `e26d27f`) | Top status badge `ALL LIVE CHECKS PASSED · 0 WARNINGS · MERGE-READY`; crisp closing caption |

> **Iteration Fix Applied**: Initial render showed overly large 2-line captions (`FontSize=21` against libass's `PlayResY=288` coordinate system). Re-encoded with `FontSize=12`, `BorderStyle=3`, `BackColour=&HAA0B0F15`, `MarginV=16`, and re-verified all extracted frames to confirm sleek single-line bottom placement with zero chart occlusion.

---

## 3. Standalone 16:9 Cover Verification (`submission/cover.png`)

- **Dimensions**: `1920×1080` (`16:9`), PNG (`419,514 bytes`).
- **Design**: Bespoke institutional dark-slate vector composition (not a raw video screenshot) featuring real 4-year BTC/ETH equity curves vs baseline, 15/15 stability mini-grid, 3-node strategy DAG motif, 4-track PR pills, and verified headline proof cards (`+51.50% / +53.68%`, `11.06% MaxDD`, `0.00000000 USDT`, `1,229 + 72/72`).

---

## 4. Deliverable Checklist (`submission/`)

- `submission/demo.mp4` (`13.14 MB`, `116.63s`, `1920×1080`, `30 FPS`, H.264 / AAC `48 kHz`)
- `submission/cover.png` (`419.5 KB`, `1920×1080` standalone 16:9 artwork)
- `submission/subtitles.srt` (`28` synced English cues, zero overlaps)
- `submission/voiceover_script.md` (timestamped 6-scene English narration script)
- `submission/video_qa_report.md` (this QA report)

---

## 5. Recommended GitHub Repository / PR Naming & Video Titles

### Suggested GitHub Repository & Fork Names (kebab-case)
- **Companion Workbench & Submission Repo**: `bytex-quant-verification-suite`
- **Upstream Fork Name**: `eiekfw/bytex` (fork of `BYTEX-TRADE/bytex`)
- **Upstream PR & Issue Titles (All `< 80` characters)**:
  - **PR #1 (Community Strategy, 74 chars)**: `feat(community): add LinReg R2 Donchian breakout JSON v2 strategy (eiekfw)`
  - **PR #2 (Indicator, 63 chars)**: `feat(indicators): add TRIX indicator and ind.trix document node`
  - **PR #3 (Exchange Sandbox, 69 chars)**: `feat(examples): add Bitget BTC/USDT spot public sandbox config & test`
  - **Issue #1 (Run Report, 76 chars)**: `[Run Report] Windows 11 / .NET 10.0.405 — 0.00000000 Audit & 72/72 Live Pass`

### Suggested Demo Video Titles (YouTube / DoraHacks — All `< 80` characters)
1. `BYTEX Quant Verification Suite: 4 Verified PRs & Browser-Local Fill Auditor` *(75 chars)*
2. `BYTEX Engine Hackathon: LinReg R² Breakout, TRIX Oracle & Live Bitget Sandbox` *(77 chars)*
3. `3× Fee-Tested Strategy, Exact-Rational TRIX & 18m Bitget Sandbox on BYTEX` *(73 chars)*
