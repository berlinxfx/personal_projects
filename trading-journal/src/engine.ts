import {
  CURRENCY_SYMBOLS,
  type DashboardMetrics,
  type DateFilterPreset,
  type Direction,
  type Outcome,
  type Strategy,
  type StrategyStats,
  type Trade,
} from './types';

export interface TradeCalcInput {
  direction: Direction;
  entryPrice: number;
  exitPrice: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  quantity: number;
  multiplier?: number;
  fees?: number;
  isOpen?: boolean;
}

export interface TradeCalcResult {
  riskAmount: number | null;
  plannedRR: number | null;
  realizedRR: number | null;
  grossPnl: number | null;
  netPnl: number | null;
  outcome: Outcome;
}

/**
 * Core deterministic financial computation engine.
 * Preserves full floating-point precision during intermediate steps; never divides by zero.
 */
export function computeTradeFinancials(input: TradeCalcInput): TradeCalcResult {
  const {
    direction,
    entryPrice,
    exitPrice,
    stopLoss,
    takeProfit,
    quantity,
    multiplier = 1,
    fees = 0,
    isOpen = false,
  } = input;

  const safeMult = multiplier > 0 ? multiplier : 1;
  const safeQty = quantity > 0 ? quantity : 0;
  const safeFees = fees >= 0 ? fees : 0;

  // 1. Risk Amount = |Entry - StopLoss| * Quantity * Multiplier
  let riskAmount: number | null = null;
  if (
    stopLoss !== null &&
    stopLoss > 0 &&
    entryPrice > 0 &&
    safeQty > 0 &&
    Math.abs(entryPrice - stopLoss) > 0
  ) {
    riskAmount = Math.abs(entryPrice - stopLoss) * safeQty * safeMult;
  }

  // 2. Planned R:R = |TakeProfit - Entry| / |Entry - StopLoss|
  let plannedRR: number | null = null;
  if (
    takeProfit !== null &&
    takeProfit > 0 &&
    stopLoss !== null &&
    stopLoss > 0 &&
    entryPrice > 0
  ) {
    const riskPerUnit = Math.abs(entryPrice - stopLoss);
    const rewardPerUnit = Math.abs(takeProfit - entryPrice);
    if (riskPerUnit > 0) {
      plannedRR = rewardPerUnit / riskPerUnit;
    }
  }

  // 3. Open positions must not calculate realized P&L
  if (isOpen || exitPrice === null || exitPrice <= 0 || entryPrice <= 0 || safeQty <= 0) {
    return {
      riskAmount,
      plannedRR,
      realizedRR: null,
      grossPnl: null,
      netPnl: null,
      outcome: 'Open',
    };
  }

  // 4. Gross & Net P&L
  const priceDelta =
    direction === 'Long' ? exitPrice - entryPrice : entryPrice - exitPrice;
  const grossPnl = priceDelta * safeQty * safeMult;
  const netPnl = grossPnl - safeFees;

  // 5. Realized R:R = Net P&L / Monetary Risk Amount
  let realizedRR: number | null = null;
  if (riskAmount !== null && riskAmount > 0) {
    realizedRR = netPnl / riskAmount;
  }

  // 6. Outcome classification (epsilon guard for floating point precision)
  const epsilon = 1e-8;
  let outcome: Outcome = 'Break-even';
  if (netPnl > epsilon) {
    outcome = 'Win';
  } else if (netPnl < -epsilon) {
    outcome = 'Loss';
  }

  return {
    riskAmount,
    plannedRR,
    realizedRR,
    grossPnl,
    netPnl,
    outcome,
  };
}

/**
 * Aggregates complete dashboard & strategy metrics from filtered trades.
 * Win Rate = Winning Closed Trades / Total Closed Trades (including Break-even) * 100
 */
