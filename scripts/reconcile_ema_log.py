"""Independently recompute cash balance, PnL, and fees from BYTEX EMA backtest log fills."""
from __future__ import annotations

import re
import sys
from decimal import Decimal
from pathlib import Path

FILL_RE = re.compile(
    r"OrderFilled\(([^,]+),\s+(Buy|Sell)\s+([0-9.]+)\s+@\s+([0-9.]+),\s+commission=([0-9.]+)\s+USDT"
)


def main() -> int:
    log_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("pr-deliverables/issue-1-run-report/ema-quickstart.log")
    raw = log_path.read_bytes()
    encoding = "utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8"
    text = raw.decode(encoding, errors="replace")

    usdt = Decimal("1000000")
    btc = Decimal("10")
    total_fees = Decimal("0")
    buy_fills = 0
    sell_fills = 0
    gross_pnl = Decimal("0")

    for match in FILL_RE.finditer(text):
        _order_id, side, qty_s, px_s, fee_s = match.groups()
        qty = Decimal(qty_s)
        px = Decimal(px_s)
        fee = Decimal(fee_s)
        notional = qty * px
        total_fees += fee
        if side == "Buy":
            buy_fills += 1
            usdt -= notional + fee
            btc += qty
            gross_pnl -= notional
        else:
            sell_fills += 1
            usdt += notional - fee
            btc -= qty
            gross_pnl += notional

    net_pnl = gross_pnl - total_fees
    print(f"Fills parsed: total={buy_fills + sell_fills} (buy={buy_fills}, sell={sell_fills})")
    print(f"Recomputed ending USDT: {usdt:.8f}")
    print(f"Recomputed ending BTC:  {btc:.8f}")
    print(f"Recomputed total fees:  {total_fees:.8f}")
    print(f"Recomputed net PnL:     {net_pnl:.8f}")
    print(f"Recomputed gross PnL:   {gross_pnl:.8f}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
