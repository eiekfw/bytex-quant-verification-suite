"""Run isolated 18-minute live Bitget BTC/USDT spot sandbox to capture EMA(5,13) warm-up, live candles, fills, and REST cross-check."""
from __future__ import annotations

import datetime
import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path


def main() -> int:
    duration_sec = int(sys.argv[1]) if len(sys.argv) > 1 else 1080
    cli_dll = Path("scratch/bitget-cli-bin/bytex.dll").resolve()
    plugins = Path("scratch/bitget-plugins").resolve()
    cfg = Path("scratch/bitget-live/sandbox-bitget-ema-cross.json").resolve()
    log_out = Path("pr-deliverables/pr-3-sandbox-bitget/bitget-live-run.log").resolve()
    rest_out = Path("pr-deliverables/pr-3-sandbox-bitget/bitget-rest-crosscheck.json").resolve()
    log_out.parent.mkdir(parents=True, exist_ok=True)

    cmd = [
        "dotnet", str(cli_dll),
        "--plugins", str(plugins),
        "run",
        "--config", str(cfg),
        "--display-prices",
    ]
    print(f"Starting isolated Bitget sandbox for {duration_sec}s (~{duration_sec/60:.1f} min)...", flush=True)
    t0 = time.monotonic()
    with log_out.open("w", encoding="utf-8", errors="replace") as lf:
        proc = subprocess.Popen(
            cmd,
            stdout=lf,
            stderr=subprocess.STDOUT,
            text=True,
        )
        while time.monotonic() - t0 < duration_sec:
            if proc.poll() is not None:
                break
            time.sleep(2.0)
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=5)

    # Fetch 25 latest Bitget REST 1-minute candles covering the entire 18m capture window
    req = urllib.request.Request(
        "https://api.bitget.com/api/v2/spot/market/candles?symbol=BTCUSDT&granularity=1min&limit=25",
        headers={"User-Agent": "Bytex-Hackathon-Verifier/1.0"},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        rest_payload = json.loads(resp.read().decode("utf-8"))

    candles = []
    for row in rest_payload.get("data", []):
        ts_ms = int(row[0])
        ts_iso = datetime.datetime.fromtimestamp(ts_ms / 1000, datetime.timezone.utc).isoformat()
        candles.append({
            "openTimeUtc": ts_iso,
            "open": row[1],
            "high": row[2],
            "low": row[3],
            "close": row[4],
            "baseVolume": row[5],
        })
    candles.sort(key=lambda c: c["openTimeUtc"])
    rest_out.write_text(json.dumps(candles, indent=2), encoding="utf-8")

    lines = log_out.read_text(encoding="utf-8", errors="replace").splitlines()
    fills = [ln for ln in lines if "OrderFilled" in ln or "Filled " in ln]
    heartbeats = [ln for ln in lines if "Heartbeat:" in ln]
    print(f"DONE: {len(lines)} lines, {len(heartbeats)} heartbeats, {len(fills)} fill lines, {len(candles)} REST candles", flush=True)
    for f in fills[:10]:
        print("  FILL: " + f)
    if heartbeats:
        print("  LAST HB: " + heartbeats[-1])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
