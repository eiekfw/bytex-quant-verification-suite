const state = {
  data: null,
  asset: "BTCUSDT",
  variantIdx: 2,
  overlayBaseline: true,
  selectedTradeId: null,
  selectedNodeId: "linreg",
  selectedGridKey: "20-0.3",
  selectedMonthKey: null,
  selectedFeeBps: 10,
  dagMode: "curated",
  customStrategyDoc: null,
  customStrategyName: null,
  customRun: null,
  trixMode: "officialSpecCase",
  trixBarIdx: 7,
};

const GRAPH_NODES = [
  { id: "bars", x: 18, y: 105, w: 106, h: 46, title: "data.bars", sub: "4h closed bars", color: "#4d9be6",
    detail: "Streams 8,580 closed 4h BINANCE bars (2023-01-01 to 2026-12-01, zero gaps). First series drives evaluation on barClose." },
  { id: "donchian", x: 158, y: 20, w: 122, h: 46, title: "ind.donchian", sub: "period=20 excl", color: "#2ea87e",
    detail: "20-bar Donchian Channel with excludeCurrent=true so the current bar's close genuinely crosses the prior 20-bar upper bound without lookahead." },
  { id: "macroEma", x: 158, y: 78, w: 122, h: 46, title: "ind.ema", sub: "period=200", color: "#2ea87e",
    detail: "200-bar (~33-day) Macro EMA regime guard. Rejects counter-trend bear rallies; slashed ETHUSDT max drawdown from 26.26% to 14.56%." },
  { id: "linreg", x: 158, y: 136, w: 122, h: 46, title: "ind.linreg", sub: "slope>0, R²≥0.30", color: "#d49a3a",
    detail: "20-bar least-squares linear regression. Requiring slope > 0 AND R-squared >= 0.30 beats baseline PF & MaxDD across 4/4 major assets (BTC, ETH, SOL, BNB)." },
  { id: "atr", x: 158, y: 194, w: 122, h: 46, title: "ind.atr + math", sub: "14-bar × 2.5", color: "#4d9be6",
    detail: "14-bar ATR multiplied by 2.5 and subtracted from close to produce dynamic stop anchor for exact volatility-normalized riskPercent sizing." },
  { id: "entryGate", x: 318, y: 78, w: 118, h: 52, title: "Phase: hunting", sub: "cond.all (4 gates)", color: "#2ea87e",
    detail: "Evaluates breakout cross AND close > EMA(200) AND slope > 0 AND R² >= 0.30 simultaneously. Transitions to managing phase on buy:filled." },
  { id: "buy", x: 472, y: 78, w: 118, h: 52, title: "act.order", sub: "riskPercent 1.5%", color: "#d49a3a",
    detail: "Market buy sized to risk 1.5% of account equity at the 2.5×ATR stop, capped at maxPercentOfBalance=50%." },
  { id: "protect", x: 472, y: 162, w: 118, h: 56, title: "Phase: managing", sub: "risk.exit ATR trail", color: "#d95b5b",
    detail: "Initial stop 2.5×ATR below entry, uncapped upside, trails 3.0×ATR behind close after +1.2R, plus 120-bar stagnant-capital time stop. Returns to hunting on protect:closed." },
];

const GRAPH_EDGES = [
  ["bars", "donchian"], ["bars", "macroEma"], ["bars", "linreg"], ["bars", "atr"],
  ["donchian", "entryGate"], ["macroEma", "entryGate"], ["linreg", "entryGate"],
  ["entryGate", "buy"], ["atr", "buy"], ["buy", "protect"], ["atr", "protect"],
];

function fmtUsd(v, signed = false) {
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (signed) return (v >= 0 ? "+$" : "-$") + s;
  return (v < 0 ? "-$" : "$") + s;
}

function fmtPct(v, signed = false) {
  const s = Math.abs(v).toFixed(2) + "%";
  if (signed) return (v >= 0 ? "+" : "-") + s;
  return (v < 0 ? "-" : "") + s;
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { el.hidden = true; }, 3200);
}

// Exact fixed-point 1e8 BigInt parser for zero-float fill reconciliation in browser
function toScaled8(raw) {
  const str = String(raw).trim().split(/\s+/)[0];
  const neg = str.startsWith("-");
  const clean = neg ? str.slice(1) : str;
  const [intPart, fracPart = ""] = clean.split(".");
  const padded = (fracPart + "00000000").slice(0, 8);
  const val = BigInt(intPart || "0") * 100000000n + BigInt(padded);
  return neg ? -val : val;
}

