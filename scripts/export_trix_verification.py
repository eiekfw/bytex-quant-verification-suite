"""Generate exact Fraction-vs-Decimal TRIX verification trace for the interactive dashboard."""
from __future__ import annotations

import json
from decimal import Decimal, getcontext
from fractions import Fraction
from pathlib import Path

getcontext().prec = 28

# Official trix.md example + 30-bar realistic price wave for interactive step-through inspection
OFFICIAL_SPEC = [Decimal("8")] * 7 + [Decimal("16")]
WAVE_SERIES = [
    Decimal(str(x))
    for x in [
        100.0, 101.2, 102.5, 101.8, 103.4, 105.0, 104.2, 106.8, 108.1, 107.5,
        109.2, 111.0, 110.4, 108.9, 107.2, 106.5, 105.1, 104.8, 106.0, 107.9,
        109.5, 112.1, 114.0, 113.2, 115.6, 117.4, 116.8, 118.9, 120.2, 119.5,
    ]
]


def run_trace(prices: list[Decimal], period: int) -> list[dict]:
    alpha_d = Decimal(2) / Decimal(period + 1)
    alpha_f = Fraction(2, period + 1)
    e1_d = e2_d = e3_d = Decimal(0)
    prev_e3_d = Decimal(0)
    e1_f = e2_f = e3_f = Fraction(0)
    prev_e3_f = Fraction(0)
    rows = []
    for idx, px in enumerate(prices, start=1):
        px_f = Fraction(px)
        if idx == 1:
            e1_d = e2_d = e3_d = px
            e1_f = e2_f = e3_f = px_f
        else:
            e1_d = alpha_d * px + (Decimal(1) - alpha_d) * e1_d
            e2_d = alpha_d * e1_d + (Decimal(1) - alpha_d) * e2_d
            e3_d = alpha_d * e2_d + (Decimal(1) - alpha_d) * e3_d
            e1_f = alpha_f * px_f + (1 - alpha_f) * e1_f
            e2_f = alpha_f * e1_f + (1 - alpha_f) * e2_f
            e3_f = alpha_f * e2_f + (1 - alpha_f) * e3_f

        init = idx > period
        if init:
            trix_d = Decimal(0) if (prev_e3_d == 0 or e3_d == prev_e3_d) else (e3_d - prev_e3_d) / prev_e3_d * Decimal(100)
            trix_f = Fraction(0) if (prev_e3_f == 0 or e3_f == prev_e3_f) else (e3_f - prev_e3_f) / prev_e3_f * 100
            err = abs(float(trix_d) - float(trix_f))
        else:
            trix_d = Decimal(0)
            trix_f = Fraction(0)
            err = 0.0

        rows.append({
            "bar": idx,
            "close": float(px),
            "ema1": round(float(e1_d), 6),
            "ema2": round(float(e2_d), 6),
            "ema3": round(float(e3_d), 6),
            "initialized": init,
            "trixDecimal": round(float(trix_d), 8),
            "trixExact": f"{trix_f.numerator}/{trix_f.denominator}" if init and trix_f.denominator <= 100000 else f"{float(trix_f):.8f}",
            "absError": err,
        })
        prev_e3_d = e3_d
        prev_e3_f = e3_f
    return rows


def main() -> int:
    out = Path("dashboard/data/trix_verification.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "officialSpecCase": {
            "period": 3,
            "description": "Official trix.md test case: seven closes of 8 followed by 16 -> TRIX = 12.5",
            "rows": run_trace(OFFICIAL_SPEC, 3),
        },
        "waveSeries": {
            "period": 5,
            "description": "30-bar non-trivial price wave comparing BYTEX fixed-point decimal vs exact rational oracle",
            "rows": run_trace(WAVE_SERIES, 5),
        },
    }
    out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Wrote {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