export function calculateDashboardMetrics(trades: Trade[]): DashboardMetrics {
  const sortedAsc = [...trades].sort(
    (a, b) => new Date(a.trade_date).getTime() - new Date(b.trade_date).getTime()
  );

  const closed = sortedAsc.filter((t) => t.outcome !== 'Open' && t.net_pnl !== null);
  const open = sortedAsc.filter((t) => t.outcome === 'Open');

  const wins = closed.filter((t) => t.outcome === 'Win');
  const losses = closed.filter((t) => t.outcome === 'Loss');
  const breakEvens = closed.filter((t) => t.outcome === 'Break-even');

  const totalProfit = wins.reduce((acc, t) => acc + (t.net_pnl ?? 0), 0);
  const totalLoss = losses.reduce((acc, t) => acc + Math.abs(t.net_pnl ?? 0), 0);
  const netPnl = closed.reduce((acc, t) => acc + (t.net_pnl ?? 0), 0);

  const winRate = closed.length > 0 ? (wins.length / closed.length) * 100 : 0;
  const profitFactor =
    totalLoss > 0 ? totalProfit / totalLoss : totalProfit > 0 ? Infinity : null;

  const avgWin = wins.length > 0 ? totalProfit / wins.length : 0;
  const avgLoss = losses.length > 0 ? totalLoss / losses.length : 0;

  const largestWin =
    wins.length > 0 ? Math.max(...wins.map((t) => t.net_pnl ?? 0)) : 0;
  const largestLoss =
    losses.length > 0 ? Math.min(...losses.map((t) => t.net_pnl ?? 0)) : 0;

  // Planned R:R & Risk % averages
  const validPlannedRR = sortedAsc
    .map((t) => t.planned_rr)
    .filter((v): v is number => v !== null && !Number.isNaN(v) && v > 0);
  const avgPlannedRR =
    validPlannedRR.length > 0
      ? validPlannedRR.reduce((a, b) => a + b, 0) / validPlannedRR.length
      : null;

  // Realized R:R average across closed trades with valid stop loss
  const validRealizedRR: number[] = [];
  for (const t of closed) {
    const res = computeTradeFinancials({
      direction: t.direction,
      entryPrice: t.entry_price,
      exitPrice: t.exit_price,
      stopLoss: t.stop_loss,
      takeProfit: t.take_profit,
      quantity: t.quantity,
      multiplier: t.instrument_multiplier,
      fees: t.fees,
      isOpen: false,
    });
    if (res.realizedRR !== null && Number.isFinite(res.realizedRR)) {
      validRealizedRR.push(res.realizedRR);
    }
  }
  const avgRealizedRR =
    validRealizedRR.length > 0
      ? validRealizedRR.reduce((a, b) => a + b, 0) / validRealizedRR.length
      : null;

  const validRiskPct = sortedAsc
    .map((t) => t.risk_percentage)
    .filter((v): v is number => v !== null && !Number.isNaN(v) && v >= 0);
  const avgRiskPct =
    validRiskPct.length > 0
      ? validRiskPct.reduce((a, b) => a + b, 0) / validRiskPct.length
      : null;

  // Peak-to-trough Max Drawdown on cumulative closed equity curve
  let cum = 0;
  let peak = 0;
  let maxDrawdown = 0;
  for (const t of closed) {
    cum += t.net_pnl ?? 0;
    if (cum > peak) peak = cum;
    const dd = peak - cum;
    if (dd > maxDrawdown) maxDrawdown = dd;
  }

  // Current Win / Loss Streak (ignoring Break-even or resetting on Break-even)
  let streakType: 'Win' | 'Loss' | 'None' = 'None';
  let streakCount = 0;
  for (let i = closed.length - 1; i >= 0; i--) {
    const out = closed[i].outcome;
    if (out === 'Break-even') {
      if (streakCount === 0) continue;
      break;
    }
    if (streakType === 'None') {
      streakType = out as 'Win' | 'Loss';
      streakCount = 1;
    } else if (out === streakType) {
      streakCount++;
    } else {
      break;
    }
  }

  return {
    totalTrades: sortedAsc.length,
    closedTrades: closed.length,
    openTrades: open.length,
    winningTrades: wins.length,
    losingTrades: losses.length,
    breakEvenTrades: breakEvens.length,
    winRate,
    netPnl,
    totalProfit,
    totalLoss,
    profitFactor,
    avgPlannedRR,
    avgRealizedRR,
    avgRiskPct,
    avgWin,
    avgLoss,
    largestWin,
    largestLoss,
    maxDrawdown,
    currentStreak: { type: streakType, count: streakCount },
  };
}

/**
 * Strategy breakdown with low-sample warning (< 5 closed trades)
 */
export function calculateStrategyStats(
  trades: Trade[],
  strategies: Strategy[]
): StrategyStats[] {
  const stratMap = new Map<string, Strategy>();
  strategies.forEach((s) => stratMap.set(s.id, s));

  const groups = new Map<string, Trade[]>();
  strategies.forEach((s) => groups.set(s.id, []));

  for (const t of trades) {
    const key = t.strategy_id && stratMap.has(t.strategy_id) ? t.strategy_id : 'unassigned';
    const arr = groups.get(key) || [];
    arr.push(t);
    groups.set(key, arr);
  }

  const results: StrategyStats[] = [];
  groups.forEach((groupTrades, key) => {
    if (key === 'unassigned' && groupTrades.length === 0) return;
    const base = calculateDashboardMetrics(groupTrades);
    const strat = key === 'unassigned' ? null : stratMap.get(key) || null;

    const confs = groupTrades
      .map((t) => t.confidence)
      .filter((c): c is number => c !== null && c > 0);
    const avgConfidence =
      confs.length > 0 ? confs.reduce((a, b) => a + b, 0) / confs.length : null;

    const followedCount = groupTrades.filter((t) => t.followed_rules).length;
    const ruleFollowingPct =
      groupTrades.length > 0 ? (followedCount / groupTrades.length) * 100 : 0;

    results.push({
      ...base,
      strategyId: strat ? strat.id : null,
      strategyName: strat ? strat.name : 'Unassigned / Discretionary',
      description: strat ? strat.description : 'Trades logged without a specific strategy tag.',
      avgConfidence,
      ruleFollowingPct,
      lowSampleWarning: base.closedTrades < 5,
    });
  });

  return results.sort((a, b) => b.netPnl - a.netPnl);
}