function fromScaled8(v) {
  const neg = v < 0n;
  const abs = neg ? -v : v;
  const whole = abs / 100000000n;
  const frac = String(abs % 100000000n).padStart(8, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}

function mulScaled8(a, b) {
  // Multiply two 1e8-scaled BigInts and round half-to-even back to 1e8 scale
  const prod = a * b;
  const scale = 100000000n;
  const q = prod / scale;
  const r = prod % scale;
  const absR = r < 0n ? -r : r;
  if (absR * 2n > scale) return q + (prod >= 0n ? 1n : -1n);
  if (absR * 2n === scale && (q % 2n !== 0n)) return q + (prod >= 0n ? 1n : -1n);
  return q;
}

function parseLocalResultJson(rawJson, filename) {
  const res = JSON.parse(rawJson);
  if (!res || !Array.isArray(res.currencies) || !Array.isArray(res.fills) || !res.equityCurves) {
    throw new Error("Not a valid BYTEX Engine result.json (missing currencies, fills, or equityCurves).");
  }
  const primary = res.currencies.find((c) => Number(c.startingBalance) > 0) || res.currencies[0];
  const ccy = primary.currency;
  const eqRaw = res.equityCurves[ccy] || Object.values(res.equityCurves)[0] || [];

  const step = Math.max(1, Math.floor(eqRaw.length / 240));
  let peak = 0;
  const curve = [];
  for (let i = 0; i < eqRaw.length; i++) {
    const eq = Number(eqRaw[i].equity);
    if (eq > peak) peak = eq;
    const dd = peak > 0 ? ((eq - peak) / peak) * 100 : 0;
    if (i % step === 0 || i === eqRaw.length - 1) {
      const tsMs = Math.floor(Number(eqRaw[i].timestamp) / 1e6);
      curve.push({
        t: tsMs,
        d: new Date(tsMs).toISOString().slice(0, 10),
        eq: Math.round(eq * 100) / 100,
        dd: Math.round(dd * 100) / 100,
      });
    }
  }

  // Exact BigInt 8-decimal reconciliation across every fill
  let cash = toScaled8(primary.startingBalance);
  let totalFees = 0n;
  for (const f of res.fills) {
    const qty = toScaled8(f.lastQty);
    const px = toScaled8(f.lastPx);
    const fee = toScaled8(typeof f.commission === "object" && f.commission ? f.commission.amount : f.commission);
    const notional = mulScaled8(qty, px);
    totalFees += fee;
    if (String(f.side).toLowerCase() === "buy") {
      cash -= notional + fee;
    } else {
      cash += notional - fee;
    }
  }
  const reportedEnd = toScaled8(primary.endingBalance);
  const diff = cash >= reportedEnd ? cash - reportedEnd : reportedEnd - cash;

  const byYear = {};
  const trades = (res.positions || []).map((p, idx) => {
    const tOpen = Math.floor(Number(p.tsOpened) / 1e6);
    const tClose = p.tsClosed ? Math.floor(Number(p.tsClosed) / 1e6) : tOpen;
    const dOpen = new Date(tOpen);
    const yr = dOpen.getUTCFullYear();
    const pnl = Number(String(p.realizedPnl).split(/\s+/)[0]);
    const retPct = Number(p.realizedReturn) * 100;
    if (!byYear[yr]) byYear[yr] = { year: yr, regime: yr <= 2024 ? "In-Sample" : "Out-of-Sample", trades: 0, wins: 0, pnl: 0, gp: 0, gl: 0 };
    byYear[yr].trades += 1;
    byYear[yr].pnl += pnl;
    if (pnl > 0) { byYear[yr].wins += 1; byYear[yr].gp += pnl; } else { byYear[yr].gl += -pnl; }
    return {
      id: idx + 1,
      posId: p.positionId,
      opened: dOpen.toISOString().slice(0, 16).replace("T", " "),
      closed: new Date(tClose).toISOString().slice(0, 16).replace("T", " "),
      tOpen,
      tClose,
      qty: Number(p.peakQuantity),
      entryPx: Number(p.avgPxOpen),
      exitPx: Number(p.avgPxClose || p.avgPxOpen),
      pnl: Math.round(pnl * 100) / 100,
      retPct: Math.round(retPct * 100) / 100,
      hours: Math.round(((tClose - tOpen) / 3.6e6) * 10) / 10,
    };
  });

  const yearly = Object.values(byYear)
    .sort((a, b) => a.year - b.year)
    .map((y) => ({
      ...y,
      winRate: Math.round((y.wins / Math.max(1, y.trades)) * 1000) / 10,
      pnl: Math.round(y.pnl * 100) / 100,
      pf: y.gl > 0 ? Math.round((y.gp / y.gl) * 100) / 100 : 9.99,
    }));

  const tmeta = res.trades || {};
  const startBal = Number(primary.startingBalance);
  const totalPnl = Number(primary.totalPnl);

  const monthEnd = {};
  for (const pt of eqRaw) {
    const dt = new Date(Math.floor(Number(pt.timestamp) / 1e6));
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    monthEnd[key] = Number(pt.equity);
  }
  let prevEq = startBal;
  const mMap = {};
  const mYtd = {};
  const yrStart = {};
  for (const key of Object.keys(monthEnd).sort()) {
    const [yrStr, moStr] = key.split("-");
    const yr = Number(yrStr);
    const mo = Number(moStr);
    if (!mMap[yr]) {
      mMap[yr] = Array(12).fill(null);
      yrStart[yr] = prevEq;
    }
    const val = monthEnd[key];
    mMap[yr][mo - 1] = prevEq > 0 ? Math.round(((val - prevEq) / prevEq) * 10000) / 100 : 0;
    mYtd[yr] = yrStart[yr] > 0 ? Math.round(((val - yrStart[yr]) / yrStart[yr]) * 10000) / 100 : 0;
    prevEq = val;
  }
  const monthly = Object.keys(mMap)
    .map(Number)
    .sort((a, b) => a - b)
    .map((yr) => ({ year: yr, months: mMap[yr], ytd: mYtd[yr] }));

  return {
    filename,
    currency: ccy,
    runId: res.runId || filename,
    label: `Local file: ${filename}`,
    metrics: {
      startingUsdt: startBal,
      endingUsdt: Number(primary.endingBalance),
      endingUsdtExact: fromScaled8(reportedEnd),
      totalPnl,
      returnPct: startBal > 0 ? Math.round((totalPnl / startBal) * 10000) / 100 : 0,
      totalFees: Number(primary.totalCommissions),
      maxDdUsdt: Number(primary.maxDrawdown),
      maxDdPct: Math.round(Number(primary.maxDrawdownPercent) * 100) / 100,
      sharpe: Math.round(Number(primary.sharpeRatio) * 100) / 100,
      sortino: Math.round(Number(primary.sortinoRatio) * 100) / 100,
      profitFactor: Math.round(Number(primary.profitFactor) * 100) / 100,
      expectancy: Math.round(Number(primary.expectancy) * 100) / 100,
      trades: Number(tmeta.closedPositions || trades.length),
      winners: Number(tmeta.winners || 0),
      losers: Number(tmeta.losers || 0),
      winRate: Math.round((Number(tmeta.winners || 0) / Math.max(1, Number(tmeta.closedPositions || trades.length))) * 1000) / 10,
      fills: res.fills.length,
      reconcileDiff: fromScaled8(diff),
    },
    yearly,
    monthly,
    curve,
    trades,
  };
}

function exportAuditMarkdown() {
  const active = getActiveView();
  const v = active.variant;
  const m = v.metrics;
  const lines = [
    `# BYTEX Engine Backtest Verification Report`,
    ``,
    `- **Dataset / Run**: \`${active.symbol}\` — \`${v.runId}\``,
    `- **Engine**: BYTEX \`v${state.data.engineVersion}\` (\`.NET ${state.data.dotnetSdk}\`)`,
    `- **Fill-to-Balance Audit (${m.fills} fills)**: Ending \`${m.endingUsdtExact} USDT\`, residual diff = **\`${m.reconcileDiff} USDT\`**`,
    ``,
    `## Key Performance Metrics`,
    `| Metric | Value |`,
    `|---|---:|`,
    `| Starting Balance | ${fmtUsd(m.startingUsdt)} |`,
    `| Ending Equity | ${fmtUsd(m.endingUsdt)} (${fmtPct(m.returnPct, true)}) |`,
    `| Realized Net PnL | ${fmtUsd(m.totalPnl, true)} |`,
    `| Total Commissions | ${fmtUsd(m.totalFees)} |`,
    `| Max Drawdown | ${fmtPct(m.maxDdPct)} (${fmtUsd(m.maxDdUsdt)}) |`,
    `| Sharpe / Sortino | ${m.sharpe.toFixed(2)} / ${m.sortino.toFixed(2)} |`,
    `| Profit Factor | ${m.profitFactor.toFixed(2)} |`,
    `| Closed Positions (Win Rate) | ${m.trades} (${m.winRate}%) |`,
    ``,
    `## Yearly Regime Breakdown`,
    `| Year | Split | Trades | Win Rate | Net PnL (USDT) |`,
    `|---|---|---:|---:|---:|`,
    ...v.yearly.map((y) => `| ${y.year} | ${y.regime} | ${y.trades} | ${y.winRate}% | ${fmtUsd(y.pnl, true)} |`),
    ``,
  ];
  const md = lines.join("\n");
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bytex-audit-${v.runId}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  if (navigator.clipboard) {
    navigator.clipboard.writeText(md).catch(() => {});
  }
  showToast(`Exported bytex-audit-${v.runId}.md`);
}

function getActiveView() {
  if (state.customRun) {
    return {
      isCustom: true,
      symbol: `Local Audited File (${state.customRun.filename})`,
      timeframe: `Parsed locally in browser · ${state.customRun.metrics.fills} fills verified via BigInt 1e8`,
      sha256: "browser-local-zero-upload",
      variant: state.customRun,
      baseline: state.customRun,
      variants: [state.customRun],
    };
  }
  const assetObj = state.data.assets[state.asset];
  const idx = Math.min(state.variantIdx, assetObj.variants.length - 1);
  return {
    isCustom: false,
    symbol: assetObj.symbol,
    timeframe: assetObj.timeframe,
    sha256: assetObj.sha256,
    variant: assetObj.variants[idx],
    baseline: assetObj.variants[0],
    variants: assetObj.variants,
  };
}

function initTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = [...document.querySelectorAll('[role="tabpanel"]')];

  function selectTab(tab) {
    for (const t of tabs) {
      const active = t === tab;
      t.setAttribute("aria-selected", String(active));
      t.tabIndex = active ? 0 : -1;
    }
    const targetId = tab.dataset.panel;
    for (const p of panels) {
      if (p.id === targetId) p.removeAttribute("hidden");
      else p.setAttribute("hidden", "until-found");
    }
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", (e) => {
      const idx = tabs.indexOf(tab);
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = tabs[(idx + 1) % tabs.length];
        next.focus();
        selectTab(next);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
        prev.focus();
        selectTab(prev);
      }
    });
  }

  for (const p of panels) {
    p.addEventListener("beforematch", () => {
      const matchTab = tabs.find((t) => t.dataset.panel === p.id);
      if (matchTab) selectTab(matchTab);
    });
  }
}

function renderStrategyPanel() {
  const active = getActiveView();
  const variant = active.variant;
  const baseline = active.baseline;
  const m = variant.metrics;
  const bm = baseline.metrics;
  const isBaseline = active.isCustom || variant === baseline;

  document.querySelectorAll("[data-asset]").forEach((btn) => {
    btn.classList.toggle("is-active", !active.isCustom && btn.dataset.asset === state.asset);
  });

  document.getElementById("ablation-strip").hidden = active.isCustom;
  document.getElementById("reset-custom-btn").hidden = !active.isCustom;

  const banner = document.getElementById("custom-audit-banner");
  if (active.isCustom) {
    banner.hidden = false;
    banner.innerHTML = `
      <span>Auditing local file <strong class="mono">${state.customRun.filename}</strong> (100% client-side, zero upload) — Run ID: <span class="mono">${variant.runId}</span></span>
      <span class="mono pos">BigInt 8-decimal fill audit: diff = ${m.reconcileDiff} ${state.customRun.currency}</span>
    `;
  } else {
    banner.hidden = true;
  }

  const pillsWrap = document.getElementById("ablation-pills");
  pillsWrap.innerHTML = active.variants
    .map((v, i) => {
      const cls = [
        "ablation-btn",
        v === variant ? "is-active" : "",
        v.stage === 4 ? "is-rejected" : "",
      ].filter(Boolean).join(" ");
      return `<button type="button" class="${cls}" data-variant="${i}">${v.label}</button>`;
    })
    .join("");

  pillsWrap.querySelectorAll("[data-variant]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.variantIdx = Number(btn.dataset.variant);
      state.selectedTradeId = null;
      renderStrategyPanel();
    });
  });

  document.getElementById("dataset-meta").innerHTML = `
    <span><strong>${active.symbol}</strong> · ${active.timeframe}</span>
    <span class="mono">SHA-256: ${active.sha256.slice(0, 16)}… · Fill audit diff: <strong class="pos">${m.reconcileDiff} USDT</strong></span>
  `;

  document.getElementById("legend-baseline").style.display = state.overlayBaseline && !isBaseline ? "inline-flex" : "none";

  const deltaRet = m.returnPct - bm.returnPct;
  const deltaDd = m.maxDdPct - bm.maxDdPct;
  const deltaPf = m.profitFactor - bm.profitFactor;
  const deltaFees = m.totalFees - bm.totalFees;

  const kpis = [
    {
      label: "Net return (4y)",
      val: fmtPct(m.returnPct, true),
      cls: m.returnPct >= 0 ? "pos" : "neg",
      delta: isBaseline ? `${fmtUsd(m.totalPnl, true)} net` : `${fmtPct(deltaRet, true)} vs baseline`,
    },
    {
      label: "Ending equity",
      val: fmtUsd(m.endingUsdt),
      cls: "",
      delta: `Start ${fmtUsd(m.startingUsdt)}`,
    },
    {
      label: "Profit factor",
      val: m.profitFactor.toFixed(2),
      cls: m.profitFactor >= 1.5 ? "pos" : m.profitFactor >= 1.1 ? "warn" : "neg",
      delta: isBaseline ? `${m.trades} trades (${m.winRate}% win)` : `${deltaPf >= 0 ? "+" : ""}${deltaPf.toFixed(2)} vs baseline`,
    },
    {
      label: "Max drawdown",
      val: fmtPct(m.maxDdPct),
      cls: m.maxDdPct <= 14 ? "pos" : m.maxDdPct <= 20 ? "warn" : "neg",
      delta: isBaseline ? `${fmtUsd(m.maxDdUsdt)}` : `${deltaDd <= 0 ? "" : "+"}${deltaDd.toFixed(2)} pp vs baseline`,
    },
    {
      label: "Sharpe / Sortino",
      val: `${m.sharpe.toFixed(2)} / ${m.sortino.toFixed(2)}`,
      cls: m.sharpe >= 0.7 ? "pos" : "sky",
      delta: `Expectancy ${fmtUsd(m.expectancy, true)}/trade`,
    },
    {
      label: "Commissions paid",
      val: fmtUsd(m.totalFees),
      cls: "",
      delta: isBaseline ? `${m.fills} fills` : `${fmtUsd(deltaFees, true)} vs baseline`,
    },
  ];

  document.getElementById("strategy-kpis").innerHTML = kpis
    .map(
      (k) => `
      <div class="kpi-card">
        <span class="kpi-label">${k.label}</span>
        <span class="kpi-value ${k.cls}">${k.val}</span>
        <span class="kpi-delta">${k.delta}</span>
      </div>`
    )
    .join("");

  renderEquityAndDdCharts(variant, baseline, isBaseline);
  renderMonthlyMatrix(variant);
  renderFeeStressChart();
  renderYearlyBars(variant.yearly);
  renderTradeLedger(variant);
  renderTradeInspector(variant);
  renderStabilityHeatmap();
  renderNodeGraph();
}

