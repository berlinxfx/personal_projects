export interface TradeRecord {
  id: string;
  trade_date: string;
  asset: string;
  session: string;
  direction: 'Buy' | 'Sell';
  outcome: 'Win' | 'Loss' | 'Break-even' | 'Open';
  risk_percent: number;
  planned_rr: number | null;
  actual_rr: number | null;
  confidence: number;
  mistake_tags: string[];
  learning_notes: string | null;
  checklist_responses?: { label: string; checked: boolean }[];
}

export function computeMetrics(trades: TradeRecord[], minSample = 5) {
  const closed = trades.filter((t) => t.outcome !== 'Open');
  const open = trades.filter((t) => t.outcome === 'Open');
  const wins = closed.filter((t) => t.outcome === 'Win');
  const losses = closed.filter((t) => t.outcome === 'Loss');
  const breakevens = closed.filter((t) => t.outcome === 'Break-even');

  const decidedCount = wins.length + losses.length;
  const winRate = decidedCount > 0 ? (wins.length / decidedCount) * 100 : null;
  const breakEvenRate = closed.length > 0 ? (breakevens.length / closed.length) * 100 : null;

  const validPlanned = closed.filter((t) => typeof t.planned_rr === 'number');
  const avgPlannedRR = validPlanned.length > 0
    ? validPlanned.reduce((acc, t) => acc + (t.planned_rr ?? 0), 0) / validPlanned.length
    : null;

  const validRealized = closed.filter((t) => typeof t.actual_rr === 'number');
  const netRealizedR = validRealized.reduce((acc, t) => acc + (t.actual_rr ?? 0), 0);
  const avgRealizedRR = validRealized.length > 0 ? netRealizedR / validRealized.length : null;

  const winRs = wins.filter((t) => typeof t.actual_rr === 'number').map((t) => t.actual_rr!);
  const lossRs = losses.filter((t) => typeof t.actual_rr === 'number').map((t) => t.actual_rr!);

  const avgWinningR = winRs.length > 0 ? winRs.reduce((a, b) => a + b, 0) / winRs.length : null;
  const avgLosingR = lossRs.length > 0 ? lossRs.reduce((a, b) => a + b, 0) / lossRs.length : null;

  const grossProfitR = validRealized.filter((t) => (t.actual_rr ?? 0) > 0).reduce((a, b) => a + b.actual_rr!, 0);
  const grossLossR = Math.abs(validRealized.filter((t) => (t.actual_rr ?? 0) < 0).reduce((a, b) => a + b.actual_rr!, 0));

  let profitFactor: number | 'Infinity' | null = null;
  if (grossLossR > 0) profitFactor = grossProfitR / grossLossR;
  else if (grossProfitR > 0) profitFactor = 'Infinity';

  // Groupings for Best Asset / Session
  const groupStats = (key: 'asset' | 'session') => {
    const map = new Map<string, TradeRecord[]>();
    for (const t of closed) {
      const k = t[key];
      map.set(k, [...(map.get(k) || []), t]);
    }
    return Array.from(map.entries()).map(([name, list]) => {
      const w = list.filter((x) => x.outcome === 'Win').length;
      const l = list.filter((x) => x.outcome === 'Loss').length;
      const netR = list.reduce((sum, x) => sum + (x.actual_rr ?? 0), 0);
      return {
        name,
        count: list.length,
        winRate: w + l > 0 ? (w / (w + l)) * 100 : null,
        netR,
        eligibleForBest: list.length >= minSample,
      };
    });
  };

  const assets = groupStats('asset');
  const sessions = groupStats('session');

  const bestAsset = assets.filter((a) => a.eligibleForBest).sort((a, b) => b.netR - a.netR)[0] || null;
  const bestSession = sessions.filter((s) => s.eligibleForBest).sort((a, b) => b.netR - a.netR)[0] || null;
  const mostTradedAsset = [...assets].sort((a, b) => b.count - a.count)[0] || null;
  const mostTradedSession = [...sessions].sort((a, b) => b.count - a.count)[0] || null;

  // Psychology: Avg Confidence
  const avgConfidenceWins = wins.length > 0 ? wins.reduce((a, b) => a + b.confidence, 0) / wins.length : null;
  const avgConfidenceLosses = losses.length > 0 ? losses.reduce((a, b) => a + b.confidence, 0) / losses.length : null;

  return {
    totalClosed: closed.length,
    wins: wins.length,
    losses: losses.length,
    breakevens: breakevens.length,
    open: open.length,
    winRate,
    breakEvenRate,
    avgPlannedRR,
    avgRealizedRR,
    netRealizedR,
    avgWinningR,
    avgLosingR,
    profitFactor,
    assets,
    sessions,
    bestAsset,
    bestSession,
    mostTradedAsset,
    mostTradedSession,
    avgConfidenceWins,
    avgConfidenceLosses,
  };
}