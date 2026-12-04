export type Direction = 'Long' | 'Short';
export type Outcome = 'Win' | 'Loss' | 'Break-even' | 'Open';
export type SetupQuality = 'A+' | 'A' | 'B' | 'C';
export type NavSection =
  | 'dashboard'
  | 'journal'
  | 'add-trade'
  | 'analytics'
  | 'strategies'
  | 'calendar'
  | 'reports'
  | 'settings';

export type DateFilterPreset =
  | 'today'
  | '7d'
  | '30d'
  | 'this_month'
  | 'prev_month'
  | 'this_year'
  | 'all'
  | 'custom';

export interface Profile {
  id: string;
  display_name: string;
  preferred_currency: string;
  timezone: string;
  default_timeframe: string;
  default_risk_pct: number;
  default_multiplier: number;
  compact_mode: boolean;
  created_at: string;
  updated_at: string;
}

export interface Strategy {
  id: string;
  user_id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface Trade {
  id: string;
  user_id: string;
  trade_date: string;
  symbol: string;
  market_category: string;
  direction: Direction;
  strategy_id: string | null;
  timeframe: string;
  entry_price: number;
  exit_price: number | null;
  stop_loss: number | null;
  take_profit: number | null;
  quantity: number;
  instrument_multiplier: number;
  risk_percentage: number | null;
  planned_rr: number | null;
  gross_pnl: number | null;
  fees: number;
  net_pnl: number | null;
  outcome: Outcome;
  confidence: number | null;
  setup_quality: SetupQuality | null;
  emotional_state: string;
  followed_rules: boolean;
  mistakes: string;
  lessons_learned: string;
  notes: string;
  screenshot_url: string;
  created_at: string;
  updated_at: string;
}

export interface TradeAuditLog {
  id: string;
  trade_id: string;
  user_id: string;
  changed_fields: Record<string, [unknown, unknown]>;
  edited_at: string;
}

export interface TradeFormInput {
  trade_date: string;
  symbol: string;
  market_category: string;
  direction: Direction;
  strategy_id: string | null;
  timeframe: string;
  entry_price: number;
  exit_price: number | null;
  stop_loss: number | null;
  take_profit: number | null;
  quantity: number;
  instrument_multiplier: number;
  risk_percentage: number | null;
  fees: number;
  is_open: boolean;
  confidence: number | null;
  setup_quality: SetupQuality | null;
  emotional_state: string;
  followed_rules: boolean;
  mistakes: string;
  lessons_learned: string;
  notes: string;
  screenshot_url: string;
}

export interface DashboardMetrics {
  totalTrades: number;
  closedTrades: number;
  openTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakEvenTrades: number;
  winRate: number;
  netPnl: number;
  totalProfit: number;
  totalLoss: number;
  profitFactor: number | null;
  avgPlannedRR: number | null;
  avgRealizedRR: number | null;
  avgRiskPct: number | null;
  avgWin: number;
  avgLoss: number;
  largestWin: number;
  largestLoss: number;
  maxDrawdown: number;
  currentStreak: { type: 'Win' | 'Loss' | 'None'; count: number };
}

export interface StrategyStats extends DashboardMetrics {
  strategyId: string | null;
  strategyName: string;
  description: string;
  avgConfidence: number | null;
  ruleFollowingPct: number;
  lowSampleWarning: boolean;
}

export const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  AED: 'AED ',
};

export const MARKET_CATEGORIES = [
  'Indian Equity',
  'Options / F&O',
  'Forex',
  'Commodities',
  'Indices / Futures',
  'Crypto',
  'US Equity',
];

export const TIMEFRAMES = ['1m', '3m', '5m', '15m', '30m', '1H', '4H', '1D', '1W'];

export const EMOTIONAL_STATES = [
  'Calm',
  'Focused',
  'Confident',
  'Hesitant',
  'FOMO',
  'Anxious',
  'Revenge / Tilted',
  'Overconfident',
];