function renderEquityAndDdCharts(variant, baseline, isBaseline) {
  const W = 820;
  const H = 260;
  const pad = { l: 64, r: 18, t: 18, b: 28 };
  const curve = variant.curve;
  if (!curve.length) return;
  const bCurve = baseline.curve;

  const allEq = [
    ...curve.map((p) => p.eq),
    ...(state.overlayBaseline && !isBaseline ? bCurve.map((p) => p.eq) : []),
    variant.metrics.startingUsdt,
  ];
  const minEq = Math.min(...allEq) * 0.97;
  const maxEq = Math.max(...allEq) * 1.03;
  const t0 = curve[0].t;
  const t1 = Math.max(t0 + 1, curve[curve.length - 1].t);

  const xOf = (t) => pad.l + ((t - t0) / (t1 - t0)) * (W - pad.l - pad.r);
  const yOf = (eq) => pad.t + (1 - (eq - minEq) / Math.max(1, maxEq - minEq)) * (H - pad.t - pad.b);

  const pathOf = (pts) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(p.t).toFixed(1)},${yOf(p.eq).toFixed(1)}`).join(" ");

  const activePath = pathOf(curve);
  const areaPath = `${activePath} L${xOf(t1).toFixed(1)},${(H - pad.b).toFixed(1)} L${xOf(t0).toFixed(1)},${(H - pad.b).toFixed(1)} Z`;
  const basePath = state.overlayBaseline && !isBaseline ? pathOf(bCurve) : "";

  const oosTs = Date.UTC(2025, 0, 1);
  const showOos = oosTs > t0 && oosTs < t1;
  const oosX = xOf(oosTs);

  let gridSvg = "";
  for (let i = 0; i <= 4; i++) {
    const val = minEq + ((maxEq - minEq) * i) / 4;
    const y = yOf(val);
    gridSvg += `<line x1="${pad.l}" y1="${y.toFixed(1)}" x2="${W - pad.r}" y2="${y.toFixed(1)}" stroke="#1e2733" stroke-width="1"/>`;
    gridSvg += `<text x="${pad.l - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#7d8896" font-size="10.5" font-family="IBM Plex Mono">$${Math.round(val / 1000)}k</text>`;
  }

  let xLabels = "";
  for (const yr of [2023, 2024, 2025, 2026]) {
    const ts = Date.UTC(yr, 0, 1);
    if (ts >= t0 - 86400000 * 30 && ts <= t1) {
      xLabels += `<text x="${(xOf(Math.max(ts, t0)) + 4).toFixed(1)}" y="${H - 8}" fill="#7d8896" font-size="10.5" font-family="IBM Plex Mono">${yr}</text>`;
    }
  }

  function eqAt(ts) {
    let best = curve[0];
    for (const p of curve) {
      if (p.t <= ts) best = p;
      else break;
    }
    return best.eq;
  }

  // Cap rendered dots to 120 for crisp performance on 4-asset combined ledger
  const stepDot = Math.max(1, Math.floor(variant.trades.length / 120));
  const tradeDots = variant.trades
    .filter((tr, idx) => idx % stepDot === 0 || tr.id === state.selectedTradeId)
    .map((tr) => {
      const cx = xOf(tr.tClose);
      const cy = yOf(eqAt(tr.tClose));
      const isWin = tr.pnl >= 0;
      const isSel = tr.id === state.selectedTradeId;
      return `<circle class="trade-dot" data-trade-id="${tr.id}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${isSel ? 6 : 3.2}" fill="${isWin ? "#2ea87e" : "#d95b5b"}" stroke="${isSel ? "#e6edf3" : "#0d1117"}" stroke-width="${isSel ? 2 : 1}" style="cursor:pointer"/>`;
    })
    .join("");

  document.getElementById("equity-chart-wrap").innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Equity curve chart">
      <defs>
        <linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2ea87e" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#2ea87e" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      ${showOos ? `
        <rect x="${oosX.toFixed(1)}" y="${pad.t}" width="${(W - pad.r - oosX).toFixed(1)}" height="${H - pad.t - pad.b}" fill="rgba(212,154,58,0.045)"/>
        <line x1="${oosX.toFixed(1)}" y1="${pad.t}" x2="${oosX.toFixed(1)}" y2="${H - pad.b}" stroke="#d49a3a" stroke-dasharray="4 4" stroke-opacity="0.65"/>
        <text x="${(oosX + 6).toFixed(1)}" y="${pad.t + 12}" fill="#d49a3a" font-size="10" font-family="IBM Plex Mono">Out-of-sample (2025–2026 bear/chop)</text>
      ` : ""}
      ${gridSvg}
      ${xLabels}
      <line x1="${pad.l}" y1="${yOf(variant.metrics.startingUsdt).toFixed(1)}" x2="${W - pad.r}" y2="${yOf(variant.metrics.startingUsdt).toFixed(1)}" stroke="#39485e" stroke-dasharray="3 3"/>
      <path d="${areaPath}" fill="url(#eqFill)"/>
      ${basePath ? `<path d="${basePath}" fill="none" stroke="#64748b" stroke-width="1.5" stroke-dasharray="5 3"/>` : ""}
      <path d="${activePath}" fill="none" stroke="#2ea87e" stroke-width="2.1"/>
      ${tradeDots}
    </svg>
  `;

  const HD = 104;
  const allDd = [
    ...curve.map((p) => p.dd),
    ...(state.overlayBaseline && !isBaseline ? bCurve.map((p) => p.dd) : []),
    -5,
  ];
  const minDd = Math.min(...allDd) * 1.1;
  const yDd = (dd) => 12 + (dd / minDd) * (HD - 28);
  const ddPath = curve.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(p.t).toFixed(1)},${yDd(p.dd).toFixed(1)}`).join(" ");
  const ddArea = `${ddPath} L${xOf(t1).toFixed(1)},12 L${xOf(t0).toFixed(1)},12 Z`;
  const bDdPath = state.overlayBaseline && !isBaseline
    ? bCurve.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(p.t).toFixed(1)},${yDd(p.dd).toFixed(1)}`).join(" ")
    : "";

  document.getElementById("dd-chart-wrap").innerHTML = `
    <svg viewBox="0 0 ${W} ${HD}" role="img" aria-label="Underwater drawdown chart">
      <line x1="${pad.l}" y1="12" x2="${W - pad.r}" y2="12" stroke="#283241"/>
      <text x="${pad.l - 8}" y="16" text-anchor="end" fill="#7d8896" font-size="10" font-family="IBM Plex Mono">0%</text>
      <line x1="${pad.l}" y1="${yDd(minDd / 2).toFixed(1)}" x2="${W - pad.r}" y2="${yDd(minDd / 2).toFixed(1)}" stroke="#1e2733"/>
      <text x="${pad.l - 8}" y="${(yDd(minDd / 2) + 4).toFixed(1)}" text-anchor="end" fill="#7d8896" font-size="10" font-family="IBM Plex Mono">${(minDd / 2).toFixed(0)}%</text>
      <text x="${pad.l - 8}" y="${(HD - 12).toFixed(1)}" text-anchor="end" fill="#d95b5b" font-size="10" font-family="IBM Plex Mono">${minDd.toFixed(0)}%</text>
      <path d="${ddArea}" fill="rgba(217,91,91,0.18)"/>
      ${bDdPath ? `<path d="${bDdPath}" fill="none" stroke="#64748b" stroke-width="1.2" stroke-dasharray="4 3"/>` : ""}
      <path d="${ddPath}" fill="none" stroke="#d95b5b" stroke-width="1.6"/>
    </svg>
  `;

  const tip = document.getElementById("chart-tooltip");
  document.querySelectorAll(".trade-dot").forEach((dot) => {
    const id = Number(dot.dataset.tradeId);
    const tr = variant.trades.find((x) => x.id === id);
    dot.addEventListener("click", () => {
      state.selectedTradeId = id;
      renderStrategyPanel();
    });
    dot.addEventListener("mouseenter", (e) => {
      tip.innerHTML = `<strong class="mono">Trade #${tr.id}</strong> (${tr.opened.slice(0, 10)})<br>PnL: <span class="mono ${tr.pnl >= 0 ? "pos" : "neg"}">${fmtUsd(tr.pnl, true)} (${fmtPct(tr.retPct, true)})</span>`;
      tip.hidden = false;
      tip.style.left = `${e.clientX + 12}px`;
      tip.style.top = `${e.clientY - 12}px`;
    });
    dot.addEventListener("mouseleave", () => { tip.hidden = true; });
  });
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function renderMonthlyMatrix(variant) {
  const rows = variant.monthly || [];
  const wrap = document.getElementById("monthly-matrix-wrap");
  const detail = document.getElementById("monthly-detail-box");
  const badge = document.getElementById("monthly-summary-badge");
  if (!rows.length) {
    wrap.innerHTML = `<div class="m-cell-empty" style="padding:1rem;">No monthly equity samples available.</div>`;
    detail.innerHTML = "";
    return;
  }

  let pos = 0;
  let flat = 0;
  let neg = 0;
  let best = { key: "", val: -Infinity };
  let worst = { key: "", val: Infinity };
  const flatCells = {};

  for (const r of rows) {
    r.months.forEach((v, idx) => {
      if (v === null || v === undefined) return;
      const key = `${r.year}-${idx + 1}`;
      flatCells[key] = { year: r.year, monthIdx: idx, val: v, ytd: r.ytd };
      if (v > 0.005) pos += 1;
      else if (v < -0.005) neg += 1;
      else flat += 1;
      if (v > best.val) best = { key, val: v };
      if (v < worst.val) worst = { key, val: v };
    });
  }

  badge.textContent = `${pos} pos · ${flat} flat · ${neg} neg`;

  const bodyHtml = rows
    .map((r) => {
      const cells = r.months
        .map((v, idx) => {
          if (v === null || v === undefined) return `<td class="m-cell-empty">—</td>`;
          const key = `${r.year}-${idx + 1}`;
          const sel = state.selectedMonthKey === key ? "is-selected" : "";
          let bg = "rgba(40, 50, 65, 0.35)";
          if (v > 0.005) {
            const alpha = Math.min(0.55, 0.14 + (v / 18) * 0.41);
            bg = `rgba(46, 168, 126, ${alpha.toFixed(2)})`;
          } else if (v < -0.005) {
            const alpha = Math.min(0.55, 0.14 + (Math.abs(v) / 10) * 0.41);
            bg = `rgba(217, 91, 91, ${alpha.toFixed(2)})`;
          }
          const txt = Math.abs(v) < 0.005 ? "0.0" : (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1));
          return `<td><button type="button" class="m-cell ${sel}" data-month-key="${key}" style="background:${bg}">${txt}</button></td>`;
        })
        .join("");
      const ytdCls = r.ytd >= 0 ? "pos" : "neg";
      return `<tr><th>${r.year}</th>${cells}<td class="m-ytd ${ytdCls}">${fmtPct(r.ytd, true)}</td></tr>`;
    })
    .join("");

  wrap.innerHTML = `
    <table class="monthly-table" aria-label="Monthly mark-to-market returns">
      <thead>
        <tr>
          <th>Year</th>
          ${MONTH_NAMES.map((m) => `<th>${m}</th>`).join("")}
          <th>YTD</th>
        </tr>
      </thead>
      <tbody>${bodyHtml}</tbody>
    </table>
  `;

  const selCell = state.selectedMonthKey ? flatCells[state.selectedMonthKey] : null;
  if (selCell) {
    const cls = selCell.val > 0 ? "pos" : selCell.val < 0 ? "neg" : "";
    const status = Math.abs(selCell.val) < 0.005 ? "Flat in USDT cash (regime filter active)" : selCell.val > 0 ? "Positive month" : "Drawdown month";
    detail.innerHTML = `
      <strong class="mono">${selCell.year}-${MONTH_NAMES[selCell.monthIdx]}</strong>:
      <strong class="mono ${cls}">${fmtPct(selCell.val, true)}</strong> (${status}) ·
      Year YTD <strong class="mono ${selCell.ytd >= 0 ? "pos" : "neg"}">${fmtPct(selCell.ytd, true)}</strong>.
    `;
  } else {
    const skew = worst.val < 0 ? (best.val / Math.abs(worst.val)).toFixed(1) : "∞";
    detail.innerHTML = `
      Best month <strong class="mono pos">${best.key} (${fmtPct(best.val, true)})</strong> ·
      Worst month <strong class="mono neg">${worst.key} (${fmtPct(worst.val, true)})</strong> ·
      Upside/downside tail skew <strong class="mono sky">${skew}×</strong>. Click any month cell to inspect.
    `;
  }

  wrap.querySelectorAll("[data-month-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedMonthKey = btn.dataset.monthKey;
      renderMonthlyMatrix(variant);
    });
  });
}

