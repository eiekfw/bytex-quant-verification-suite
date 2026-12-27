"""Run blind SOLUSDT & BNBUSDT 4-year backtests + 15-cell BTCUSDT parameter stability sweep in BYTEX."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path


def make_run(run_id: str, symbol: str, doc_path: str, overrides: dict | None = None) -> dict:
    payload: dict = {
        "documentPath": doc_path,
        "strategyId": run_id,
    }
    if overrides:
        payload["parameterOverrides"] = overrides
    return {
        "engine": {
            "runId": run_id,
            "tradingRuntime": {
                "moduleHostId": "BACKTESTER-001",
                "environment": "backtest",
                "loadState": False,
                "saveState": False,
                "orderCoordinator": {"logEvents": False},
            },
        },
        "venues": [
            {
                "venue": "BINANCE",
                "omsType": "netting",
                "accountType": "cash",
                "startingBalances": ["100000 USDT"],
                "barExecution": "ohlcPath",
            }
        ],
        "data": [
            {
                "catalogPath": "./catalog",
                "dataKind": "bars",
                "candleSeries": f"bx-candle:v2/BINANCE/{symbol}/hour/4/last/provider",
            }
        ],
        "strategies": [
            {
                "providerId": "bytex.document",
                "name": run_id,
                "payload": payload,
            }
        ],
        "outputDirectory": "./scratch/strategy-lab/reports",
    }


def main() -> int:
    lab = Path("scratch/strategy-lab")
    base_doc = Path("scratch/strategy-final/strategy.json").read_text(encoding="utf-8")

    runs: list[dict] = []

    # 1. Blind cross-asset SOLUSDT & BNBUSDT (both Baseline and Locked Stage 3)
    for sym in ["SOLUSDT", "BNBUSDT"]:
        sym_doc = lab / f"strategy-final-{sym.lower()}.json"
        sym_doc.write_text(base_doc.replace("BTCUSDT", sym), encoding="utf-8")
        prefix = sym.lower().replace("usdt", "")
        runs.append(make_run(
            f"{prefix}-ablation-1-baseline-donchian",
            sym,
            f"./{sym_doc.as_posix()}",
            {"macroEmaPeriod": 20, "minRSquared": 0},
        ))
        runs.append(make_run(
            f"{prefix}-ablation-3-linreg-r2",
            sym,
            f"./{sym_doc.as_posix()}",
        ))

    # 2. 15-cell Parameter Stability Surface on BTCUSDT (3 breakoutPeriods x 5 minRSquared)
    btc_doc = "./scratch/strategy-final/strategy.json"
    for bp in [15, 20, 30]:
        for r2 in [0.15, 0.25, 0.30, 0.40, 0.50]:
            r2_tag = str(int(round(r2 * 100))).zfill(2)
            runs.append(make_run(
                f"grid-bp{bp}-r2_{r2_tag}",
                "BTCUSDT",
                btc_doc,
                {"breakoutPeriod": bp, "minRSquared": r2},
            ))

    batch_path = lab / "phase3-sweeps-batch.json"
    batch_path.write_text(json.dumps(runs, indent=2), encoding="utf-8")
    print(f"Running {len(runs)} real BYTEX backtests via {batch_path}...", flush=True)

    proc = subprocess.run(
        ["dotnet", "run", "--no-build", "--project", "bytex/src/Bytex.Cli", "--", "backtest", "--config", str(batch_path)],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        print(proc.stdout)
        print(proc.stderr)
        return proc.returncode

    rep = lab / "reports"
    print("\n=== CROSS-ASSET SUMMARY (SOL & BNB) ===")
    for run in runs[:4]:
        rid = run["engine"]["runId"]
        data = json.loads((rep / rid / "result.json").read_text(encoding="utf-8"))
        u = next(c for c in data["currencies"] if c["currency"] == "USDT")
        print(f"  {rid:36s} end={float(u['endingBalance']):10.2f} ret={float(u['totalPnl'])/1000:+6.2f}% "
              f"DD={float(u['maxDrawdownPercent']):5.2f}% PF={float(u['profitFactor']):4.2f} "
              f"Sharpe={float(u['sharpeRatio']):4.2f} trades={data['trades']['closedPositions']}")

    print("\n=== 15-CELL STABILITY SURFACE (BTCUSDT 4h) ===")
    grid = []
    for run in runs[4:]:
        rid = run["engine"]["runId"]
        ov = run["strategies"][0]["payload"]["parameterOverrides"]
        data = json.loads((rep / rid / "result.json").read_text(encoding="utf-8"))
        u = next(c for c in data["currencies"] if c["currency"] == "USDT")
        row = {
            "runId": rid,
            "breakoutPeriod": ov["breakoutPeriod"],
            "minRSquared": ov["minRSquared"],
            "returnPct": round(float(u["totalPnl"]) / 1000.0, 2),
            "maxDdPct": round(float(u["maxDrawdownPercent"]), 2),
            "profitFactor": round(float(u["profitFactor"]), 2),
            "sharpe": round(float(u["sharpeRatio"]), 2),
            "trades": int(data["trades"]["closedPositions"]),
        }
        grid.append(row)
        print(f"  BP={row['breakoutPeriod']:2d} R2={row['minRSquared']:.2f} -> ret={row['returnPct']:+6.2f}% DD={row['maxDdPct']:5.2f}% PF={row['profitFactor']:4.2f} Sharpe={row['sharpe']:4.2f} trades={row['trades']}")

    (lab / "stability_grid.json").write_text(json.dumps(grid, indent=2), encoding="utf-8")
    profitable = sum(1 for g in grid if g["returnPct"] > 0 and g["profitFactor"] > 1.0)
    print(f"\nProfitable cells: {profitable}/{len(grid)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
