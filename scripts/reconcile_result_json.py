"""Independently reconcile BYTEX backtest result.json from its fills array using exact Decimal math."""
from __future__ import annotations

import json
import sys
from decimal import Decimal
from pathlib import Path


def reconcile(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    usdt_row = next(c for c in data["currencies"] if c["currency"] == "USDT")
    starting = Decimal(str(usdt_row["startingBalance"]))
    reported_end = Decimal(str(usdt_row["endingBalance"]))
    reported_pnl = Decimal(str(usdt_row["totalPnl"]))
    reported_fees = Decimal(str(usdt_row["totalCommissions"]))

    cash = starting
    base = Decimal("0")
    fees = Decimal("0")
    for fill in data["fills"]:
        qty = Decimal(str(fill["lastQty"]))
        px = Decimal(str(fill["lastPx"]))
        comm_raw = fill["commission"]
        # commission may be "12.34 USDT" or object/number
        if isinstance(comm_raw, str):
            fee = Decimal(comm_raw.split()[0])
        elif isinstance(comm_raw, dict):
            fee = Decimal(str(comm_raw["amount"]))
        else:
            fee = Decimal(str(comm_raw))
        side = str(fill["side"]).lower()
        fees += fee
        if side == "buy":
            cash -= qty * px + fee
            base += qty
        else:
            cash += qty * px - fee
            base -= qty

    diff_end = cash - reported_end
    diff_pnl = (cash - starting) - reported_pnl
    diff_fees = fees - reported_fees
    print(f"{path.parent.name}: fills={len(data['fills'])} positions={data['trades']['closedPositions']} "
          f"end={cash:.8f} (diff={diff_end:.8f}) pnl={cash-starting:.8f} (diff={diff_pnl:.8f}) "
          f"fees={fees:.8f} (diff={diff_fees:.8f}) residual_base={base:.8f}")
    assert abs(diff_end) <= Decimal("0.00000001"), f"Ending balance drift: {diff_end}"
    assert abs(diff_fees) <= Decimal("0.00000001"), f"Fee drift: {diff_fees}"
    assert base == Decimal("0"), f"Non-zero residual base: {base}"


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        reconcile(Path(arg))