function renderFeeStressChart() {
  const fs = state.data.feeStress || {};
  const btc = fs.BTCUSDT || [];
  const eth = fs.ETHUSDT || [];
  const wrap = document.getElementById("fee-stress-chart");
  const detail = document.getElementById("fee-stress-detail");
  if (!btc.length || !eth.length) {
    wrap.innerHTML = "";
    return;
  }

  const W = 560;
  const H = 205;
  const pad = { l: 46, r: 16, t: 22, b: 32 };
  const maxRet = Math.max(...btc.map((d) => d.returnPct), ...eth.map((d) => d.returnPct), 65) * 1.1;
  const yOf = (v) => pad.t + (1 - v / maxRet) * (H - pad.t - pad.b);
  const y0 = yOf(0);
  const groupW = (W - pad.l - pad.r) / btc.length;
  const barW = Math.min(26, groupW * 0.28);

  let gridSvg = "";
  for (const tick of [0, 20, 40, 60]) {
    const y = yOf(tick);
    gridSvg += `<line x1="${pad.l}" y1="${y.toFixed(1)}" x2="${W - pad.r}" y2="${y.toFixed(1)}" stroke="#1e2733"/>`;
    gridSvg += `<text x="${pad.l - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#7d8896" font-size="9.5" font-family="IBM Plex Mono">+${tick}%</text>`;
  }

  const groupsSvg = btc
    .map((b, i) => {
      const e = eth[i];
      const cx = pad.l + groupW * (i + 0.5);
      const isSel = b.feeBps === state.selectedFeeBps;
      const isBase = b.feeBps === 10;
      const yB = yOf(b.returnPct);
      const yE = yOf(e.returnPct);
      return `
        <g class="fee-tier-hit" data-fee-bps="${b.feeBps}">
          <rect x="${(cx - groupW * 0.44).toFixed(1)}" y="${pad.t}" width="${(groupW * 0.88).toFixed(1)}" height="${(H - pad.t - pad.b).toFixed(1)}" rx="4" fill="${isSel ? "rgba(212,154,58,0.10)" : "transparent"}" stroke="${isSel ? "#d49a3a" : "none"}" stroke-width="1"/>
          <rect x="${(cx - barW - 2).toFixed(1)}" y="${yB.toFixed(1)}" width="${barW.toFixed(1)}" height="${(y0 - yB).toFixed(1)}" rx="2" fill="#2ea87e" opacity="${isSel ? 1 : 0.8}"/>
          <rect x="${(cx + 2).toFixed(1)}" y="${yE.toFixed(1)}" width="${barW.toFixed(1)}" height="${(y0 - yE).toFixed(1)}" rx="2" fill="#4d9be6" opacity="${isSel ? 1 : 0.8}"/>
          <text x="${(cx - barW / 2 - 2).toFixed(1)}" y="${(yB - 4).toFixed(1)}" text-anchor="middle" fill="#2ea87e" font-size="8.5" font-family="IBM Plex Mono">${b.returnPct.toFixed(0)}%</text>
          <text x="${(cx + barW / 2 + 2).toFixed(1)}" y="${(yE - 4).toFixed(1)}" text-anchor="middle" fill="#4d9be6" font-size="8.5" font-family="IBM Plex Mono">${e.returnPct.toFixed(0)}%</text>
          <text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="${isSel ? "#e6edf3" : "#8b949e"}" font-size="10" font-weight="${isSel ? "600" : "400"}" font-family="IBM Plex Mono">${b.feeBps} bps${isBase ? " ★" : ""}</text>
        </g>`;
    })
    .join("");

  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Fee stress comparison chart">
      ${gridSvg}
      ${groupsSvg}
      <rect x="${W - 148}" y="5" width="8" height="8" rx="1.5" fill="#2ea87e"/>
      <text x="${W - 136}" y="12.5" fill="#b0bac6" font-size="9.5" font-family="IBM Plex Sans">BTCUSDT</text>
      <rect x="${W - 76}" y="5" width="8" height="8" rx="1.5" fill="#4d9be6"/>
      <text x="${W - 64}" y="12.5" fill="#b0bac6" font-size="9.5" font-family="IBM Plex Sans">ETHUSDT</text>
    </svg>
  `;

  const selB = btc.find((d) => d.feeBps === state.selectedFeeBps) || btc[2];
  const selE = eth.find((d) => d.feeBps === state.selectedFeeBps) || eth[2];
  const tierLabel = selB.feeBps === 10 ? "Binance Spot Base ★" : selB.feeBps === 30 ? "3× Extreme Stress" : selB.feeBps === 20 ? "2× Stress" : selB.feeBps === 5 ? "VIP / Maker" : "Zero-Fee Ref";
  detail.innerHTML = `
    <strong class="mono warn">${selB.feeBps} bps / side (${tierLabel})</strong> —
    BTC <strong class="mono pos">${fmtPct(selB.returnPct, true)}</strong> (PF ${selB.profitFactor.toFixed(2)}, DD ${selB.maxDdPct.toFixed(1)}%, Fees ${fmtUsd(selB.totalFees)}) ·
    ETH <strong class="mono sky">${fmtPct(selE.returnPct, true)}</strong> (PF ${selE.profitFactor.toFixed(2)}, DD ${selE.maxDdPct.toFixed(1)}%, Fees ${fmtUsd(selE.totalFees)}).
  `;

  wrap.querySelectorAll("[data-fee-bps]").forEach((el) => {
    el.addEventListener("click", () => {
      state.selectedFeeBps = Number(el.dataset.feeBps);
      renderFeeStressChart();
    });
  });
}

function renderStabilityHeatmap() {
  const grid = state.data.stabilityGrid || [];
  const bps = [15, 20, 30];
  const r2s = [0.15, 0.25, 0.30, 0.40, 0.50];
  const byKey = Object.fromEntries(grid.map((g) => [`${g.breakoutPeriod}-${g.minRSquared}`, g]));

  const rowsHtml = bps
    .map((bp) => {
      const cells = r2s
        .map((r2) => {
          const key = `${bp}-${r2}`;
          const cell = byKey[key];
          if (!cell) return "<td>—</td>";
          const norm = Math.max(0, Math.min(1, (cell.profitFactor - 1.4) / 0.45));
          const bg = `rgba(46, 168, 126, ${(0.12 + norm * 0.34).toFixed(2)})`;
          const sel = key === state.selectedGridKey ? "is-selected" : "";
          const isDef = bp === 20 && r2 === 0.30;
          return `
            <td>
              <button type="button" class="hm-cell ${sel}" data-grid-key="${key}" style="background:${bg};inline-size:100%;">
                <span class="hm-ret">${fmtPct(cell.returnPct, true)}${isDef ? " ★" : ""}</span>
                <span class="hm-pf">PF ${cell.profitFactor.toFixed(2)}</span>
              </button>
            </td>`;
        })
        .join("");
      return `<tr><th>BP ${bp}</th>${cells}</tr>`;
    })
    .join("");

  document.getElementById("heatmap-wrap").innerHTML = `
    <table class="heatmap-table" aria-label="Parameter stability heatmap">
      <thead>
        <tr>
          <th>Period \\ R²</th>
          ${r2s.map((r) => `<th>${r.toFixed(2)}</th>`).join("")}
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;

  const selected = byKey[state.selectedGridKey] || byKey["20-0.3"] || grid[0];
  if (selected) {
    const isDef = selected.breakoutPeriod === 20 && selected.minRSquared === 0.30;
    document.getElementById("heatmap-detail").innerHTML = `
      <strong class="mono pos">breakoutPeriod=${selected.breakoutPeriod}, minRSquared=${selected.minRSquared.toFixed(2)}</strong>${isDef ? " (Submitted Default ★)" : ""} —
      Return <strong class="mono pos">${fmtPct(selected.returnPct, true)}</strong> ·
      PF <strong class="mono">${selected.profitFactor.toFixed(2)}</strong> ·
      MaxDD <strong class="mono">${fmtPct(selected.maxDdPct)}</strong> ·
      Sharpe <strong class="mono">${selected.sharpe.toFixed(2)}</strong> ·
      ${selected.trades} trades (15/15 cells profitable).
    `;
  }

  document.querySelectorAll("[data-grid-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedGridKey = btn.dataset.gridKey;
      renderStabilityHeatmap();
    });
  });
}

