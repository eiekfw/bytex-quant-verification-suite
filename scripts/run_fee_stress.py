"""Run real BYTEX fee/friction stress tests (0, 5, 10, 20, 30 bps) on BTCUSDT and ETHUSDT 4h."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path


def make_fee_run(run_id: str, symbol: str, doc_path: str, fee_bps: int) -> dict:
    fee_rate = fee_bps / 10000.0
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
                "feeModel": {
                    "kind": "percent",
                    "rate": fee_rate,
                },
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
                "payload": {
                    "documentPath": doc_path,
                    "strategyId": run_id,
                },
            }
        ],
        "outputDirectory": "./scratch/strategy-lab/reports",
    }


def main() -> int:
    lab = Path("scratch/strategy-lab")
    btc_doc = "./scratch/strategy-final/strategy.json"
    eth_doc = lab / "strategy-final-ethusdt.json"
    eth_doc.write_text(
        Path("scratch/strategy-final/strategy.json").read_text(encoding="utf-8").replace("BTCUSDT", "ETHUSDT"),
        encoding="utf-8",
    )

    fee_levels = [0, 5, 10, 20, 30]
    runs = []
    for bps in fee_levels:
        runs.append(make_fee_run(f"fee-btc-{bps}bps", "BTCUSDT", btc_doc, bps))
        runs.append(make_fee_run(f"fee-eth-{bps}bps", "ETHUSDT", f"./{eth_doc.as_posix()}", bps))

    batch = lab / "fee-stress-batch.json"
    batch.write_text(json.dumps(runs, indent=2), encoding="utf-8")
    proc = subprocess.run(
        ["dotnet", "run", "--no-build", "--project", "bytex/src/Bytex.Cli", "--", "backtest", "--config", str(batch)],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        print("CLI failed; checking feeModel schema...")
        print(proc.stdout)
        print(proc.stderr)
        return proc.returncode

    rep = lab / "reports"
    summary = {"BTCUSDT": [], "ETHUSDT": []}
    for bps in fee_levels:
        for sym, key in [("btc", "BTCUSDT"), ("eth", "ETHUSDT")]:
            rid = f"fee-{sym}-{bps}bps"
            d = json.loads((rep / rid / "result.json").read_text(encoding="utf-8"))
            u = next(c for c in d["currencies"] if c["currency"] == "USDT")
            row = {
                "feeBps": bps,
                "returnPct": round(float(u["totalPnl"]) / 1000.0, 2),
                "endingUsdt": round(float(u["endingBalance"]), 2),
                "totalFees": round(float(u["totalCommissions"]), 2),
                "maxDdPct": round(float(u["maxDrawdownPercent"]), 2),
                "profitFactor": round(float(u["profitFactor"]), 2),
                "sharpe": round(float(u["sharpeRatio"]), 2),
                "trades": int(d["trades"]["closedPositions"]),
            }
            summary[key].append(row)
            print(f"{key} {bps:2d} bps -> ret={row['returnPct']:+6.2f}% DD={row['maxDdPct']:5.2f}% PF={row['profitFactor']:4.2f} Sharpe={row['sharpe']:4.2f} fees=${row['totalFees']:,.2f}")

    (lab / "fee_stress.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
