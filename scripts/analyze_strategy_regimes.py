"""Compute yearly regime breakdown and walk-forward IS (2023-2024) vs OOS (2025-2026) stats from BYTEX result.json."""
from __future__ import annotations

import datetime
import json
import sys
from decimal import Decimal
from pathlib import Path


def parse_money(val) -> Decimal:
    return Decimal(str(val).split()[0])


def analyze(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    positions = data["positions"]
    by_year: dict[int, list[dict]] = {}
    for p in positions:
        ts_sec = int(p["tsOpened"]) / 1e9
        yr = datetime.datetime.fromtimestamp(ts_sec, datetime.timezone.utc).year
        by_year.setdefault(yr, []).append(p)

    print(f"=== {path.parent.name} ===")
    for yr in sorted(by_year):
        ps = by_year[yr]
        pnls = [parse_money(x["realizedPnl"]) for x in ps]
        wins = sum(1 for v in pnls if v > 0)
        gp = sum((v for v in pnls if v > 0), Decimal("0"))
        gl = sum((-v for v in pnls if v < 0), Decimal("0"))
        pf = (gp / gl) if gl > 0 else Decimal("999")
        print(f"  {yr}: trades={len(ps):2d} wins={wins:2d} ({wins/len(ps)*100:5.1f}%) net_pnl={sum(pnls):+10.2f} PF={pf:5.2f}")

    is_pnls = [parse_money(x["realizedPnl"]) for yr in (2023, 2024) for x in by_year.get(yr, [])]
    oos_pnls = [parse_money(x["realizedPnl"]) for yr in (2025, 2026) for x in by_year.get(yr, [])]
    for label, pnls in [("IS 2023-2024", is_pnls), ("OOS 2025-2026", oos_pnls)]:
        if not pnls:
            continue
        wins = sum(1 for v in pnls if v > 0)
        gp = sum((v for v in pnls if v > 0), Decimal("0"))
        gl = sum((-v for v in pnls if v < 0), Decimal("0"))
        pf = (gp / gl) if gl > 0 else Decimal("999")
        print(f"  {label}: trades={len(pnls):2d} wins={wins:2d} ({wins/len(pnls)*100:5.1f}%) net_pnl={sum(pnls):+10.2f} PF={pf:5.2f}")


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        analyze(Path(arg))