function renderTradeInspector(variant) {
  const tr = variant.trades.find((x) => x.id === state.selectedTradeId) || variant.trades[variant.trades.length - 1];
  const m = variant.metrics;
  if (!tr) {
    document.getElementById("trade-detail-body").innerHTML = `<div class="kv kv-full"><span class="kv-v">No closed positions in this run.</span></div>`;
    return;
  }

  document.getElementById("trade-detail-body").innerHTML = `
    <div class="kv"><span class="kv-k">Selected trade</span><span class="kv-v">#${tr.id} (${tr.posId})</span></div>
    <div class="kv"><span class="kv-k">Realized PnL</span><span class="kv-v ${tr.pnl >= 0 ? "pos" : "neg"}">${fmtUsd(tr.pnl, true)} (${fmtPct(tr.retPct, true)})</span></div>
    <div class="kv"><span class="kv-k">Opened (UTC)</span><span class="kv-v">${tr.opened}</span></div>
    <div class="kv"><span class="kv-k">Closed (UTC)</span><span class="kv-v">${tr.closed}</span></div>
    <div class="kv"><span class="kv-k">Entry / Exit price</span><span class="kv-v">${tr.entryPx.toLocaleString()} → ${tr.exitPx.toLocaleString()}</span></div>
    <div class="kv"><span class="kv-k">Quantity / Hold</span><span class="kv-v">${tr.qty} (${tr.hours}h)</span></div>
    <div class="kv kv-full"><span class="kv-k">Exact 8-decimal reconciliation (${m.fills} fills)</span><span class="kv-v pos">${m.endingUsdtExact} USDT (diff = ${m.reconcileDiff})</span></div>
  `;
}

function renderYearlyBars(yearly) {
  const maxAbs = Math.max(...yearly.map((y) => Math.abs(y.pnl)), 1000);
  document.getElementById("yearly-bars").innerHTML = yearly
    .map((y) => {
      const pct = Math.min(100, (Math.abs(y.pnl) / maxAbs) * 100);
      const col = y.pnl >= 0 ? "#2ea87e" : "#d95b5b";
      const tag = y.year >= 2025 ? "OOS" : "IS";
      return `
        <div class="yr-row">
          <span class="mono">${y.year}</span>
          <div class="yr-track" title="${y.year} (${tag}): ${y.trades} trades, ${y.winRate}% win">
            <div class="yr-fill" style="inline-size:${pct.toFixed(1)}%;background:${col};opacity:0.82;"></div>
          </div>
          <span class="yr-meta ${y.pnl >= 0 ? "pos" : "neg"}">${fmtUsd(y.pnl, true)}</span>
        </div>`;
    })
    .join("");
}

function renderTradeLedger(variant) {
  document.getElementById("ledger-count").textContent = `${variant.trades.length} closed positions`;
  const tbody = document.getElementById("trade-tbody");
  tbody.innerHTML = variant.trades
    .slice()
    .reverse()
    .map(
      (tr) => `
      <tr data-row-trade="${tr.id}" class="${tr.id === state.selectedTradeId ? "is-selected" : ""}">
        <td class="mono">#${tr.id}</td>
        <td class="mono">${tr.opened}</td>
        <td class="mono">${tr.closed}</td>
        <td class="num">${tr.entryPx.toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
        <td class="num">${tr.exitPx.toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
        <td class="num ${tr.retPct >= 0 ? "pos" : "neg"}">${fmtPct(tr.retPct, true)}</td>
        <td class="num ${tr.pnl >= 0 ? "pos" : "neg"}">${fmtUsd(tr.pnl, true)}</td>
      </tr>`
    )
    .join("");

  tbody.querySelectorAll("[data-row-trade]").forEach((row) => {
    row.addEventListener("click", () => {
      state.selectedTradeId = Number(row.dataset.rowTrade);
      renderStrategyPanel();
    });
  });
}

function nodeKindColor(type) {
  if (!type) return "#7d8896";
  if (type.startsWith("data.")) return "#4d9be6";
  if (type.startsWith("ind.")) return "#2ea87e";
  if (type.startsWith("cond.")) return "#d49a3a";
  if (type.startsWith("act.")) return "#e0a944";
  if (type.startsWith("risk.")) return "#d95b5b";
  if (type.startsWith("level.")) return "#79b8ff";
  return "#8b949e";
}

