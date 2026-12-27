"""Run BYTEX Bitget spot sandbox for a fixed duration, capture full console log, and cross-check Bitget REST 1m candles."""
from __future__ import annotations

import datetime
import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path


def main() -> int:
    duration_sec = int(sys.argv[1]) if len(sys.argv) > 1 else 150
    repo = Path("bytex").resolve()
    plugins = Path("scratch/bitget-plugins").resolve()
    log_out = Path("pr-deliverables/pr-3-sandbox-bitget/bitget-live-run.log").resolve()
    rest_out = Path("pr-deliverables/pr-3-sandbox-bitget/bitget-rest-crosscheck.json").resolve()
    log_out.parent.mkdir(parents=True, exist_ok=True)

    cmd = [
        "dotnet", "run", "--no-build",
        "--project", "src/Bytex.Cli",
        "--",
        "--plugins", str(plugins),
        "run",
        "--config", "examples/configs/sandbox-bitget-ema-cross.json",
        "--display-prices",
    ]
    print(f"Starting Bitget sandbox for {duration_sec}s: {' '.join(cmd)}", flush=True)
    t0 = time.monotonic()
    with log_out.open("w", encoding="utf-8", errors="replace") as lf:
        proc = subprocess.Popen(
            cmd,
            cwd=str(repo),
            stdout=lf,
            stderr=subprocess.STDOUT,
            text=True,
        )
        while time.monotonic() - t0 < duration_sec:
            if proc.poll() is not None:
                break
            time.sleep(1.0)
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=5)

    # Fetch live Bitget REST 1-minute candles immediately after stopping
    req = urllib.request.Request(
        "https://api.bitget.com/api/v2/spot/market/candles?symbol=BTCUSDT&granularity=1min&limit=6",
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
    rest_out.write_text(json.dumps(candles, indent=2), encoding="utf-8")

    lines = log_out.read_text(encoding="utf-8", errors="replace").splitlines()
    print(f"Captured {len(lines)} lines to {log_out}")
    for line in lines[:40]:
        print("  " + line)
    if len(lines) > 40:
        print(f"  ... ({len(lines) - 60} lines omitted) ...")
        for line in lines[-20:]:
            print("  " + line)
    print("REST 1m candles:")
    for c in candles:
        print(f"  {c['openTimeUtc']} O={c['open']} H={c['high']} L={c['low']} C={c['close']} V={c['baseVolume']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
