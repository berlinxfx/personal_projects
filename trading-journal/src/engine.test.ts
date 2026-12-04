import { describe, expect, it } from 'vitest';
import { calculateDashboardMetrics, computeTradeFinancials } from './engine';
import type { Trade } from './types';

function mockTrade(overrides: Partial<Trade>): Trade {
  return {
    id: crypto.randomUUID(),
    user_id: 'u1',
    trade_date: '2026-12-01T10:00:00Z',
    symbol: 'NIFTY',
    market_category: 'Indices / Futures',
    direction: 'Long',
    strategy_id: null,
    timeframe: '15m',
    entry_price: 100,
    exit_price: 110,
    stop_loss: 95,
    take_profit: 115,
    quantity: 10,
    instrument_multiplier: 1,
    risk_percentage: 1,
    planned_rr: 3,
    gross_pnl: 100,
    fees: 5,
    net_pnl: 95,
    outcome: 'Win',
    confidence: 8,
    setup_quality: 'A',
    emotional_state: 'Calm',
    followed_rules: true,
    mistakes: '',
    lessons_learned: '',
    notes: '',
    screenshot_url: '',
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('Financial Calculation Engine', () => {
  it('calculates Long trade Gross P&L, Net P&L, Risk, Planned R:R, and Realized R:R accurately', () => {
    const res = computeTradeFinancials({
      direction: 'Long',
      entryPrice: 2500,
      exitPrice: 2560,
      stopLoss: 2480,
      takeProfit: 2560,
      quantity: 10,
      multiplier: 1,
      fees: 45,
      isOpen: false,
    });

    expect(res.grossPnl).toBe(600);
    expect(res.netPnl).toBe(555);
    expect(res.riskAmount).toBe(200);
    expect(res.plannedRR).toBe(3);
    expect(res.realizedRR).toBeCloseTo(2.775, 4);
    expect(res.outcome).toBe('Win');
  });

  it('calculates Short trade with futures/lot multiplier accurately', () => {
    const res = computeTradeFinancials({
      direction: 'Short',
      entryPrice: 2650.5,
      exitPrice: 2640.5,
      stopLoss: 2655.5,
      takeProfit: 2635.5,
      quantity: 2,
      multiplier: 100, // e.g., Gold standard contract multiplier
      fees: 12,
      isOpen: false,
    });

    expect(res.grossPnl).toBe(2000);
    expect(res.netPnl).toBe(1988);
    expect(res.riskAmount).toBe(1000);
    expect(res.plannedRR).toBe(3);
    expect(res.outcome).toBe('Win');
  });

  it('prevents division by zero when stop-loss equals entry price or is missing', () => {
    const res = computeTradeFinancials({
      direction: 'Long',
      entryPrice: 100,
      exitPrice: 90,
      stopLoss: 100,
      takeProfit: 120,
      quantity: 5,
      fees: 2,
      isOpen: false,
    });

    expect(res.riskAmount).toBeNull();
    expect(res.plannedRR).toBeNull();
    expect(res.realizedRR).toBeNull();
    expect(res.netPnl).toBe(-52);
    expect(res.outcome).toBe('Loss');
  });

  it('keeps Open positions free of realized P&L', () => {
    const res = computeTradeFinancials({
      direction: 'Long',
      entryPrice: 500,
      exitPrice: 550,
      stopLoss: 480,
      takeProfit: 560,
      quantity: 10,
      fees: 10,
      isOpen: true,
    });

    expect(res.grossPnl).toBeNull();
    expect(res.netPnl).toBeNull();
    expect(res.realizedRR).toBeNull();
    expect(res.plannedRR).toBe(3);
    expect(res.outcome).toBe('Open');
  });

  it('includes Break-even trades in Win Rate denominator while excluding Open trades', () => {
    const trades: Trade[] = [
      mockTrade({ net_pnl: 200, outcome: 'Win' }),
      mockTrade({ net_pnl: -100, outcome: 'Loss' }),
      mockTrade({ net_pnl: 0, outcome: 'Break-even' }),
      mockTrade({ net_pnl: 300, outcome: 'Win' }),
      mockTrade({ net_pnl: null, exit_price: null, outcome: 'Open' }),
    ];

    const metrics = calculateDashboardMetrics(trades);
    // 2 wins out of 4 closed trades (2 Win, 1 Loss, 1 Break-even) = 50%
    expect(metrics.totalTrades).toBe(5);
    expect(metrics.closedTrades).toBe(4);
    expect(metrics.openTrades).toBe(1);
    expect(metrics.winRate).toBe(50);
    expect(metrics.netPnl).toBe(400);
    expect(metrics.profitFactor).toBe(5); // 500 / 100
  });
});