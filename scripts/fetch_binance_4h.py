"""Deterministically fetch closed Binance spot BTCUSDT 4h candles for BYTEX backtesting.

Outputs CSV with columns: timestamp,open,high,low,close,volume
where `timestamp` is the bar close time in Unix milliseconds (open_time + 4h),
matching BYTEX's close-stamped candle convention.
"""
from __future__ import annotations

import csv
import hashlib
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

BASE_URL = "https://data-api.binance.vision/api/v3/klines"
INTERVAL_MS = 4 * 60 * 60 * 1000  # 4h = 14,400,000 ms
LIMIT = 1000

# Fixed reproducible window: 2023-01-01 00:00:00 UTC to 2026-12-01 00:00:00 UTC (exclusive of open >= end)
START_MS = 1672531200000  # 2023-01-01T00:00:00Z
END_MS = 1796083200000    # 2026-12-01T00:00:00Z


def fetch_klines(symbol: str, start_ms: int, end_ms: int) -> list[list]:
    rows: list[list] = []
    cursor = start_ms
    while cursor < end_ms:
        params = urllib.parse.urlencode({
            "symbol": symbol,
            "interval": "4h",
            "startTime": cursor,
            "endTime": end_ms - 1,
            "limit": LIMIT,
        })
        req = urllib.request.Request(
            f"{BASE_URL}?{params}",
            headers={"User-Agent": "Bytex-Hackathon-DataFetcher/1.0"},
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            batch = json.loads(resp.read().decode("utf-8"))
        if not batch:
            break
        rows.extend(batch)
        last_open = int(batch[-1][0])
        if last_open < cursor:
            break
        cursor = last_open + INTERVAL_MS
        if len(batch) < LIMIT:
            break
        time.sleep(0.1)
    return rows


def main() -> int:
    symbol = sys.argv[1] if len(sys.argv) > 1 else "BTCUSDT"
    out_path = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("data") / f"{symbol.lower()}-4h-2023-2026.csv"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    raw = fetch_klines(symbol, START_MS, END_MS)
    seen_close: set[int] = set()
    cleaned: list[tuple[int, str, str, str, str, str]] = []
    for k in raw:
        open_ms = int(k[0])
        close_ms = open_ms + INTERVAL_MS
        if close_ms in seen_close or open_ms >= END_MS:
            continue
        seen_close.add(close_ms)
        cleaned.append((close_ms, k[1], k[2], k[3], k[4], k[5]))

    cleaned.sort(key=lambda r: r[0])

    with out_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["timestamp", "open", "high", "low", "close", "volume"])
        writer.writerows(cleaned)

    sha256 = hashlib.sha256(out_path.read_bytes()).hexdigest()
    print(f"symbol={symbol} rows={len(cleaned)} first_close={cleaned[0][0]} last_close={cleaned[-1][0]}")
    print(f"path={out_path.resolve()}")
    print(f"sha256={sha256}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