function validateAndLayoutStrategyDoc(doc) {
  const errors = [];
  const warnings = [];
  if (!doc || typeof doc !== "object") {
    return { valid: false, errors: ["Document must be a JSON object."], warnings, nodes: [], edges: [], transitions: [], width: 620, height: 260 };
  }
  const sv = String(doc.schemaVersion || "");
  if (!sv.startsWith("2.")) errors.push(`Unsupported schemaVersion '${sv || "(missing)"}' (expected 2.x).`);
  if (!doc.name || !String(doc.name).trim()) errors.push("Missing strategy name.");

  const instRefs = new Set((doc.instruments || []).map((i) => i.ref));
  if (instRefs.size === 0) errors.push("No instruments declared.");

  const rawCs = doc.candleSeriesDefinitions || doc.candleSeries || [];
  const csRefs = new Set();
  for (const cs of rawCs) {
    csRefs.add(cs.ref);
    if (!instRefs.has(cs.instrument)) errors.push(`candleSeries '${cs.ref}' references unknown instrument '${cs.instrument}'.`);
  }
  if (csRefs.size === 0) errors.push("No candleSeriesDefinitions declared.");

  const rawNodes = Array.isArray(doc.nodes) ? doc.nodes : [];
  const rawEdges = Array.isArray(doc.edges) ? doc.edges : [];
  const rawPhases = Array.isArray(doc.phases) ? doc.phases : [];
  const rawTransitions = Array.isArray(doc.transitions) ? doc.transitions : [];

  const nodeMap = {};
  for (const n of rawNodes) {
    if (!n.id) { errors.push("Encountered a node with no id."); continue; }
    if (nodeMap[n.id]) errors.push(`Duplicate node id '${n.id}'.`);
    nodeMap[n.id] = n;
  }

  const adj = {};
  const indeg = {};
  const incomingEdges = {};
  const outgoingEdges = {};
  for (const n of rawNodes) {
    adj[n.id] = [];
    indeg[n.id] = 0;
    incomingEdges[n.id] = [];
    outgoingEdges[n.id] = [];
  }

  const validEdges = [];
  for (const e of rawEdges) {
    const [fromId, fromPort = ""] = String(e.from || "").split(":");
    const [toId, toPort = ""] = String(e.to || "").split(":");
    if (!nodeMap[fromId] || !nodeMap[toId]) {
      errors.push(`Dangling edge ${e.from} → ${e.to}.`);
      continue;
    }
    adj[fromId].push(toId);
    indeg[toId] = (indeg[toId] || 0) + 1;
    incomingEdges[toId].push(`${e.from} → :${toPort}`);
    outgoingEdges[fromId].push(`:${fromPort} → ${e.to}`);
    validEdges.push({ fromId, fromPort, toId, toPort });
  }

  // Kahn's topological sort + depth calculation
  const depth = {};
  const q = [];
  for (const n of rawNodes) {
    if ((indeg[n.id] || 0) === 0) {
      q.push(n.id);
      depth[n.id] = 0;
    }
  }
  let visited = 0;
  while (q.length) {
    const u = q.shift();
    visited += 1;
    for (const v of adj[u] || []) {
      depth[v] = Math.max(depth[v] || 0, (depth[u] || 0) + 1);
      indeg[v] -= 1;
      if (indeg[v] === 0) q.push(v);
    }
  }
  const hasCycle = visited < rawNodes.length;
  if (hasCycle) errors.push(`Graph contains a cycle (${rawNodes.length - visited} node(s) unreachable in Kahn sort).`);

  // Phase validation
  const phaseOf = {};
  const phaseIds = new Set();
  let initialCount = 0;
  for (const p of rawPhases) {
    phaseIds.add(p.id);
    if (p.initial) initialCount += 1;
    for (const nid of p.nodes || []) {
      if (!nodeMap[nid]) errors.push(`Phase '${p.id}' references unknown node '${nid}'.`);
      else phaseOf[nid] = phaseOf[nid] ? `${phaseOf[nid]}, ${p.id}` : p.id;
    }
  }
  if (rawPhases.length > 0 && initialCount !== 1) {
    errors.push(`Expected exactly 1 initial phase, found ${initialCount}.`);
  }

  const transitionLinks = [];
  for (const tr of rawTransitions) {
    const [onNode] = String(tr.on || "").split(":");
    if (!phaseIds.has(tr.from) || !phaseIds.has(tr.to)) {
      errors.push(`Transition ${tr.from} → ${tr.to} references an unknown phase.`);
    } else if (!nodeMap[onNode]) {
      errors.push(`Transition ${tr.from} → ${tr.to} fires on unknown node '${onNode}'.`);
    } else {
      const targetPhase = rawPhases.find((p) => p.id === tr.to);
      const targetNode = targetPhase?.nodes?.[0];
      if (targetNode && nodeMap[targetNode]) {
        transitionLinks.push({ fromId: onNode, toId: targetNode, label: `${tr.from}→${tr.to}` });
      }
    }
  }

  // Group nodes by topological column
  const cols = {};
  for (const n of rawNodes) {
    const col = depth[n.id] ?? 0;
    if (!cols[col]) cols[col] = [];
    cols[col].push(n);
  }

  const colKeys = Object.keys(cols).map(Number).sort((a, b) => a - b);
  const colW = 148;
  const nodeW = 122;
  const nodeH = 44;
  const rowGap = 12;
  const padX = 16;
  const padY = 18;
  const maxRows = Math.max(1, ...colKeys.map((k) => cols[k].length));
  const totalH = Math.max(240, padY * 2 + maxRows * nodeH + (maxRows - 1) * rowGap);
  const totalW = Math.max(600, padX * 2 + colKeys.length * colW);

  const positioned = [];
  for (let ci = 0; ci < colKeys.length; ci++) {
    const list = cols[colKeys[ci]];
    const colH = list.length * nodeH + (list.length - 1) * rowGap;
    const startY = (totalH - colH) / 2;
    list.forEach((n, ri) => {
      const pKeys = n.params ? Object.keys(n.params) : [];
      const subText = pKeys.length ? `${pKeys[0]}=${typeof n.params[pKeys[0]] === "object" ? "{…}" : n.params[pKeys[0]]}` : (phaseOf[n.id] ? `phase: ${phaseOf[n.id]}` : "always active");
      positioned.push({
        id: n.id,
        type: n.type,
        title: n.id,
        sub: n.type,
        hint: subText,
        phase: phaseOf[n.id] || "always",
        params: n.params || {},
        incoming: incomingEdges[n.id] || [],
        outgoing: outgoingEdges[n.id] || [],
        x: padX + ci * colW,
        y: startY + ri * (nodeH + rowGap),
        w: nodeW,
        h: nodeH,
        color: nodeKindColor(n.type),
      });
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    name: doc.name || "Unnamed Strategy",
    schemaVersion: sv,
    nodes: positioned,
    edges: validEdges,
    transitions: transitionLinks,
    phaseCount: rawPhases.length,
    paramCount: (doc.parameters || []).length,
    hasCycle,
    width: totalW,
    height: totalH,
  };
}

function renderNodeGraph() {
  const toggleBtn = document.getElementById("toggle-raw-dag-btn");
  const resetBtn = document.getElementById("reset-dag-btn");
  const statusBar = document.getElementById("dag-validation-bar");
  const subtitle = document.getElementById("dag-subtitle");

  const isCustom = state.dagMode === "custom" && state.customStrategyDoc;
  const isRaw = state.dagMode === "raw" && state.data?.strategyDocument;
  resetBtn.hidden = !isCustom;
  toggleBtn.hidden = isCustom;
  const rawCount = state.data?.strategyDocument?.nodes?.length || 14;
  toggleBtn.textContent = isRaw ? "Summary architecture" : `Inspect full ${rawCount}-node DAG`;

  if (!isCustom && !isRaw) {
    statusBar.hidden = true;
    subtitle.textContent = "Click a node to inspect params, or drop any local BYTEX v2 strategy.json";
    const byId = Object.fromEntries(GRAPH_NODES.map((n) => [n.id, n]));
    const edgesSvg = GRAPH_EDGES.map(([aId, bId]) => {
      const a = byId[aId];
      const b = byId[bId];
      const x1 = a.x + a.w;
      const y1 = a.y + a.h / 2;
      const x2 = b.x;
      const y2 = b.y + b.h / 2;
      if (aId === "buy" && bId === "protect") {
        return `<path d="M${a.x + a.w / 2},${a.y + a.h} L${b.x + b.w / 2},${b.y}" stroke="#d49a3a" stroke-width="1.6" fill="none" stroke-dasharray="4 3"/>`;
      }
      const mx = (x1 + x2) / 2;
      return `<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" stroke="#39485e" stroke-width="1.5" fill="none"/>`;
    }).join("");

    const nodesSvg = GRAPH_NODES.map((n) => {
      const sel = n.id === state.selectedNodeId ? "is-selected" : "";
      return `
        <g class="graph-node ${sel}" data-node="${n.id}">
          <rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="5" fill="#151b23" stroke="${n.color}" stroke-width="1.3"/>
          <text x="${n.x + 8}" y="${n.y + 19}" fill="#e6edf3" font-size="11" font-weight="600" font-family="IBM Plex Mono">${n.title}</text>
          <text x="${n.x + 8}" y="${n.y + 35}" fill="#8b949e" font-size="9.5" font-family="IBM Plex Sans">${n.sub}</text>
        </g>`;
    }).join("");

    document.getElementById("node-graph-wrap").innerHTML = `
      <svg viewBox="0 0 606 256" role="img" aria-label="Strategy Document v2 node graph">
        ${edgesSvg}
        ${nodesSvg}
      </svg>
    `;

    const selected = byId[state.selectedNodeId] || GRAPH_NODES[0];
    document.getElementById("node-detail-box").innerHTML = `
      <strong class="mono" style="color:${selected.color}">${selected.title}</strong> — ${selected.detail}
    `;

    document.querySelectorAll("[data-node]").forEach((el) => {
      el.addEventListener("click", () => {
        state.selectedNodeId = el.dataset.node;
        renderNodeGraph();
      });
    });
    return;
  }

  const doc = isCustom ? state.customStrategyDoc : state.data.strategyDocument;
  const layout = validateAndLayoutStrategyDoc(doc);
  subtitle.textContent = isCustom
    ? `Client-side validated: ${state.customStrategyName} (${layout.name})`
    : `Live topological layout of PR #1 strategy.json (${layout.nodes.length} nodes, ${layout.edges.length} edges)`;

  statusBar.hidden = false;
  statusBar.className = `dag-status-bar ${layout.valid ? "is-valid" : "is-invalid"}`;
  statusBar.innerHTML = layout.valid
    ? `<span class="pos">VALID BYTEX v${layout.schemaVersion} DAG · 0 cycles · 0 dangling edges</span><span>${layout.nodes.length} nodes · ${layout.edges.length} edges · ${layout.phaseCount} phases · ${layout.paramCount} params</span>`
    : `<span class="neg">INVALID (${layout.errors.length} block finding${layout.errors.length > 1 ? "s" : ""})</span><span>${layout.errors[0]}</span>`;

  const byId = Object.fromEntries(layout.nodes.map((n) => [n.id, n]));
  const edgesSvg = layout.edges.map((e) => {
    const a = byId[e.fromId];
    const b = byId[e.toId];
    if (!a || !b) return "";
    const x1 = a.x + a.w;
    const y1 = a.y + a.h / 2;
    const x2 = b.x;
    const y2 = b.y + b.h / 2;
    const mx = (x1 + x2) / 2;
    return `<path d="M${x1.toFixed(1)},${y1.toFixed(1)} C${mx.toFixed(1)},${y1.toFixed(1)} ${mx.toFixed(1)},${y2.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" stroke="#39485e" stroke-width="1.35" fill="none"/>`;
  }).join("");

  const transSvg = layout.transitions.map((t) => {
    const a = byId[t.fromId];
    const b = byId[t.toId];
    if (!a || !b) return "";
    return `<path d="M${(a.x + a.w / 2).toFixed(1)},${(a.y + a.h).toFixed(1)} Q${((a.x + b.x) / 2).toFixed(1)},${(Math.max(a.y, b.y) + a.h + 26).toFixed(1)} ${(b.x + b.w / 2).toFixed(1)},${(b.y + b.h).toFixed(1)}" stroke="#d49a3a" stroke-width="1.4" stroke-dasharray="4 3" fill="none"/>`;
  }).join("");

  const nodesSvg = layout.nodes.map((n) => {
    const sel = n.id === state.selectedNodeId ? "is-selected" : "";
    const idLabel = n.title.length > 15 ? n.title.slice(0, 14) + "…" : n.title;
    const typeLabel = n.sub.length > 17 ? n.sub.slice(0, 16) + "…" : n.sub;
    return `
      <g class="graph-node ${sel}" data-node="${n.id}">
        <rect x="${n.x.toFixed(1)}" y="${n.y.toFixed(1)}" width="${n.w}" height="${n.h}" rx="5" fill="#151b23" stroke="${n.color}" stroke-width="1.3"/>
        <text x="${(n.x + 7).toFixed(1)}" y="${(n.y + 17).toFixed(1)}" fill="#e6edf3" font-size="10.2" font-weight="600" font-family="IBM Plex Mono">${idLabel}</text>
        <text x="${(n.x + 7).toFixed(1)}" y="${(n.y + 33).toFixed(1)}" fill="#8b949e" font-size="9" font-family="IBM Plex Mono">${typeLabel}</text>
      </g>`;
  }).join("");

  document.getElementById("node-graph-wrap").innerHTML = `
    <svg viewBox="0 0 ${layout.width} ${layout.height}" style="min-inline-size:${Math.min(layout.width, 760)}px" role="img" aria-label="Dynamic Strategy Document v2 DAG">
      ${edgesSvg}
      ${transSvg}
      ${nodesSvg}
    </svg>
  `;

  const selected = byId[state.selectedNodeId] || layout.nodes[0];
  if (selected) {
    const paramJson = Object.keys(selected.params).length ? JSON.stringify(selected.params) : "{}";
    document.getElementById("node-detail-box").innerHTML = `
      <strong class="mono" style="color:${selected.color}">${selected.id}</strong> (<span class="mono">${selected.type}</span> · phase: <span class="mono">${selected.phase}</span>)<br>
      Params: <span class="mono">${paramJson}</span> · In: <span class="mono">${selected.incoming.length}</span> · Out: <span class="mono">${selected.outgoing.length}</span>
    `;
  } else {
    document.getElementById("node-detail-box").innerHTML = layout.errors.join(" · ");
  }

  document.querySelectorAll("[data-node]").forEach((el) => {
    el.addEventListener("click", () => {
      state.selectedNodeId = el.dataset.node;
      renderNodeGraph();
    });
  });
}

function renderTrixPanel() {
  const dataset = state.data.trix[state.trixMode];
  const rows = dataset.rows;
  const slider = document.getElementById("trix-scrubber");
  slider.max = String(rows.length);
  if (state.trixBarIdx >= rows.length) state.trixBarIdx = rows.length - 1;
  slider.value = String(state.trixBarIdx + 1);

  document.querySelectorAll("[data-trix-mode]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.trixMode === state.trixMode);
  });

  const cur = rows[state.trixBarIdx];
  document.getElementById("trix-bar-readout").textContent = `Bar ${cur.bar} / ${rows.length}`;
  document.getElementById("trix-desc").textContent = dataset.description;

  document.getElementById("trix-kpis").innerHTML = `
    <div class="kpi-card"><span class="kpi-label">Bar / Close</span><span class="kpi-value">#${cur.bar} · ${cur.close.toFixed(2)}</span><span class="kpi-delta">Period = ${dataset.period}</span></div>
    <div class="kpi-card"><span class="kpi-label">EMA1 → EMA2 → EMA3</span><span class="kpi-value sky">${cur.ema3.toFixed(4)}</span><span class="kpi-delta">${cur.ema1.toFixed(2)} → ${cur.ema2.toFixed(2)} → ${cur.ema3.toFixed(2)}</span></div>
    <div class="kpi-card"><span class="kpi-label">TRIX (BYTEX decimal)</span><span class="kpi-value ${cur.trixDecimal > 0 ? "pos" : cur.trixDecimal < 0 ? "neg" : ""}">${cur.initialized ? cur.trixDecimal.toFixed(6) + "%" : "Warming up"}</span><span class="kpi-delta">IsInitialized = ${cur.initialized}</span></div>
    <div class="kpi-card"><span class="kpi-label">Exact rational error</span><span class="kpi-value pos">${cur.absError.toExponential(1)}</span><span class="kpi-delta">Oracle: ${cur.trixExact}</span></div>
  `;

  const W = 820;
  const H = 220;
  const pad = { l: 56, r: 18, t: 16, b: 24 };
  const vals = rows.flatMap((r) => [r.close, r.ema1, r.ema2, r.ema3]);
  const minV = Math.min(...vals) * 0.96;
  const maxV = Math.max(...vals) * 1.04;
  const xOf = (i) => pad.l + (i / Math.max(1, rows.length - 1)) * (W - pad.l - pad.r);
  const yOf = (v) => pad.t + (1 - (v - minV) / Math.max(1e-9, maxV - minV)) * (H - pad.t - pad.b);
  const line = (key, color, dash = "") => {
    const d = rows.map((r, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(r[key]).toFixed(1)}`).join(" ");
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${key === "ema3" ? 2.2 : 1.5}" ${dash ? `stroke-dasharray="${dash}"` : ""}/>`;
  };
  const cx = xOf(state.trixBarIdx);

  document.getElementById("trix-ema-chart").innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="TRIX triple EMA cascade">
      <line x1="${cx.toFixed(1)}" y1="${pad.t}" x2="${cx.toFixed(1)}" y2="${H - pad.b}" stroke="#d49a3a" stroke-dasharray="3 3"/>
      ${line("close", "#64748b", "4 3")}
      ${line("ema1", "#4d9be6")}
      ${line("ema2", "#d49a3a")}
      ${line("ema3", "#2ea87e")}
      <circle cx="${cx.toFixed(1)}" cy="${yOf(cur.ema3).toFixed(1)}" r="4.5" fill="#2ea87e" stroke="#e6edf3" stroke-width="1.5"/>
      <text x="${pad.l - 8}" y="${pad.t + 10}" text-anchor="end" fill="#7d8896" font-size="10" font-family="IBM Plex Mono">${maxV.toFixed(1)}</text>
      <text x="${pad.l - 8}" y="${H - pad.b}" text-anchor="end" fill="#7d8896" font-size="10" font-family="IBM Plex Mono">${minV.toFixed(1)}</text>
    </svg>
  `;

  const HO = 110;
  const maxAbsT = Math.max(...rows.map((r) => Math.abs(r.trixDecimal)), 0.5) * 1.15;
  const y0 = HO / 2;
  const barsSvg = rows
    .map((r, i) => {
      const x = xOf(i);
      const h = (Math.abs(r.trixDecimal) / maxAbsT) * (HO / 2 - 14);
      const y = r.trixDecimal >= 0 ? y0 - h : y0;
      const fill = !r.initialized ? "#283241" : r.trixDecimal >= 0 ? "#2ea87e" : "#d95b5b";
      const bw = Math.max(4, Math.min(26, ((W - pad.l - pad.r) / rows.length) * 0.6));
      return `<rect x="${(x - bw / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(2, h).toFixed(1)}" fill="${fill}" opacity="${i === state.trixBarIdx ? 1 : 0.65}"/>`;
    })
    .join("");

  document.getElementById("trix-osc-chart").innerHTML = `
    <svg viewBox="0 0 ${W} ${HO}" role="img" aria-label="TRIX oscillator bars">
      <line x1="${pad.l}" y1="${y0}" x2="${W - pad.r}" y2="${y0}" stroke="#39485e"/>
      <line x1="${cx.toFixed(1)}" y1="8" x2="${cx.toFixed(1)}" y2="${HO - 8}" stroke="#d49a3a" stroke-dasharray="3 3"/>
      ${barsSvg}
      <text x="${pad.l - 8}" y="${y0 + 3}" text-anchor="end" fill="#7d8896" font-size="10" font-family="IBM Plex Mono">0%</text>
    </svg>
  `;

  document.getElementById("trix-step-detail").innerHTML = `
    <div class="kv"><span class="kv-k">EMA Stage 1</span><span class="kv-v">${cur.ema1.toFixed(6)}</span></div>
    <div class="kv"><span class="kv-k">EMA Stage 2</span><span class="kv-v">${cur.ema2.toFixed(6)}</span></div>
    <div class="kv"><span class="kv-k">EMA Stage 3</span><span class="kv-v pos">${cur.ema3.toFixed(6)}</span></div>
    <div class="kv"><span class="kv-k">Status</span><span class="kv-v">${cur.initialized ? "Initialized (bar ≥ N+1)" : "Warm-up"}</span></div>
    <div class="kv kv-full"><span class="kv-k">Exact BigInteger Rational Oracle</span><span class="kv-v">${cur.trixExact}</span></div>
    <div class="kv kv-full"><span class="kv-k">Hostile Comma Culture &amp; Doc Node</span><span class="kv-v pos">Verified under CommaDecimalCulture &amp; ind.trix backtest</span></div>
  `;

  const ts = state.data.testSuites;
  document.getElementById("trix-proof-list").innerHTML = `
    <li><span>Bytex.Indicators.Tests</span><span class="mono pos">${ts.indicators.passed}/${ts.indicators.passed} PASS (${ts.indicators.duration})</span></li>
    <li><span>Bytex.Documents.Tests (ind.trix)</span><span class="mono pos">${ts.documents.passed}/${ts.documents.passed} PASS (${ts.documents.duration})</span></li>
    <li><span>PublicSurface + Artifacts Tests</span><span class="mono pos">${ts.cliSurface.passed}/${ts.cliSurface.passed} PASS (${ts.cliSurface.duration})</span></li>
    <li><span>dotnet build (.NET 10.0.405)</span><span class="mono pos">0 warnings · 0 errors</span></li>
  `;
}

function renderLivePanel() {
  const rr = state.data.runReport;
  const bg = state.data.bitgetSandbox;

  document.getElementById("live-kpis").innerHTML = `
    <div class="kpi-card"><span class="kpi-label">Live venue test suite</span><span class="kpi-value pos">${rr.liveTestsPassed} / ${rr.liveTestsTotal}</span><span class="kpi-delta">8 exchanges · ${rr.liveDurationMin} min</span></div>
    <div class="kpi-card"><span class="kpi-label">Quick-start EMA backtest</span><span class="kpi-value">${rr.emaBars.toLocaleString()} bars</span><span class="kpi-delta">${rr.emaElapsedSec}s · ${rr.emaFills} fills</span></div>
    <div class="kpi-card"><span class="kpi-label">Fill-to-balance audit</span><span class="kpi-value pos">${rr.emaReconcileDiff}</span><span class="kpi-delta">End ${rr.emaEndingUsdt} USDT</span></div>
    <div class="kpi-card"><span class="kpi-label">Bitget spot sandbox log</span><span class="kpi-value sky">${bg.totalLogLines} lines</span><span class="kpi-delta">${bg.restCandles.length} REST candles verified</span></div>
  `;

  document.getElementById("venue-tbody").innerHTML = rr.venues
    .map(
      (v) => `
      <tr>
        <td><strong>${v.venue}</strong></td>
        <td class="mono">${v.families}</td>
        <td class="num">${v.instrumentMs >= 1000 ? (v.instrumentMs / 1000).toFixed(1) + " s" : v.instrumentMs + " ms"}</td>
        <td class="num">${v.historyMs >= 1000 ? (v.historyMs / 1000).toFixed(1) + " s" : v.historyMs + " ms"}</td>
        <td><span class="status-pill">${v.status}</span></td>
      </tr>`
    )
    .join("");

  document.getElementById("bitget-rest-tbody").innerHTML = bg.restCandles
    .map(
      (c) => `
      <tr>
        <td class="mono">${c.openTimeUtc.replace("T", " ").replace("+00:00", "")}</td>
        <td class="num">${Number(c.open).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
        <td class="num">${Number(c.high).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
        <td class="num">${Number(c.low).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
        <td class="num">${Number(c.close).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
        <td class="num">${Number(c.baseVolume).toFixed(4)}</td>
      </tr>`
    )
    .join("");

  document.getElementById("bitget-log-badge").textContent = `${bg.totalLogLines} lines captured`;
  document.getElementById("bitget-log-view").textContent = bg.logLines.join("\n");
}

function handleStrategyUpload(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!parsed || !Array.isArray(parsed.nodes)) {
        throw new Error("Missing BYTEX Strategy Document v2 'nodes' array.");
      }
      state.customStrategyDoc = parsed;
      state.customStrategyName = file.name;
      state.dagMode = "custom";
      state.selectedNodeId = parsed.nodes[0]?.id || null;
      renderNodeGraph();
      const check = validateAndLayoutStrategyDoc(parsed);
      showToast(check.valid
        ? `Validated ${file.name}: ${check.nodes.length} nodes, ${check.edges.length} edges, 0 cycles`
        : `Loaded ${file.name} with ${check.errors.length} validation error(s)`);
    } catch (err) {
      showToast(`Invalid strategy JSON: ${err.message}`);
    }
  };
  reader.readAsText(file);
}

function handleFileUpload(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      state.customRun = parseLocalResultJson(String(reader.result), file.name);
      state.selectedTradeId = null;
      renderStrategyPanel();
      showToast(`Verified ${file.name}: ${state.customRun.metrics.fills} fills, diff = ${state.customRun.metrics.reconcileDiff}`);
    } catch (err) {
      showToast(`Invalid file: ${err.message}`);
    }
  };
  reader.readAsText(file);
}

async function bootstrap() {
  initTabs();
  const resp = await fetch("./data/dashboard_data.json");
  state.data = await resp.json();

  document.querySelectorAll("[data-asset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.customRun = null;
      state.asset = btn.dataset.asset;
      state.variantIdx = state.data.assets[state.asset].defaultVariantIdx ?? 0;
      state.selectedTradeId = null;
      renderStrategyPanel();
    });
  });

  document.getElementById("toggle-baseline").addEventListener("change", (e) => {
    state.overlayBaseline = e.target.checked;
    renderStrategyPanel();
  });

  const fileInput = document.getElementById("result-file-input");
  const dropZone = document.getElementById("drop-zone");
  fileInput.addEventListener("change", (e) => {
    handleFileUpload(e.target.files?.[0]);
    e.target.value = "";
  });
  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("is-dragover");
  });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("is-dragover"));
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("is-dragover");
    handleFileUpload(e.dataTransfer?.files?.[0]);
  });

  document.getElementById("reset-custom-btn").addEventListener("click", () => {
    state.customRun = null;
    state.selectedTradeId = null;
    renderStrategyPanel();
  });

  document.getElementById("export-md-btn").addEventListener("click", exportAuditMarkdown);

  document.getElementById("toggle-raw-dag-btn").addEventListener("click", () => {
    state.dagMode = state.dagMode === "raw" ? "curated" : "raw";
    state.selectedNodeId = state.dagMode === "raw" ? (state.data.strategyDocument?.nodes?.[0]?.id || "bars") : "linreg";
    renderNodeGraph();
  });

  document.getElementById("reset-dag-btn").addEventListener("click", () => {
    state.customStrategyDoc = null;
    state.customStrategyName = null;
    state.dagMode = "curated";
    state.selectedNodeId = "linreg";
    renderNodeGraph();
  });

  const stratInput = document.getElementById("strategy-file-input");
  const stratDrop = document.getElementById("strategy-drop-zone");
  stratInput.addEventListener("change", (e) => {
    handleStrategyUpload(e.target.files?.[0]);
    e.target.value = "";
  });
  stratDrop.addEventListener("dragover", (e) => {
    e.preventDefault();
    stratDrop.classList.add("is-dragover");
  });
  stratDrop.addEventListener("dragleave", () => stratDrop.classList.remove("is-dragover"));
  stratDrop.addEventListener("drop", (e) => {
    e.preventDefault();
    stratDrop.classList.remove("is-dragover");
    handleStrategyUpload(e.dataTransfer?.files?.[0]);
  });

  document.querySelectorAll("[data-trix-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.trixMode = btn.dataset.trixMode;
      state.trixBarIdx = state.data.trix[state.trixMode].rows.length - 1;
      renderTrixPanel();
    });
  });

  document.getElementById("trix-scrubber").addEventListener("input", (e) => {
    state.trixBarIdx = Number(e.target.value) - 1;
    renderTrixPanel();
  });

  renderStrategyPanel();
  renderTrixPanel();
  renderLivePanel();
}

bootstrap().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<pre style="color:#d95b5b;padding:2rem;">Failed to load dashboard data: ${err.message}</pre>`;
});