/**
 * Date Range Filtering in User's Configured Timezone
 */
export function getLocalDateKey(isoDate: string, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(isoDate));
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    return `${y}-${m}-${d}`;
  } catch {
    return new Date(isoDate).toISOString().slice(0, 10);
  }
}

export function filterTradesByDatePreset(
  trades: Trade[],
  preset: DateFilterPreset,
  timeZone: string,
  customStart?: string,
  customEnd?: string
): Trade[] {
  if (preset === 'all') return trades;

  const now = new Date();
  const todayStr = getLocalDateKey(now.toISOString(), timeZone);
  const [ty, tm, td] = todayStr.split('-').map(Number);

  const shiftDays = (days: number): string => {
    const dt = new Date(Date.UTC(ty, tm - 1, td + days));
    return dt.toISOString().slice(0, 10);
  };

  let startKey = '0000-01-01';
  let endKey = '9999-12-31';

  switch (preset) {
    case 'today':
      startKey = todayStr;
      endKey = todayStr;
      break;
    case '7d':
      startKey = shiftDays(-6);
      endKey = todayStr;
      break;
    case '30d':
      startKey = shiftDays(-29);
      endKey = todayStr;
      break;
    case 'this_month':
      startKey = `${ty}-${String(tm).padStart(2, '0')}-01`;
      endKey = todayStr;
      break;
    case 'prev_month': {
      const prevM = tm === 1 ? 12 : tm - 1;
      const prevY = tm === 1 ? ty - 1 : ty;
      const lastDay = new Date(Date.UTC(prevY, prevM, 0)).getUTCDate();
      startKey = `${prevY}-${String(prevM).padStart(2, '0')}-01`;
      endKey = `${prevY}-${String(prevM).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      break;
    }
    case 'this_year':
      startKey = `${ty}-01-01`;
      endKey = todayStr;
      break;
    case 'custom':
      if (customStart) startKey = customStart;
      if (customEnd) endKey = customEnd;
      break;
  }

  return trades.filter((t) => {
    const key = getLocalDateKey(t.trade_date, timeZone);
    return key >= startKey && key <= endKey;
  });
}

/**
 * Formatting helpers
 */
export function formatMoney(
  value: number | null | undefined,
  currency = 'INR',
  showSign = false
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const sym = CURRENCY_SYMBOLS[currency] || `${currency} `;
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (value < -1e-8) return `-${sym}${formatted}`;
  if (showSign && value > 1e-8) return `+${sym}${formatted}`;
  return `${sym}${formatted}`;
}

export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return Number(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  });
}

export function formatDateTime(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

/**
 * CSV Exporter
 */
export function exportTradesToCSV(
  trades: Trade[],
  strategies: Strategy[],
  timeZone: string
): void {
  const stratMap = new Map(strategies.map((s) => [s.id, s.name]));
  const headers = [
    'Date',
    'Symbol',
    'Market',
    'Direction',
    'Strategy',
    'Timeframe',
    'Entry Price',
    'Exit Price',
    'Stop Loss',
    'Take Profit',
    'Quantity',
    'Multiplier',
    'Risk %',
    'Planned R:R',
    'Gross P&L',
    'Fees',
    'Net P&L',
    'Outcome',
    'Confidence',
    'Setup Quality',
    'Emotional State',
    'Followed Rules',
    'Mistakes',
    'Lessons Learned',
    'Notes',
  ];

  const escapeCsv = (val: unknown): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = trades.map((t) => [
    formatDateTime(t.trade_date, timeZone),
    t.symbol,
    t.market_category,
    t.direction,
    t.strategy_id ? stratMap.get(t.strategy_id) || '' : '',
    t.timeframe,
    t.entry_price,
    t.exit_price ?? '',
    t.stop_loss ?? '',
    t.take_profit ?? '',
    t.quantity,
    t.instrument_multiplier,
    t.risk_percentage ?? '',
    t.planned_rr !== null ? t.planned_rr.toFixed(2) : '',
    t.gross_pnl ?? '',
    t.fees,
    t.net_pnl ?? '',
    t.outcome,
    t.confidence ?? '',
    t.setup_quality ?? '',
    t.emotional_state,
    t.followed_rules ? 'Yes' : 'No',
    t.mistakes,
    t.lessons_learned,
    t.notes,
  ]);

  const csvContent =
    'data:text/csv;charset=utf-8,' +
    [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join(
      '\n'
    );

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `trading-journal-${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}