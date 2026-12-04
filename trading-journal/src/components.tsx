import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  History,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  EMOTIONAL_STATES,
  MARKET_CATEGORIES,
  TIMEFRAMES,
  type Direction,
  type NavSection,
  type Outcome,
  type Profile,
  type SetupQuality,
  type Strategy,
  type Trade,
  type TradeAuditLog,
  type TradeFormInput,
} from './types';
import { authApi, dbApi } from './supabase';
import {
  computeTradeFinancials,
  formatDateTime,
  formatMoney,
  formatPrice,
  getLocalDateKey,
} from './engine';

// --- TOAST NOTIFICATION SYSTEM ---
export interface ToastMessage {
  id: string;
  type: 'success' | 'error';
  text: string;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm shadow-2xl backdrop-blur-md transition-all ${
            t.type === 'success'
              ? 'border-emerald-500/40 bg-zinc-950/95 text-emerald-300'
              : 'border-rose-500/40 bg-zinc-950/95 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {t.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span>{t.text}</span>
          </div>
          <button
            onClick={() => onDismiss(t.id)}
            className="text-zinc-500 hover:text-zinc-200 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

// --- CONFIRMATION DIALOG ---
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
  loading = false,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-[#111114] p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-rose-500/10 p-2.5 text-rose-500 border border-rose-500/20">
            <Trash2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-zinc-100">{title}</h3>
            <p className="mt-1 text-sm text-zinc-400 leading-relaxed">{description}</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500 disabled:opacity-50 transition"
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- BADGES ---
export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  const styles: Record<Outcome, string> = {
    Win: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
    Loss: 'bg-rose-500/10 text-rose-400 border-rose-500/25',
    'Break-even': 'bg-zinc-500/10 text-zinc-300 border-zinc-600/30',
    Open: 'bg-amber-500/10 text-amber-400 border-amber-500/25',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${styles[outcome]}`}
    >
      {outcome}
    </span>
  );
}

export function DirectionBadge({ direction }: { direction: Direction }) {
  return direction === 'Long' ? (
    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-400 border border-emerald-500/20">
      <ArrowUpRight className="h-3 w-3" /> Long
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 px-2 py-0.5 text-xs font-medium text-rose-400 border border-rose-500/20">
      <ArrowDownRight className="h-3 w-3" /> Short
    </span>
  );
}

// --- AUTH SCREEN ---
export function AuthView({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      if (mode === 'login') {
        await authApi.signIn(email.trim(), password);
        onNotify('success', 'Authenticated into APEX Terminal.');
      } else if (mode === 'signup') {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        await authApi.signUp(
          email.trim(),
          password,
          displayName.trim() || email.split('@')[0]
        );
        onNotify(
          'success',
          'Account created! Check your email for confirmation or sign in directly.'
        );
        setMode('login');
      } else {
        await authApi.resetPassword(email.trim());
        onNotify('success', 'Password reset link sent to your email.');
        setMode('login');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      onNotify('error', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(225,29,72,0.12),transparent_55%)] pointer-events-none" />
      <div className="w-full max-w-md rounded-2xl border border-zinc-800/90 bg-[#111114]/95 p-8 shadow-2xl relative z-10">
        <div className="flex items-center gap-3 mb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-600/15 border border-rose-500/30 text-rose-500">
            <Terminal className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-100">
              APEX <span className="text-rose-500">TERMINAL</span>
            </h1>
            <p className="text-xs text-zinc-400">Quantitative Trade Analytics & Ledger</p>
          </div>
        </div>

        <div className="flex rounded-lg bg-zinc-900/90 p-1 border border-zinc-800 mb-6">
          {(['login', 'signup'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMode(tab)}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium capitalize transition ${
                mode === tab
                  ? 'bg-rose-600 text-white shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Trader / Desk Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Sandesh FX"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-rose-500 focus:outline-hidden"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="trader@domain.com"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-rose-500 focus:outline-hidden"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-zinc-400">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => setMode('reset')}
                    className="text-xs text-rose-400 hover:text-rose-300"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-rose-500 focus:outline-hidden"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-rose-600 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition shadow-lg shadow-rose-600/20"
          >
            {loading
              ? 'Authenticating...'
              : mode === 'login'
              ? 'Launch Terminal'
              : mode === 'signup'
              ? 'Initialize Account'
              : 'Send Recovery Link'}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full text-center text-xs text-zinc-400 hover:text-zinc-200 pt-1"
            >
              Back to Sign In
            </button>
          )}
        </form>

        <div className="mt-6 pt-4 border-t border-zinc-800/80 flex items-center justify-center gap-2 text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span>Row-Level Security Isolated • Supabase Encrypted Auth</span>
        </div>
      </div>
    </div>
  );
}

// --- SIDEBAR & LAYOUT SHELL ---
const NAV_ITEMS: { id: NavSection; label: string; icon: React.ElementType }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'journal', label: 'Trade Journal', icon: BookOpen },
  { id: 'add-trade', label: 'Add Trade', icon: PlusCircle },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'strategies', label: 'Strategy Analysis', icon: Layers },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  activeNav,
  onSelectNav,
  profile,
  userEmail,
  onSignOut,
  children,
}: {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  profile: Profile | null;
  userEmail: string;
  onSignOut: () => void;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex">
      {/* Desktop Persistent Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-zinc-800/80 bg-[#0d0d10]">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-zinc-800/80">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600/15 border border-rose-500/30 text-rose-500">
            <Terminal className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wider text-zinc-100">
              APEX <span className="text-rose-500">JOURNAL</span>
            </div>
            <div className="text-[10px] font-mono-num text-zinc-500">
              {profile?.preferred_currency || 'INR'} • {profile?.timezone || 'UTC'}
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectNav(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-rose-600/15 text-rose-400 border border-rose-500/25'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 border border-transparent'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-rose-500' : 'text-zinc-500'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-800/80">
          <div className="flex items-center justify-between rounded-lg bg-zinc-900/70 border border-zinc-800/80 px-3 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-zinc-200">
                {profile?.display_name || 'Trader'}
              </div>
              <div className="truncate text-[11px] text-zinc-500">{userEmail}</div>
            </div>
            <button
              onClick={onSignOut}
              title="Log out"
              className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400 transition"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Collapsible Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-64 max-w-xs bg-[#0d0d10] border-r border-zinc-800 flex flex-col z-10">
            <div className="flex items-center justify-between px-5 h-16 border-b border-zinc-800">
              <span className="text-sm font-bold tracking-wider">
                APEX <span className="text-rose-500">JOURNAL</span>
              </span>
              <button
                onClick={() => setMobileOpen(false)}
                className="text-zinc-400 hover:text-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onSelectNav(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition ${
                      active
                        ? 'bg-rose-600/15 text-rose-400 border border-rose-500/25'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-zinc-800">
              <button
                onClick={onSignOut}
                className="w-full flex items-center justify-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 py-2 text-xs font-medium text-zinc-300 hover:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-800/80 bg-[#09090b]/90 px-4 lg:hidden backdrop-blur-md">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-zinc-800 p-2 text-zinc-300"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold tracking-wider">
            APEX <span className="text-rose-500">TERMINAL</span>
          </span>
          <button
            onClick={() => onSelectNav('add-trade')}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            + Trade
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

// --- TRADE ENTRY / EDIT FORM COMPONENT ---
export function TradeEntryForm({
  strategies,
  profile,
  initialTrade,
  isDuplicate = false,
  onSave,
  onCancel,
}: {
  strategies: Strategy[];
  profile: Profile | null;
  initialTrade?: Trade | null;
  isDuplicate?: boolean;
  onSave: (input: TradeFormInput, editId?: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const toLocalInputString = (iso?: string) => {
    const d = iso ? new Date(iso) : new Date();
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - offset * 60000);
    return local.toISOString().slice(0, 16);
  };

  const [tradeDate, setTradeDate] = useState(
    initialTrade && !isDuplicate ? toLocalInputString(initialTrade.trade_date) : toLocalInputString()
  );
  const [symbol, setSymbol] = useState(initialTrade?.symbol || '');
  const [marketCategory, setMarketCategory] = useState(
    initialTrade?.market_category || MARKET_CATEGORIES[0]
  );
  const [direction, setDirection] = useState<Direction>(initialTrade?.direction || 'Long');
  const [strategyId, setStrategyId] = useState<string>(initialTrade?.strategy_id || '');
  const [timeframe, setTimeframe] = useState(
    initialTrade?.timeframe || profile?.default_timeframe || '15m'
  );
  const [entryPrice, setEntryPrice] = useState(
    initialTrade ? String(initialTrade.entry_price) : ''
  );
  const [exitPrice, setExitPrice] = useState(
    initialTrade?.exit_price !== null && initialTrade?.exit_price !== undefined && !isDuplicate
      ? String(initialTrade.exit_price)
      : ''
  );
  const [stopLoss, setStopLoss] = useState(
    initialTrade?.stop_loss !== null && initialTrade?.stop_loss !== undefined
      ? String(initialTrade.stop_loss)
      : ''
  );
  const [takeProfit, setTakeProfit] = useState(
    initialTrade?.take_profit !== null && initialTrade?.take_profit !== undefined
      ? String(initialTrade.take_profit)
      : ''
  );
  const [quantity, setQuantity] = useState(initialTrade ? String(initialTrade.quantity) : '');
  const [multiplier, setMultiplier] = useState(
    initialTrade
      ? String(initialTrade.instrument_multiplier)
      : String(profile?.default_multiplier || 1)
  );
  const [riskPct, setRiskPct] = useState(
    initialTrade?.risk_percentage !== null && initialTrade?.risk_percentage !== undefined
      ? String(initialTrade.risk_percentage)
      : String(profile?.default_risk_pct || 1)
  );
  const [fees, setFees] = useState(initialTrade ? String(initialTrade.fees) : '0');
  const [isOpen, setIsOpen] = useState(
    isDuplicate ? false : initialTrade ? initialTrade.outcome === 'Open' : false
  );
  const [confidence, setConfidence] = useState(
    initialTrade?.confidence ? String(initialTrade.confidence) : '8'
  );
  const [setupQuality, setSetupQuality] = useState<SetupQuality>(
    initialTrade?.setup_quality || 'A'
  );
  const [emotionalState, setEmotionalState] = useState(initialTrade?.emotional_state || 'Calm');
  const [followedRules, setFollowedRules] = useState(
    initialTrade ? initialTrade.followed_rules : true
  );
  const [mistakes, setMistakes] = useState(initialTrade?.mistakes || '');
  const [lessonsLearned, setLessonsLearned] = useState(initialTrade?.lessons_learned || '');
  const [notes, setNotes] = useState(initialTrade?.notes || '');
  const [screenshotUrl, setScreenshotUrl] = useState(initialTrade?.screenshot_url || '');
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const currency = profile?.preferred_currency || 'INR';

  // Live preview calculation
  const preview = computeTradeFinancials({
    direction,
    entryPrice: Number(entryPrice) || 0,
    exitPrice: isOpen || !exitPrice ? null : Number(exitPrice),
    stopLoss: stopLoss ? Number(stopLoss) : null,
    takeProfit: takeProfit ? Number(takeProfit) : null,
    quantity: Number(quantity) || 0,
    multiplier: Number(multiplier) || 1,
    fees: Number(fees) || 0,
    isOpen,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!symbol.trim()) {
      setValidationError('Trading symbol is required.');
      return;
    }
    const numEntry = Number(entryPrice);
    const numQty = Number(quantity);
    const numMult = Number(multiplier) || 1;
    const numFees = Number(fees) || 0;
    const numExit = exitPrice ? Number(exitPrice) : null;

    if (!numEntry || numEntry <= 0) {
      setValidationError('Entry price must be greater than 0.');
      return;
    }
    if (!numQty || numQty <= 0) {
      setValidationError('Quantity / Lot size must be greater than 0.');
      return;
    }
    if (numMult <= 0) {
      setValidationError('Instrument multiplier must be greater than 0.');
      return;
    }
    if (numFees < 0) {
      setValidationError('Fees cannot be negative.');
      return;
    }
    if (!isOpen && (numExit === null || numExit <= 0)) {
      setValidationError('Provide an Exit Price or mark the position as Open.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          trade_date: tradeDate,
          symbol: symbol.trim().toUpperCase(),
          market_category: marketCategory,
          direction,
          strategy_id: strategyId || null,
          timeframe,
          entry_price: numEntry,
          exit_price: isOpen ? null : numExit,
          stop_loss: stopLoss ? Number(stopLoss) : null,
          take_profit: takeProfit ? Number(takeProfit) : null,
          quantity: numQty,
          instrument_multiplier: numMult,
          risk_percentage: riskPct ? Number(riskPct) : null,
          fees: numFees,
          is_open: isOpen,
          confidence: confidence ? Number(confidence) : null,
          setup_quality: setupQuality,
          emotional_state: emotionalState,
          followed_rules: followedRules,
          mistakes,
          lessons_learned: lessonsLearned,
          notes,
          screenshot_url: screenshotUrl,
        },
        initialTrade && !isDuplicate ? initialTrade.id : undefined
      );
    } catch (err: unknown) {
      setValidationError(err instanceof Error ? err.message : 'Failed to save trade.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {validationError && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Live Financial Telemetry Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-xl border border-zinc-800 bg-zinc-950/90 p-4">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">Status</div>
          <div className="mt-1">
            <OutcomeBadge outcome={preview.outcome} />
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">Planned Risk</div>
          <div className="mt-1 font-mono-num text-sm font-semibold text-zinc-200">
            {preview.riskAmount !== null ? formatMoney(preview.riskAmount, currency) : '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">Planned R:R</div>
          <div className="mt-1 font-mono-num text-sm font-semibold text-zinc-200">
            {preview.plannedRR !== null ? `1 : ${preview.plannedRR.toFixed(2)}` : '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">Realized R:R</div>
          <div className="mt-1 font-mono-num text-sm font-semibold text-zinc-200">
            {preview.realizedRR !== null ? `${preview.realizedRR.toFixed(2)}R` : '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">Est. Net P&L</div>
          <div
            className={`mt-1 font-mono-num text-sm font-bold ${
              preview.netPnl === null
                ? 'text-zinc-400'
                : preview.netPnl > 0
                ? 'text-emerald-400'
                : preview.netPnl < 0
                ? 'text-rose-400'
                : 'text-zinc-300'
            }`}
          >
            {preview.netPnl !== null ? formatMoney(preview.netPnl, currency, true) : 'OPEN'}
          </div>
        </div>
      </div>

      {/* Section 1: Instrument & Execution */}
      <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-100">1. Instrument & Execution</h3>
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-amber-400 bg-amber-500/10 border border-amber-500/25 px-3 py-1.5 rounded-lg">
            <input
              type="checkbox"
              checked={isOpen}
              onChange={(e) => setIsOpen(e.target.checked)}
              className="accent-rose-600 rounded"
            />
            Position Still Open (No Exit Yet)
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Trade Date & Time *</label>
            <input
              type="datetime-local"
              required
              value={tradeDate}
              onChange={(e) => setTradeDate(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Symbol / Instrument *</label>
            <input
              type="text"
              required
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="e.g. NIFTY, XAUUSD, RELIANCE"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm uppercase text-zinc-100 placeholder-zinc-600 focus:border-rose-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Market Category</label>
            <select
              value={marketCategory}
              onChange={(e) => setMarketCategory(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            >
              {MARKET_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Direction *</label>
            <div className="grid grid-cols-2 gap-2">
              {(['Long', 'Short'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirection(dir)}
                  className={`rounded-lg py-2 text-xs font-semibold border transition ${
                    direction === dir
                      ? dir === 'Long'
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                        : 'bg-rose-500/20 border-rose-500 text-rose-300'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Strategy</label>
            <select
              value={strategyId}
              onChange={(e) => setStrategyId(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            >
              <option value="">-- Unassigned / Discretionary --</option>
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Timeframe</label>
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            >
              {TIMEFRAMES.map((tf) => (
                <option key={tf} value={tf}>
                  {tf}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Quantity / Lots *</label>
            <input
              type="number"
              step="any"
              min="0.000001"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="100"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono-num text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Contract / Lot Multiplier
            </label>
            <input
              type="number"
              step="any"
              min="0.000001"
              value={multiplier}
              onChange={(e) => setMultiplier(e.target.value)}
              placeholder="1"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono-num text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            />
          </div>
        </div>
      </div>

      {/* Section 2: Pricing & Risk Levels */}
      <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 space-y-4">
        <h3 className="text-sm font-semibold text-zinc-100">2. Pricing & Risk Parameters</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Entry Price *</label>
            <input
              type="number"
              step="any"
              min="0.000001"
              required
              value={entryPrice}
              onChange={(e) => setEntryPrice(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono-num text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Exit Price {isOpen ? '(Disabled - Open)' : '*'}
            </label>
            <input
              type="number"
              step="any"
              min="0.000001"
              disabled={isOpen}
              required={!isOpen}
              value={isOpen ? '' : exitPrice}
              onChange={(e) => setExitPrice(e.target.value)}
              placeholder={isOpen ? 'Open trade' : '0.00'}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono-num text-sm text-zinc-100 disabled:opacity-40 focus:border-rose-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Stop-Loss (Planned)</label>
            <input
              type="number"
              step="any"
              min="0"
              value={stopLoss}
              onChange={(e) => setStopLoss(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono-num text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Take-Profit (Planned)</label>
            <input
              type="number"
              step="any"
              min="0"
              value={takeProfit}
              onChange={(e) => setTakeProfit(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono-num text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Brokerage & Fees ({currency})
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={fees}
              onChange={(e) => setFees(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono-num text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            />
          </div>
        </div>
      </div>

      {/* Section 3: Psychology & Qualitative Review */}
      <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 space-y-4">
        <h3 className="text-sm font-semibold text-zinc-100">3. Psychology, Discipline & Notes</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Risk % of Account</label>
            <input
              type="number"
              step="any"
              min="0"
              max="100"
              value={riskPct}
              onChange={(e) => setRiskPct(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono-num text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Confidence (1 - 10)</label>
            <input
              type="number"
              min="1"
              max="10"
              value={confidence}
              onChange={(e) => setConfidence(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono-num text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Setup Quality</label>
            <select
              value={setupQuality}
              onChange={(e) => setSetupQuality(e.target.value as SetupQuality)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            >
              {(['A+', 'A', 'B', 'C'] as const).map((q) => (
                <option key={q} value={q}>
                  {q} Setup
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Emotional State</label>
            <select
              value={emotionalState}
              onChange={(e) => setEmotionalState(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
            >
              {EMOTIONAL_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <label className="w-full flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 cursor-pointer">
              <span>Followed Trading Plan</span>
              <input
                type="checkbox"
                checked={followedRules}
                onChange={(e) => setFollowedRules(e.target.checked)}
                className="h-4 w-4 accent-emerald-500 rounded"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Mistakes Made</label>
            <textarea
              rows={2}
              value={mistakes}
              onChange={(e) => setMistakes(e.target.value)}
              placeholder="e.g. Chased breakout, moved stop..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-rose-500 focus:outline-hidden"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Lessons Learned</label>
            <textarea
              rows={2}
              value={lessonsLearned}
              onChange={(e) => setLessonsLearned(e.target.value)}
              placeholder="Key takeaway for next session..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-rose-500 focus:outline-hidden"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              General Notes & Chart URL
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Confluence, session context..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-rose-500 focus:outline-hidden"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">
            TradingView / Chart Screenshot URL (Optional)
          </label>
          <input
            type="url"
            value={screenshotUrl}
            onChange={(e) => setScreenshotUrl(e.target.value)}
            placeholder="https://www.tradingview.com/x/..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-rose-500 focus:outline-hidden"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-5 py-2.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition shadow-lg shadow-rose-600/20"
        >
          {submitting
            ? 'Saving Record...'
            : initialTrade && !isDuplicate
            ? 'Update Trade'
            : 'Commit Trade to Journal'}
        </button>
      </div>
    </form>
  );
}

// --- TRADE DETAIL & AUDIT HISTORY MODAL ---
export function TradeDetailModal({
  trade,
  strategyName,
  currency,
  timeZone,
  onClose,
  onEdit,
}: {
  trade: Trade | null;
  strategyName: string;
  currency: string;
  timeZone: string;
  onClose: () => void;
  onEdit: (t: Trade) => void;
}) {
  const [logs, setLogs] = useState<TradeAuditLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  useEffect(() => {
    if (!trade) return;
    setLoadingLogs(true);
    dbApi
      .getTradeAuditLogs(trade.id)
      .then(setLogs)
      .catch(() => setLogs([]))
      .finally(() => setLoadingLogs(false));
  }, [trade]);

  if (!trade) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-zinc-800 bg-[#111114] p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-zinc-800 pb-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold text-zinc-100">{trade.symbol}</h2>
              <DirectionBadge direction={trade.direction} />
              <OutcomeBadge outcome={trade.outcome} />
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              {formatDateTime(trade.trade_date, timeZone)} • {trade.market_category} •{' '}
              {trade.timeframe} • Strategy: <span className="text-zinc-200">{strategyName}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onEdit(trade)}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              Edit Trade
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Planned vs Actual Comparison */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950 p-3">
            <div className="text-[11px] text-zinc-500">Entry / Exit (Actual)</div>
            <div className="mt-1 font-mono-num text-sm font-semibold text-zinc-100">
              {formatPrice(trade.entry_price)} → {formatPrice(trade.exit_price)}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950 p-3">
            <div className="text-[11px] text-zinc-500">SL / TP (Planned)</div>
            <div className="mt-1 font-mono-num text-sm font-semibold text-zinc-300">
              {formatPrice(trade.stop_loss)} / {formatPrice(trade.take_profit)}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950 p-3">
            <div className="text-[11px] text-zinc-500">Qty × Mult / Fees</div>
            <div className="mt-1 font-mono-num text-sm font-semibold text-zinc-200">
              {trade.quantity} × {trade.instrument_multiplier} ({formatMoney(trade.fees, currency)})
            </div>
          </div>
          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950 p-3">
            <div className="text-[11px] text-zinc-500">Realized Net P&L</div>
            <div
              className={`mt-1 font-mono-num text-base font-bold ${
                (trade.net_pnl ?? 0) > 0
                  ? 'text-emerald-400'
                  : (trade.net_pnl ?? 0) < 0
                  ? 'text-rose-400'
                  : 'text-zinc-300'
              }`}
            >
              {trade.outcome === 'Open'
                ? 'OPEN'
                : formatMoney(trade.net_pnl, currency, true)}
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg bg-zinc-900/60 p-3 border border-zinc-800/60">
            <span className="text-zinc-500 block">Planned R:R</span>
            <span className="font-mono-num font-semibold text-zinc-200">
              {trade.planned_rr ? `1 : ${trade.planned_rr.toFixed(2)}` : '—'}
            </span>
          </div>
          <div className="rounded-lg bg-zinc-900/60 p-3 border border-zinc-800/60">
            <span className="text-zinc-500 block">Setup / Confidence</span>
            <span className="font-semibold text-zinc-200">
              {trade.setup_quality || '—'} • {trade.confidence ?? '—'}/10
            </span>
          </div>
          <div className="rounded-lg bg-zinc-900/60 p-3 border border-zinc-800/60">
            <span className="text-zinc-500 block">Emotional State</span>
            <span className="font-semibold text-zinc-200">{trade.emotional_state}</span>
          </div>
          <div className="rounded-lg bg-zinc-900/60 p-3 border border-zinc-800/60">
            <span className="text-zinc-500 block">Rule Discipline</span>
            <span
              className={`font-semibold ${
                trade.followed_rules ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {trade.followed_rules ? 'Followed Rules' : 'Rule Violation'}
            </span>
          </div>
        </div>

        {(trade.mistakes || trade.lessons_learned || trade.notes) && (
          <div className="mt-4 space-y-2.5 text-sm">
            {trade.mistakes && (
              <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3">
                <div className="text-xs font-semibold text-rose-400">Mistakes Logged</div>
                <p className="mt-1 text-zinc-300 text-xs leading-relaxed">{trade.mistakes}</p>
              </div>
            )}
            {trade.lessons_learned && (
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                <div className="text-xs font-semibold text-emerald-400">Lessons Learned</div>
                <p className="mt-1 text-zinc-300 text-xs leading-relaxed">
                  {trade.lessons_learned}
                </p>
              </div>
            )}
            {trade.notes && (
              <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3">
                <div className="text-xs font-semibold text-zinc-400">Execution Notes</div>
                <p className="mt-1 text-zinc-300 text-xs leading-relaxed">{trade.notes}</p>
              </div>
            )}
          </div>
        )}

        {trade.screenshot_url && (
          <div className="mt-4">
            <a
              href={trade.screenshot_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-xs font-medium text-rose-400 hover:underline"
            >
              Open Attached Chart Snapshot ↗
            </a>
          </div>
        )}

        {/* Audit Edit History */}
        <div className="mt-6 border-t border-zinc-800 pt-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300 mb-2">
            <History className="h-3.5 w-3.5 text-zinc-400" />
            <span>Revision Audit Trail</span>
          </div>
          {loadingLogs ? (
            <p className="text-xs text-zinc-500">Loading edit history...</p>
          ) : logs.length === 0 ? (
            <p className="text-xs text-zinc-500">No post-entry modifications recorded.</p>
          ) : (
            <div className="space-y-2 max-h-36 overflow-y-auto">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-lg border border-zinc-800/80 bg-zinc-950 px-3 py-2 text-xs"
                >
                  <div className="text-zinc-500 mb-1">
                    Edited {formatDateTime(log.edited_at, timeZone)}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(log.changed_fields).map(([field, [oldV, newV]]) => (
                      <span
                        key={field}
                        className="rounded bg-zinc-900 px-2 py-0.5 font-mono-num text-[11px] text-zinc-300"
                      >
                        {field}: {String(oldV ?? 'null')} → {String(newV ?? 'null')}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- ANALYTICS CHARTS SUITE ---
export function DashboardChartsSuite({
  trades,
  strategies,
  currency,
  timeZone,
}: {
  trades: Trade[];
  strategies: Strategy[];
  currency: string;
  timeZone: string;
}) {
  const closed = [...trades]
    .filter((t) => t.outcome !== 'Open' && t.net_pnl !== null)
    .sort((a, b) => new Date(a.trade_date).getTime() - new Date(b.trade_date).getTime());

  // 1. Equity Curve
  let running = 0;
  const equityData = closed.map((t, idx) => {
    running += t.net_pnl ?? 0;
    return {
      index: idx + 1,
      date: getLocalDateKey(t.trade_date, timeZone),
      symbol: t.symbol,
      equity: Number(running.toFixed(2)),
      pnl: Number((t.net_pnl ?? 0).toFixed(2)),
    };
  });

  // 2. Daily P&L
  const dailyMap = new Map<string, number>();
  closed.forEach((t) => {
    const k = getLocalDateKey(t.trade_date, timeZone);
    dailyMap.set(k, (dailyMap.get(k) || 0) + (t.net_pnl ?? 0));
  });
  const dailyData = Array.from(dailyMap.entries()).map(([date, pnl]) => ({
    date: date.slice(5),
    fullDate: date,
    pnl: Number(pnl.toFixed(2)),
  }));

  // 3. Monthly P&L
  const monthlyMap = new Map<string, number>();
  closed.forEach((t) => {
    const k = getLocalDateKey(t.trade_date, timeZone).slice(0, 7);
    monthlyMap.set(k, (monthlyMap.get(k) || 0) + (t.net_pnl ?? 0));
  });
  const monthlyData = Array.from(monthlyMap.entries()).map(([month, pnl]) => ({
    month,
    pnl: Number(pnl.toFixed(2)),
  }));

  // 4. Win / Loss / BE Distribution
  const winCount = closed.filter((t) => t.outcome === 'Win').length;
  const lossCount = closed.filter((t) => t.outcome === 'Loss').length;
  const beCount = closed.filter((t) => t.outcome === 'Break-even').length;
  const outcomePie = [
    { name: 'Wins', value: winCount, color: '#10b981' },
    { name: 'Losses', value: lossCount, color: '#f43f5e' },
    { name: 'Break-even', value: beCount, color: '#71717a' },
  ].filter((d) => d.value > 0);

  // 5. Performance by Symbol
  const symMap = new Map<string, number>();
  closed.forEach((t) => symMap.set(t.symbol, (symMap.get(t.symbol) || 0) + (t.net_pnl ?? 0)));
  const symbolData = Array.from(symMap.entries())
    .map(([name, pnl]) => ({ name, pnl: Number(pnl.toFixed(2)) }))
    .sort((a, b) => b.pnl - a.pnl)
    .slice(0, 8);

  // 6. Performance by Strategy
  const stratLookup = new Map(strategies.map((s) => [s.id, s.name]));
  const stratMap = new Map<string, number>();
  closed.forEach((t) => {
    const label = t.strategy_id ? stratLookup.get(t.strategy_id) || 'Unknown' : 'Unassigned';
    stratMap.set(label, (stratMap.get(label) || 0) + (t.net_pnl ?? 0));
  });
  const stratData = Array.from(stratMap.entries())
    .map(([name, pnl]) => ({ name, pnl: Number(pnl.toFixed(2)) }))
    .sort((a, b) => b.pnl - a.pnl);

  // 7. Performance by Timeframe
  const tfMap = new Map<string, number>();
  closed.forEach((t) => tfMap.set(t.timeframe, (tfMap.get(t.timeframe) || 0) + (t.net_pnl ?? 0)));
  const tfData = Array.from(tfMap.entries()).map(([name, pnl]) => ({
    name,
    pnl: Number(pnl.toFixed(2)),
  }));

  // 8. Long vs Short Performance
  const longPnl = closed
    .filter((t) => t.direction === 'Long')
    .reduce((a, b) => a + (b.net_pnl ?? 0), 0);
  const shortPnl = closed
    .filter((t) => t.direction === 'Short')
    .reduce((a, b) => a + (b.net_pnl ?? 0), 0);
  const directionData = [
    { name: 'Long', pnl: Number(longPnl.toFixed(2)) },
    { name: 'Short', pnl: Number(shortPnl.toFixed(2)) },
  ];

  // 9. Risk-to-Reward Distribution
  const rrBuckets = [
    { bucket: '< 1R', count: 0 },
    { bucket: '1R - 1.9R', count: 0 },
    { bucket: '2R - 2.9R', count: 0 },
    { bucket: '3R+', count: 0 },
  ];
  trades.forEach((t) => {
    if (t.planned_rr === null) return;
    if (t.planned_rr < 1) rrBuckets[0].count++;
    else if (t.planned_rr < 2) rrBuckets[1].count++;
    else if (t.planned_rr < 3) rrBuckets[2].count++;
    else rrBuckets[3].count++;
  });

  // 10. 84-Day (12-Week) Daily Heatmap
  const heatmapDays: { date: string; pnl: number }[] = [];
  const today = new Date();
  for (let i = 83; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    const key = getLocalDateKey(d.toISOString(), timeZone);
    heatmapDays.push({ date: key, pnl: dailyMap.get(key) || 0 });
  }

  if (closed.length === 0) {
    return (
      <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-10 text-center">
        <Activity className="mx-auto h-8 w-8 text-zinc-600 mb-2" />
        <h3 className="text-sm font-semibold text-zinc-200">No Closed Trades in Range</h3>
        <p className="mt-1 text-xs text-zinc-500">
          Log and close trades or expand your date filter to populate equity curves and breakdowns.
        </p>
      </div>
    );
  }

  const tooltipStyle = {
    backgroundColor: '#09090b',
    borderColor: '#27272a',
    borderRadius: '8px',
    fontSize: '12px',
    color: '#f4f4f5',
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Cumulative Equity Curve + Win/Loss Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Cumulative Equity Curve</h3>
              <p className="text-xs text-zinc-500">Realized Net P&L progression</p>
            </div>
            <span
              className={`font-mono-num text-sm font-bold ${
                running >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatMoney(running, currency, true)}
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={equityData}>
                <defs>
                  <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor={running >= 0 ? '#10b981' : '#f43f5e'}
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="95%"
                      stopColor={running >= 0 ? '#10b981' : '#f43f5e'}
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="date" stroke="#71717a" fontSize={11} tickLine={false} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => [formatMoney(v, currency, true), 'Cumulative P&L']}
                />
                <Area
                  type="monotone"
                  dataKey="equity"
                  stroke={running >= 0 ? '#10b981' : '#f43f5e'}
                  strokeWidth={2}
                  fill="url(#eqGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
          <h3 className="text-sm font-semibold text-zinc-100">Outcome Distribution</h3>
          <p className="text-xs text-zinc-500 mb-2">Closed positions breakdown</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={outcomePie}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={4}
                >
                  {outcomePie.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-4 text-xs">
            {outcomePie.map((d) => (
              <div key={d.name} className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: d.color }}
                />
                <span className="text-zinc-300">
                  {d.name}: <strong className="font-mono-num">{d.value}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Daily P&L + Monthly P&L */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
          <h3 className="text-sm font-semibold text-zinc-100 mb-1">Daily Net P&L</h3>
          <p className="text-xs text-zinc-500 mb-4">Session-by-session realized results</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="date" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => [formatMoney(v, currency, true), 'Daily P&L']}
                />
                <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
                  {dailyData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.pnl >= 0 ? '#10b981' : '#f43f5e'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
          <h3 className="text-sm font-semibold text-zinc-100 mb-1">Monthly Net P&L</h3>
          <p className="text-xs text-zinc-500 mb-4">Aggregated calendar month returns</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="month" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => [formatMoney(v, currency, true), 'Monthly P&L']}
                />
                <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
                  {monthlyData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.pnl >= 0 ? '#10b981' : '#f43f5e'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Symbol, Strategy, Timeframe */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
          <h3 className="text-sm font-semibold text-zinc-100 mb-3">Performance by Symbol</h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={symbolData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
                <XAxis type="number" stroke="#71717a" fontSize={11} />
                <YAxis type="category" dataKey="name" stroke="#a1a1aa" fontSize={11} width={72} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => [formatMoney(v, currency, true), 'Net P&L']}
                />
                <Bar dataKey="pnl" radius={[0, 4, 4, 0]}>
                  {symbolData.map((e, i) => (
                    <Cell key={i} fill={e.pnl >= 0 ? '#10b981' : '#f43f5e'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
          <h3 className="text-sm font-semibold text-zinc-100 mb-3">Performance by Strategy</h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stratData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
                <XAxis type="number" stroke="#71717a" fontSize={11} />
                <YAxis type="category" dataKey="name" stroke="#a1a1aa" fontSize={11} width={88} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => [formatMoney(v, currency, true), 'Net P&L']}
                />
                <Bar dataKey="pnl" radius={[0, 4, 4, 0]}>
                  {stratData.map((e, i) => (
                    <Cell key={i} fill={e.pnl >= 0 ? '#10b981' : '#f43f5e'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
          <h3 className="text-sm font-semibold text-zinc-100 mb-3">Performance by Timeframe</h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tfData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="name" stroke="#a1a1aa" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => [formatMoney(v, currency, true), 'Net P&L']}
                />
                <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
                  {tfData.map((e, i) => (
                    <Cell key={i} fill={e.pnl >= 0 ? '#10b981' : '#f43f5e'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 4: Long vs Short, Planned R:R Distribution, & 84-Day Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
          <h3 className="text-sm font-semibold text-zinc-100 mb-3">Long vs. Short Net P&L</h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={directionData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="name" stroke="#a1a1aa" fontSize={12} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number) => [formatMoney(v, currency, true), 'Net P&L']}
                />
                <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
                  {directionData.map((e, i) => (
                    <Cell key={i} fill={e.pnl >= 0 ? '#10b981' : '#f43f5e'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
          <h3 className="text-sm font-semibold text-zinc-100 mb-3">Planned R:R Distribution</h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rrBuckets}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="bucket" stroke="#a1a1aa" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Trades" fill="#e11d48" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-zinc-100">84-Day P&L Heatmap</h3>
            <span className="text-[11px] text-zinc-500">Last 12 weeks</span>
          </div>
          <div className="grid grid-cols-12 gap-1.5">
            {heatmapDays.map((d) => {
              let bg = 'bg-zinc-900 border-zinc-800/80';
              if (d.pnl > 0) bg = 'bg-emerald-500/75 border-emerald-400/50';
              else if (d.pnl < 0) bg = 'bg-rose-500/75 border-rose-400/50';
              return (
                <div
                  key={d.date}
                  title={`${d.date}: ${formatMoney(d.pnl, currency, true)}`}
                  className={`aspect-square rounded-xs border ${bg} transition hover:scale-110`}
                />
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
            <span>Older</span>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500/75" /> Loss
              <span className="h-2.5 w-2.5 rounded-xs bg-zinc-800" /> Flat
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500/75" /> Profit
            </div>
            <span>Today</span>
          </div>
        </div>
      </div>
    </div>
  );
}