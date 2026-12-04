import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  AlertTriangle,
  Award,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Eye,
  Filter,
  Flame,
  Info,
  Layers,
  Lock,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  CURRENCY_SYMBOLS,
  TIMEFRAMES,
  type DateFilterPreset,
  type NavSection,
  type Profile,
  type Strategy,
  type Trade,
  type TradeFormInput,
} from './types';
import { authApi, dbApi, isSupabaseConfigured, supabase } from './supabase';
import {
  calculateDashboardMetrics,
  calculateStrategyStats,
  exportTradesToCSV,
  filterTradesByDatePreset,
  formatDateTime,
  formatMoney,
  formatPrice,
  getLocalDateKey,
} from './engine';
import {
  AppShell,
  AuthView,
  ConfirmDialog,
  DashboardChartsSuite,
  DirectionBadge,
  OutcomeBadge,
  ToastContainer,
  TradeDetailModal,
  TradeEntryForm,
  type ToastMessage,
} from './components';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Dashboard Date Filter State
  const [datePreset, setDatePreset] = useState<DateFilterPreset>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Journal Filter, Sort & Pagination State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDirection, setFilterDirection] = useState<string>('ALL');
  const [filterStrategy, setFilterStrategy] = useState<string>('ALL');
  const [filterTimeframe, setFilterTimeframe] = useState<string>('ALL');
  const [filterOutcome, setFilterOutcome] = useState<string>('ALL');
  const [filterSymbol, setFilterSymbol] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'pnl_desc' | 'pnl_asc' | 'symbol'>('date_desc');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  // Modals & Edit/Duplicate Buffers
  const [viewingTrade, setViewingTrade] = useState<Trade | null>(null);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [duplicatingTrade, setDuplicatingTrade] = useState<Trade | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Strategy Management State
  const [newStratName, setNewStratName] = useState('');
  const [newStratDesc, setNewStratDesc] = useState('');
  const [editingStrat, setEditingStrat] = useState<Strategy | null>(null);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);

  // Calendar State
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedCalDate, setSelectedCalDate] = useState<string | null>(null);

  // Reports State
  const [reportType, setReportType] = useState<'daily' | 'weekly' | 'monthly' | 'strategy' | 'symbol' | 'custom'>('monthly');

  // Settings State
  const [settingsForm, setSettingsForm] = useState({
    display_name: '',
    preferred_currency: 'INR',
    timezone: 'Asia/Kolkata',
    default_timeframe: '15m',
    default_risk_pct: '1',
    default_multiplier: '1',
    compact_mode: false,
  });
  const [newPassword, setNewPassword] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  // Bootstrap Supabase Auth Session
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Load User Data on Authenticated Session
  const loadWorkspaceData = useCallback(
    async (userId: string) => {
      setDataLoading(true);
      try {
        const [prof, strats, trds] = await Promise.all([
          dbApi.getProfile(userId),
          dbApi.listStrategies(userId),
          dbApi.listTrades(userId),
        ]);
        setProfile(prof);
        setStrategies(strats);
        setTrades(trds);
        setSettingsForm({
          display_name: prof.display_name,
          preferred_currency: prof.preferred_currency,
          timezone: prof.timezone,
          default_timeframe: prof.default_timeframe,
          default_risk_pct: String(prof.default_risk_pct),
          default_multiplier: String(prof.default_multiplier),
          compact_mode: prof.compact_mode,
        });
      } catch (err: unknown) {
        notify('error', err instanceof Error ? err.message : 'Failed to load workspace data.');
      } finally {
        setDataLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    if (session?.user?.id) {
      loadWorkspaceData(session.user.id);
    }
  }, [session?.user?.id, loadWorkspaceData]);

  const currency = profile?.preferred_currency || 'INR';
  const timeZone = profile?.timezone || 'Asia/Kolkata';
  const strategyMap = useMemo(
    () => new Map(strategies.map((s) => [s.id, s.name])),
    [strategies]
  );

  // Date-filtered trades for Dashboard, Analytics, Strategies, Reports
  const dateFilteredTrades = useMemo(
    () => filterTradesByDatePreset(trades, datePreset, timeZone, customStart, customEnd),
    [trades, datePreset, timeZone, customStart, customEnd]
  );

  const dashboardMetrics = useMemo(
    () => calculateDashboardMetrics(dateFilteredTrades),
    [dateFilteredTrades]
  );

  const strategyStats = useMemo(
    () => calculateStrategyStats(dateFilteredTrades, strategies),
    [dateFilteredTrades, strategies]
  );

  // Journal filtered + sorted + paginated trades
  const journalTrades = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = trades.filter((t) => {
      if (filterDirection !== 'ALL' && t.direction !== filterDirection) return false;
      if (filterOutcome !== 'ALL' && t.outcome !== filterOutcome) return false;
      if (filterTimeframe !== 'ALL' && t.timeframe !== filterTimeframe) return false;
      if (filterSymbol !== 'ALL' && t.symbol !== filterSymbol) return false;
      if (filterStrategy !== 'ALL') {
        if (filterStrategy === 'UNASSIGNED' && t.strategy_id !== null) return false;
        if (filterStrategy !== 'UNASSIGNED' && t.strategy_id !== filterStrategy) return false;
      }
      if (q) {
        const hay = `${t.symbol} ${t.notes} ${t.mistakes} ${t.lessons_learned} ${t.market_category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'date_asc':
          return new Date(a.trade_date).getTime() - new Date(b.trade_date).getTime();
        case 'pnl_desc':
          return (b.net_pnl ?? -Infinity) - (a.net_pnl ?? -Infinity);
        case 'pnl_asc':
          return (a.net_pnl ?? Infinity) - (b.net_pnl ?? Infinity);
        case 'symbol':
          return a.symbol.localeCompare(b.symbol);
        default:
          return new Date(b.trade_date).getTime() - new Date(a.trade_date).getTime();
      }
    });
  }, [
    trades,
    searchQuery,
    filterDirection,
    filterOutcome,
    filterTimeframe,
    filterSymbol,
    filterStrategy,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(journalTrades.length / pageSize));
  const paginatedTrades = journalTrades.slice((page - 1) * pageSize, page * pageSize);

  const uniqueSymbols = useMemo(
    () => Array.from(new Set(trades.map((t) => t.symbol))).sort(),
    [trades]
  );

  // Handlers
  const handleSaveTrade = async (input: TradeFormInput, editId?: string) => {
    if (!session?.user?.id) return;
    if (editId) {
      await dbApi.updateTrade(editId, input);
      notify('success', `Trade ${input.symbol} updated and audited.`);
    } else {
      await dbApi.createTrade(session.user.id, input);
      notify('success', `Trade ${input.symbol} committed to Supabase.`);
    }
    setEditingTrade(null);
    setDuplicatingTrade(null);
    await loadWorkspaceData(session.user.id);
    setActiveNav('journal');
  };

  const handleConfirmDeleteTrade = async () => {
    if (!deleteTargetId || !session?.user?.id) return;
    setDeleting(true);
    try {
      await dbApi.deleteTrade(deleteTargetId);
      notify('success', 'Trade permanently deleted.');
      setDeleteTargetId(null);
      await loadWorkspaceData(session.user.id);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete trade.');
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateStrategy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.user?.id || !newStratName.trim()) return;
    try {
      await dbApi.createStrategy(session.user.id, newStratName, newStratDesc);
      setNewStratName('');
      setNewStratDesc('');
      notify('success', 'Strategy created.');
      await loadWorkspaceData(session.user.id);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not create strategy.');
    }
  };

  const handleUpdateStrategy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStrat || !session?.user?.id) return;
    try {
      await dbApi.updateStrategy(editingStrat.id, editingStrat.name, editingStrat.description);
      setEditingStrat(null);
      notify('success', 'Strategy updated.');
      await loadWorkspaceData(session.user.id);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not update strategy.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.user?.id) return;
    setSavingSettings(true);
    try {
      const updated = await dbApi.updateProfile(session.user.id, {
        display_name: settingsForm.display_name.trim() || 'Trader',
        preferred_currency: settingsForm.preferred_currency,
        timezone: settingsForm.timezone,
        default_timeframe: settingsForm.default_timeframe,
        default_risk_pct: Number(settingsForm.default_risk_pct) || 1,
        default_multiplier: Number(settingsForm.default_multiplier) || 1,
        compact_mode: settingsForm.compact_mode,
      });
      setProfile(updated);
      notify('success', 'Terminal preferences saved.');
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Failed to update settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      notify('error', 'New password must be at least 6 characters.');
      return;
    }
    try {
      await authApi.updatePassword(newPassword);
      setNewPassword('');
      notify('success', 'Account password updated.');
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Password update failed.');
    }
  };

  // --- CONFIGURATION GUARD ---
  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-[#09090b] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-rose-500/30 bg-[#111114] p-8 shadow-2xl">
          <div className="flex items-center gap-3 text-rose-500 mb-4">
            <ShieldAlert className="h-7 w-7" />
            <h1 className="text-lg font-bold">Supabase Environment Configuration Required</h1>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">
            APEX Terminal requires a live Supabase PostgreSQL + Auth backend. No mock or
            localStorage fallback is permitted.
          </p>
          <div className="mt-4 rounded-lg bg-zinc-950 border border-zinc-800 p-4 font-mono-num text-xs text-zinc-300 space-y-1">
            <div>VITE_SUPABASE_URL=https://your-project-id.supabase.co</div>
            <div>VITE_SUPABASE_ANON_KEY=your-public-anon-key</div>
          </div>
          <p className="mt-4 text-xs text-zinc-400">
            Add these keys to your local <code className="text-zinc-200">.env</code> file or
            Vercel Environment Variables, execute <code className="text-zinc-200">supabase/migration.sql</code> in your Supabase SQL Editor, and reload.
          </p>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-rose-600 border-t-transparent" />
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
        />
        <AuthView onNotify={notify} />
      </>
    );
  }

  // Reusable Date Range Filter Bar
  const DateFilterBar = () => (
    <div className="no-print flex flex-wrap items-center gap-2">
      {(
        [
          ['today', 'Today'],
          ['7d', 'Last 7D'],
          ['30d', 'Last 30D'],
          ['this_month', 'This Month'],
          ['prev_month', 'Prev Month'],
          ['this_year', 'This Year'],
          ['all', 'All Time'],
          ['custom', 'Custom'],
        ] as [DateFilterPreset, string][]
      ).map(([key, label]) => (
        <button
          key={key}
          onClick={() => setDatePreset(key)}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition ${
            datePreset === key
              ? 'bg-rose-600 border-rose-500 text-white'
              : 'bg-[#111114] border-zinc-800 text-zinc-400 hover:text-zinc-100'
          }`}
        >
          {label}
        </button>
      ))}
      {datePreset === 'custom' && (
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-200"
          />
          <span className="text-xs text-zinc-500">to</span>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-200"
          />
        </div>
      )}
    </div>
  );

  // Calendar Helper Data
  const calYear = calendarMonth.getFullYear();
  const calMonthIdx = calendarMonth.getMonth();
  const firstDayOfWeek = new Date(calYear, calMonthIdx, 1).getDay();
  const daysInMonth = new Date(calYear, calMonthIdx + 1, 0).getDate();
  const tradesByCalDate = useMemo(() => {
    const map = new Map<string, Trade[]>();
    trades.forEach((t) => {
      const k = getLocalDateKey(t.trade_date, timeZone);
      const arr = map.get(k) || [];
      arr.push(t);
      map.set(k, arr);
    });
    return map;
  }, [trades, timeZone]);

  return (
    <AppShell
      activeNav={activeNav}
      onSelectNav={(nav) => {
        setEditingTrade(null);
        setDuplicatingTrade(null);
        setActiveNav(nav);
      }}
      profile={profile}
      userEmail={session.user.email || ''}
      onSignOut={() => authApi.signOut()}
    >
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
      />

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Delete Trade Record?"
        description="This will permanently remove the trade and its audit logs from Supabase. This action cannot be undone."
        onConfirm={handleConfirmDeleteTrade}
        onCancel={() => setDeleteTargetId(null)}
        loading={deleting}
      />

      <TradeDetailModal
        trade={viewingTrade}
        strategyName={
          viewingTrade?.strategy_id
            ? strategyMap.get(viewingTrade.strategy_id) || 'Unknown'
            : 'Unassigned'
        }
        currency={currency}
        timeZone={timeZone}
        onClose={() => setViewingTrade(null)}
        onEdit={(t) => {
          setViewingTrade(null);
          setEditingTrade(t);
          setActiveNav('add-trade');
        }}
      />

      {dataLoading ? (
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-zinc-900" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-zinc-900/80" />
            ))}
          </div>
          <div className="h-80 animate-pulse rounded-xl bg-zinc-900/80" />
        </div>
      ) : (
        <>
          {/* ================= 1. DASHBOARD ================= */}
          {activeNav === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-zinc-100">
                    Performance Terminal
                  </h1>
                  <p className="text-xs text-zinc-400">
                    Real-time metrics • Win Rate = Winning Closed ÷ All Closed (incl. Break-even)
                  </p>
                </div>
                <button
                  onClick={() => setActiveNav('add-trade')}
                  className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition shadow-lg shadow-rose-600/20 self-start"
                >
                  <Plus className="h-4 w-4" /> Log New Trade
                </button>
              </div>

              <DateFilterBar />

              {/* All 13 Required KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500">Net Profit / Loss</div>
                  <div
                    className={`mt-1.5 font-mono-num text-lg font-bold ${
                      dashboardMetrics.netPnl > 0
                        ? 'text-emerald-400'
                        : dashboardMetrics.netPnl < 0
                        ? 'text-rose-400'
                        : 'text-zinc-200'
                    }`}
                  >
                    {formatMoney(dashboardMetrics.netPnl, currency, true)}
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-500">
                    {dashboardMetrics.closedTrades} closed • {dashboardMetrics.openTrades} open
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500">Win Rate (Closed)</div>
                  <div className="mt-1.5 font-mono-num text-lg font-bold text-zinc-100">
                    {dashboardMetrics.winRate.toFixed(1)}%
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-500">
                    {dashboardMetrics.winningTrades}W / {dashboardMetrics.losingTrades}L /{' '}
                    {dashboardMetrics.breakEvenTrades}BE
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500">Total Trades</div>
                  <div className="mt-1.5 font-mono-num text-lg font-bold text-zinc-100">
                    {dashboardMetrics.totalTrades}
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-500">
                    PF:{' '}
                    {dashboardMetrics.profitFactor === null
                      ? '—'
                      : dashboardMetrics.profitFactor === Infinity
                      ? '∞'
                      : dashboardMetrics.profitFactor.toFixed(2)}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500">Winning / Losing</div>
                  <div className="mt-1.5 font-mono-num text-lg font-bold">
                    <span className="text-emerald-400">{dashboardMetrics.winningTrades}</span>
                    <span className="text-zinc-600 mx-1.5">/</span>
                    <span className="text-rose-400">{dashboardMetrics.losingTrades}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-500">
                    Break-even: {dashboardMetrics.breakEvenTrades}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500">Current Streak</div>
                  <div className="mt-1.5 flex items-center gap-1.5 font-mono-num text-lg font-bold">
                    <Flame
                      className={`h-4 w-4 ${
                        dashboardMetrics.currentStreak.type === 'Win'
                          ? 'text-emerald-400'
                          : dashboardMetrics.currentStreak.type === 'Loss'
                          ? 'text-rose-400'
                          : 'text-zinc-600'
                      }`}
                    />
                    <span
                      className={
                        dashboardMetrics.currentStreak.type === 'Win'
                          ? 'text-emerald-400'
                          : dashboardMetrics.currentStreak.type === 'Loss'
                          ? 'text-rose-400'
                          : 'text-zinc-400'
                      }
                    >
                      {dashboardMetrics.currentStreak.count}{' '}
                      {dashboardMetrics.currentStreak.type === 'None'
                        ? '—'
                        : dashboardMetrics.currentStreak.type}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-500">Consecutive closed</div>
                </div>

                <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500">Total Gross Profit</div>
                  <div className="mt-1.5 font-mono-num text-base font-semibold text-emerald-400">
                    {formatMoney(dashboardMetrics.totalProfit, currency, true)}
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-500">
                    Avg Win: {formatMoney(dashboardMetrics.avgWin, currency)}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500">Total Loss</div>
                  <div className="mt-1.5 font-mono-num text-base font-semibold text-rose-400">
                    -{formatMoney(dashboardMetrics.totalLoss, currency)}
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-500">
                    Avg Loss: {formatMoney(dashboardMetrics.avgLoss, currency)}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500">Avg R:R (Plan / Real)</div>
                  <div className="mt-1.5 font-mono-num text-base font-semibold text-zinc-100">
                    {dashboardMetrics.avgPlannedRR !== null
                      ? `1:${dashboardMetrics.avgPlannedRR.toFixed(2)}`
                      : '—'}{' '}
                    <span className="text-zinc-500 text-xs">
                      ({dashboardMetrics.avgRealizedRR !== null
                        ? `${dashboardMetrics.avgRealizedRR.toFixed(2)}R`
                        : '—'})
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-500">
                    Avg Risk: {dashboardMetrics.avgRiskPct !== null ? `${dashboardMetrics.avgRiskPct.toFixed(2)}%` : '—'}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500">Largest Win</div>
                  <div className="mt-1.5 font-mono-num text-base font-semibold text-emerald-400">
                    {formatMoney(dashboardMetrics.largestWin, currency, true)}
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-500">Best single execution</div>
                </div>

                <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500">Largest Loss</div>
                  <div className="mt-1.5 font-mono-num text-base font-semibold text-rose-400">
                    {formatMoney(dashboardMetrics.largestLoss, currency)}
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-500">
                    Max DD: {formatMoney(dashboardMetrics.maxDrawdown, currency)}
                  </div>
                </div>
              </div>

              {/* Charts Suite */}
              <DashboardChartsSuite
                trades={dateFilteredTrades}
                strategies={strategies}
                currency={currency}
                timeZone={timeZone}
              />

              {/* Recent Trades Table */}
              <div className="rounded-xl border border-zinc-800/80 bg-[#111114] overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800/80">
                  <h3 className="text-sm font-semibold text-zinc-100">Recent Executions</h3>
                  <button
                    onClick={() => setActiveNav('journal')}
                    className="text-xs font-medium text-rose-400 hover:text-rose-300"
                  >
                    View Full Journal →
                  </button>
                </div>
                {dateFilteredTrades.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500">
                    No trades recorded in the selected window.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-zinc-950/70 text-zinc-400 uppercase text-[11px] border-b border-zinc-800/80">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Symbol</th>
                          <th className="px-4 py-3">Side</th>
                          <th className="px-4 py-3">Strategy</th>
                          <th className="px-4 py-3 text-right">Entry</th>
                          <th className="px-4 py-3 text-right">Exit</th>
                          <th className="px-4 py-3 text-right">Net P&L</th>
                          <th className="px-4 py-3">Outcome</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60">
                        {dateFilteredTrades.slice(0, 8).map((t) => (
                          <tr
                            key={t.id}
                            onClick={() => setViewingTrade(t)}
                            className="hover:bg-zinc-900/60 cursor-pointer transition"
                          >
                            <td className="px-4 py-3 text-zinc-400 whitespace-nowrap">
                              {formatDateTime(t.trade_date, timeZone)}
                            </td>
                            <td className="px-4 py-3 font-semibold text-zinc-100">{t.symbol}</td>
                            <td className="px-4 py-3">
                              <DirectionBadge direction={t.direction} />
                            </td>
                            <td className="px-4 py-3 text-zinc-400">
                              {t.strategy_id ? strategyMap.get(t.strategy_id) || '—' : '—'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono-num text-zinc-300">
                              {formatPrice(t.entry_price)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono-num text-zinc-300">
                              {formatPrice(t.exit_price)}
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-mono-num font-semibold ${
                                (t.net_pnl ?? 0) > 0
                                  ? 'text-emerald-400'
                                  : (t.net_pnl ?? 0) < 0
                                  ? 'text-rose-400'
                                  : 'text-zinc-400'
                              }`}
                            >
                              {t.outcome === 'Open'
                                ? 'OPEN'
                                : formatMoney(t.net_pnl, currency, true)}
                            </td>
                            <td className="px-4 py-3">
                              <OutcomeBadge outcome={t.outcome} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 2. TRADE JOURNAL ================= */}
          {activeNav === 'journal' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-zinc-100">Trade Journal Ledger</h1>
                  <p className="text-xs text-zinc-400">
                    {journalTrades.length} matching records • Click any row for full audit trail
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => exportTradesToCSV(journalTrades, strategies, timeZone)}
                    className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#111114] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-900 transition"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Filtered CSV
                  </button>
                  <button
                    onClick={() => setActiveNav('add-trade')}
                    className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition"
                  >
                    <Plus className="h-4 w-4" /> Add Trade
                  </button>
                </div>
              </div>

              {/* Filter & Search Toolbar */}
              <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
                <div className="lg:col-span-2 relative">
                  <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search symbol, notes, mistakes..."
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 pl-9 pr-3 py-2 text-xs text-zinc-100 placeholder-zinc-600 focus:border-rose-500 focus:outline-hidden"
                  />
                </div>

                <select
                  value={filterSymbol}
                  onChange={(e) => {
                    setFilterSymbol(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
                >
                  <option value="ALL">All Symbols</option>
                  {uniqueSymbols.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  value={filterDirection}
                  onChange={(e) => {
                    setFilterDirection(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
                >
                  <option value="ALL">All Sides</option>
                  <option value="Long">Long</option>
                  <option value="Short">Short</option>
                </select>

                <select
                  value={filterStrategy}
                  onChange={(e) => {
                    setFilterStrategy(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
                >
                  <option value="ALL">All Strategies</option>
                  <option value="UNASSIGNED">Unassigned</option>
                  {strategies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <select
                  value={filterOutcome}
                  onChange={(e) => {
                    setFilterOutcome(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
                >
                  <option value="ALL">All Outcomes</option>
                  <option value="Win">Win</option>
                  <option value="Loss">Loss</option>
                  <option value="Break-even">Break-even</option>
                  <option value="Open">Open</option>
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
                >
                  <option value="date_desc">Sort: Newest First</option>
                  <option value="date_asc">Sort: Oldest First</option>
                  <option value="pnl_desc">Sort: Highest P&L</option>
                  <option value="pnl_asc">Sort: Lowest P&L</option>
                  <option value="symbol">Sort: Symbol A-Z</option>
                </select>
              </div>

              {/* Journal Table */}
              <div className="rounded-xl border border-zinc-800/80 bg-[#111114] overflow-hidden">
                {paginatedTrades.length === 0 ? (
                  <div className="p-12 text-center">
                    <Filter className="mx-auto h-8 w-8 text-zinc-600 mb-2" />
                    <p className="text-sm font-medium text-zinc-300">No trades match your filters</p>
                    <button
                      onClick={() => {
                        setSearchQuery('');
                        setFilterDirection('ALL');
                        setFilterOutcome('ALL');
                        setFilterStrategy('ALL');
                        setFilterSymbol('ALL');
                        setFilterTimeframe('ALL');
                      }}
                      className="mt-3 text-xs text-rose-400 hover:underline"
                    >
                      Reset all filters
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-zinc-950 text-zinc-400 uppercase text-[11px] border-b border-zinc-800">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Symbol</th>
                          <th className="px-4 py-3">Side</th>
                          <th className="px-4 py-3">Strategy / TF</th>
                          <th className="px-4 py-3 text-right">Entry → Exit</th>
                          <th className="px-4 py-3 text-right">Plan R:R</th>
                          <th className="px-4 py-3 text-right">Net P&L</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60">
                        {paginatedTrades.map((t) => (
                          <tr key={t.id} className="hover:bg-zinc-900/60 transition">
                            <td
                              onClick={() => setViewingTrade(t)}
                              className="px-4 py-3 text-zinc-400 whitespace-nowrap cursor-pointer"
                            >
                              {formatDateTime(t.trade_date, timeZone)}
                            </td>
                            <td
                              onClick={() => setViewingTrade(t)}
                              className="px-4 py-3 font-semibold text-zinc-100 cursor-pointer"
                            >
                              {t.symbol}
                            </td>
                            <td className="px-4 py-3">
                              <DirectionBadge direction={t.direction} />
                            </td>
                            <td className="px-4 py-3 text-zinc-400">
                              {t.strategy_id ? strategyMap.get(t.strategy_id) || '—' : '—'}{' '}
                              <span className="text-zinc-600">• {t.timeframe}</span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono-num text-zinc-300">
                              {formatPrice(t.entry_price)} → {formatPrice(t.exit_price)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono-num text-zinc-400">
                              {t.planned_rr ? `1:${t.planned_rr.toFixed(2)}` : '—'}
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-mono-num font-bold ${
                                (t.net_pnl ?? 0) > 0
                                  ? 'text-emerald-400'
                                  : (t.net_pnl ?? 0) < 0
                                  ? 'text-rose-400'
                                  : 'text-zinc-400'
                              }`}
                            >
                              {t.outcome === 'Open'
                                ? 'OPEN'
                                : formatMoney(t.net_pnl, currency, true)}
                            </td>
                            <td className="px-4 py-3">
                              <OutcomeBadge outcome={t.outcome} />
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  onClick={() => setViewingTrade(t)}
                                  title="Inspect Details & Audit History"
                                  className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    setEditingTrade(t);
                                    setDuplicatingTrade(null);
                                    setActiveNav('add-trade');
                                  }}
                                  title="Edit Trade"
                                  className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    setDuplicatingTrade(t);
                                    setEditingTrade(null);
                                    setActiveNav('add-trade');
                                  }}
                                  title="Duplicate as Template"
                                  className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => setDeleteTargetId(t.id)}
                                  title="Delete Trade"
                                  className="p-1.5 rounded hover:bg-rose-500/15 text-zinc-400 hover:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Pagination Footer */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-zinc-800 px-4 py-3 text-xs text-zinc-400">
                    <span>
                      Page {page} of {totalPages}
                    </span>
                    <div className="flex gap-2">
                      <button
                        disabled={page === 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="rounded border border-zinc-800 px-3 py-1 disabled:opacity-40 hover:bg-zinc-900"
                      >
                        Previous
                      </button>
                      <button
                        disabled={page === totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="rounded border border-zinc-800 px-3 py-1 disabled:opacity-40 hover:bg-zinc-900"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 3. ADD / EDIT TRADE ================= */}
          {activeNav === 'add-trade' && (
            <div className="max-w-5xl mx-auto space-y-5">
              <div>
                <h1 className="text-xl font-bold text-zinc-100">
                  {editingTrade
                    ? `Edit Trade — ${editingTrade.symbol}`
                    : duplicatingTrade
                    ? `Duplicate Template — ${duplicatingTrade.symbol}`
                    : 'Log New Trade Execution'}
                </h1>
                <p className="text-xs text-zinc-400">
                  Realized Net P&L and R:R ratios are validated both client-side and via PostgreSQL triggers.
                </p>
              </div>
              <TradeEntryForm
                strategies={strategies}
                profile={profile}
                initialTrade={editingTrade || duplicatingTrade}
                isDuplicate={Boolean(duplicatingTrade)}
                onSave={handleSaveTrade}
                onCancel={() => {
                  setEditingTrade(null);
                  setDuplicatingTrade(null);
                  setActiveNav('journal');
                }}
              />
            </div>
          )}

          {/* ================= 4. ANALYTICS ================= */}
          {activeNav === 'analytics' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-zinc-100">Deep Quantitative Analytics</h1>
                <p className="text-xs text-zinc-400">
                  Multi-dimensional performance breakdown across symbols, timeframes, directions, and risk multiples
                </p>
              </div>
              <DateFilterBar />
              <DashboardChartsSuite
                trades={dateFilteredTrades}
                strategies={strategies}
                currency={currency}
                timeZone={timeZone}
              />
            </div>
          )}

          {/* ================= 5. STRATEGY ANALYSIS ================= */}
          {activeNav === 'strategies' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-zinc-100">Strategy Edge & Attribution</h1>
                <p className="text-xs text-zinc-400">
                  Manage playbook setups and evaluate statistical edge across identical date windows
                </p>
              </div>

              <DateFilterBar />

              {/* Create / Rename Strategy Form */}
              <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
                <h3 className="text-sm font-semibold text-zinc-100 mb-3">
                  {editingStrat ? `Rename Strategy: ${editingStrat.name}` : 'Create Playbook Strategy'}
                </h3>
                <form
                  onSubmit={editingStrat ? handleUpdateStrategy : handleCreateStrategy}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                >
                  <input
                    type="text"
                    required
                    value={editingStrat ? editingStrat.name : newStratName}
                    onChange={(e) =>
                      editingStrat
                        ? setEditingStrat({ ...editingStrat, name: e.target.value })
                        : setNewStratName(e.target.value)
                    }
                    placeholder="Strategy Name (e.g. London ORB)"
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
                  />
                  <input
                    type="text"
                    value={editingStrat ? editingStrat.description : newStratDesc}
                    onChange={(e) =>
                      editingStrat
                        ? setEditingStrat({ ...editingStrat, description: e.target.value })
                        : setNewStratDesc(e.target.value)
                    }
                    placeholder="Setup rules & entry criteria..."
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-hidden"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition"
                    >
                      {editingStrat ? 'Save Changes' : 'Add Strategy'}
                    </button>
                    {editingStrat && (
                      <button
                        type="button"
                        onClick={() => setEditingStrat(null)}
                        className="rounded-lg border border-zinc-800 px-3 py-2 text-xs text-zinc-400"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {/* Data-Backed Comparative Highlights */}
              {strategyStats.filter((s) => s.closedTrades > 0).length > 0 && (() => {
                const activeStrats = strategyStats.filter((s) => s.closedTrades > 0);
                const topNet = [...activeStrats].sort((a, b) => b.netPnl - a.netPnl)[0];
                const topWinRate = [...activeStrats].sort((a, b) => b.winRate - a.winRate)[0];
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 flex items-center gap-3">
                      <Award className="h-6 w-6 text-emerald-400 shrink-0" />
                      <div className="text-xs">
                        <div className="font-semibold text-emerald-300">
                          Highest Net P&L: {topNet.strategyName}
                        </div>
                        <div className="text-zinc-400 mt-0.5">
                          Generated {formatMoney(topNet.netPnl, currency, true)} across{' '}
                          {topNet.closedTrades} closed trades.
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl border border-zinc-700/60 bg-zinc-900/50 p-4 flex items-center gap-3">
                      <TrendingUp className="h-6 w-6 text-rose-400 shrink-0" />
                      <div className="text-xs">
                        <div className="font-semibold text-zinc-200">
                          Highest Win Rate: {topWinRate.strategyName}
                        </div>
                        <div className="text-zinc-400 mt-0.5">
                          {topWinRate.winRate.toFixed(1)}% closed-trade win rate ({topWinRate.winningTrades}W /{' '}
                          {topWinRate.closedTrades} closed).
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Side-by-Side Strategy Comparison Selector */}
              {strategyStats.length > 1 && (
                <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Side-by-Side Strategy Comparison
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {strategyStats.map((s) => {
                        const key = s.strategyId || 'unassigned';
                        const active = selectedCompareIds.includes(key);
                        return (
                          <button
                            key={key}
                            onClick={() =>
                              setSelectedCompareIds((prev) =>
                                prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
                              )
                            }
                            className={`rounded-md px-2.5 py-1 text-xs border transition ${
                              active
                                ? 'bg-rose-600/20 border-rose-500 text-rose-300'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                            }`}
                          >
                            {s.strategyName}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {selectedCompareIds.length >= 2 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-zinc-800 text-zinc-400">
                          <tr>
                            <th className="py-2 pr-4">Metric</th>
                            {strategyStats
                              .filter((s) =>
                                selectedCompareIds.includes(s.strategyId || 'unassigned')
                              )
                              .map((s) => (
                                <th key={s.strategyName} className="py-2 px-3 font-semibold text-zinc-100">
                                  {s.strategyName}
                                </th>
                              ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/60 font-mono-num">
                          <tr>
                            <td className="py-2 pr-4 font-sans text-zinc-400">Closed Trades</td>
                            {strategyStats
                              .filter((s) =>
                                selectedCompareIds.includes(s.strategyId || 'unassigned')
                              )
                              .map((s) => (
                                <td key={s.strategyName} className="py-2 px-3">
                                  {s.closedTrades}
                                </td>
                              ))}
                          </tr>
                          <tr>
                            <td className="py-2 pr-4 font-sans text-zinc-400">Win Rate</td>
                            {strategyStats
                              .filter((s) =>
                                selectedCompareIds.includes(s.strategyId || 'unassigned')
                              )
                              .map((s) => (
                                <td key={s.strategyName} className="py-2 px-3">
                                  {s.winRate.toFixed(1)}%
                                </td>
                              ))}
                          </tr>
                          <tr>
                            <td className="py-2 pr-4 font-sans text-zinc-400">Net P&L</td>
                            {strategyStats
                              .filter((s) =>
                                selectedCompareIds.includes(s.strategyId || 'unassigned')
                              )
                              .map((s) => (
                                <td
                                  key={s.strategyName}
                                  className={`py-2 px-3 font-bold ${
                                    s.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {formatMoney(s.netPnl, currency, true)}
                                </td>
                              ))}
                          </tr>
                          <tr>
                            <td className="py-2 pr-4 font-sans text-zinc-400">Profit Factor</td>
                            {strategyStats
                              .filter((s) =>
                                selectedCompareIds.includes(s.strategyId || 'unassigned')
                              )
                              .map((s) => (
                                <td key={s.strategyName} className="py-2 px-3">
                                  {s.profitFactor === null
                                    ? '—'
                                    : s.profitFactor === Infinity
                                    ? '∞'
                                    : s.profitFactor.toFixed(2)}
                                </td>
                              ))}
                          </tr>
                          <tr>
                            <td className="py-2 pr-4 font-sans text-zinc-400">Rule Discipline</td>
                            {strategyStats
                              .filter((s) =>
                                selectedCompareIds.includes(s.strategyId || 'unassigned')
                              )
                              .map((s) => (
                                <td key={s.strategyName} className="py-2 px-3">
                                  {s.ruleFollowingPct.toFixed(0)}%
                                </td>
                              ))}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-500">
                      Select 2 or more strategies above to compare metrics head-to-head.
                    </p>
                  )}
                </div>
              )}

              {/* Strategy Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {strategyStats.map((st) => {
                  const stratObj = strategies.find((x) => x.id === st.strategyId);
                  return (
                    <div
                      key={st.strategyName}
                      className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-zinc-100">{st.strategyName}</h3>
                            {st.lowSampleWarning && (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 text-[10px] font-medium text-amber-400">
                                <Info className="h-3 w-3" /> Low Sample (&lt;5)
                              </span>
                            )}
                          </div>
                          {st.description && (
                            <p className="mt-1 text-xs text-zinc-400">{st.description}</p>
                          )}
                        </div>
                        {stratObj && (
                          <button
                            onClick={() => setEditingStrat(stratObj)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                            title="Rename Strategy"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-xs border-y border-zinc-800/80 py-3">
                        <div>
                          <span className="text-zinc-500 block">Net P&L</span>
                          <span
                            className={`font-mono-num font-bold text-sm ${
                              st.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {formatMoney(st.netPnl, currency, true)}
                          </span>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">Win Rate</span>
                          <span className="font-mono-num font-semibold text-sm text-zinc-100">
                            {st.winRate.toFixed(1)}% ({st.closedTrades})
                          </span>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">Profit Factor</span>
                          <span className="font-mono-num font-semibold text-sm text-zinc-100">
                            {st.profitFactor === null
                              ? '—'
                              : st.profitFactor === Infinity
                              ? '∞'
                              : st.profitFactor.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
                        <div>
                          <span className="text-zinc-500 block">Avg Win / Loss</span>
                          <span className="font-mono-num text-zinc-300">
                            {formatMoney(st.avgWin, currency)} / {formatMoney(st.avgLoss, currency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">Realized R:R</span>
                          <span className="font-mono-num text-zinc-300">
                            {st.avgRealizedRR !== null ? `${st.avgRealizedRR.toFixed(2)}R` : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">Max Drawdown</span>
                          <span className="font-mono-num text-rose-400">
                            {formatMoney(st.maxDrawdown, currency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">Confidence / Rules</span>
                          <span className="font-mono-num text-zinc-300">
                            {st.avgConfidence !== null ? st.avgConfidence.toFixed(1) : '—'}/10 •{' '}
                            {st.ruleFollowingPct.toFixed(0)}%
                          </span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-zinc-500 block">Best / Worst Trade</span>
                          <span className="font-mono-num text-zinc-300">
                            <span className="text-emerald-400">
                              {formatMoney(st.largestWin, currency, true)}
                            </span>{' '}
                            /{' '}
                            <span className="text-rose-400">
                              {formatMoney(st.largestLoss, currency)}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= 6. CALENDAR ================= */}
          {activeNav === 'calendar' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-zinc-100">Monthly Trading Calendar</h1>
                  <p className="text-xs text-zinc-400">
                    Click any date cell to inspect intraday executions
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setCalendarMonth(new Date(calYear, calMonthIdx - 1, 1))
                    }
                    className="rounded-lg border border-zinc-800 bg-[#111114] p-2 text-zinc-300 hover:bg-zinc-900"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-36 text-center text-sm font-semibold text-zinc-100">
                    {calendarMonth.toLocaleString('en-US', {
                      month: 'long',
                      year: 'numeric',
                    })}
                  </div>
                  <button
                    onClick={() =>
                      setCalendarMonth(new Date(calYear, calMonthIdx + 1, 1))
                    }
                    className="rounded-lg border border-zinc-800 bg-[#111114] p-2 text-zinc-300 hover:bg-zinc-900"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => {
                      const now = new Date();
                      setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                    }}
                    className="rounded-lg border border-zinc-800 bg-[#111114] px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-900"
                  >
                    Today
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
                <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-semibold uppercase text-zinc-500 pb-2">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                    <div key={`empty-${i}`} className="h-24 rounded-lg bg-zinc-950/40" />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, idx) => {
                    const dayNum = idx + 1;
                    const dateStr = `${calYear}-${String(calMonthIdx + 1).padStart(
                      2,
                      '0'
                    )}-${String(dayNum).padStart(2, '0')}`;
                    const dayTrades = tradesByCalDate.get(dateStr) || [];
                    const closedDay = dayTrades.filter((t) => t.outcome !== 'Open');
                    const dayPnl = closedDay.reduce((a, b) => a + (b.net_pnl ?? 0), 0);
                    const wins = closedDay.filter((t) => t.outcome === 'Win').length;
                    const losses = closedDay.filter((t) => t.outcome === 'Loss').length;

                    let cardStyle = 'border-zinc-800/80 bg-zinc-950/70 hover:border-zinc-700';
                    if (closedDay.length > 0 && dayPnl > 0) {
                      cardStyle =
                        'border-emerald-500/35 bg-emerald-500/10 hover:border-emerald-400';
                    } else if (closedDay.length > 0 && dayPnl < 0) {
                      cardStyle = 'border-rose-500/35 bg-rose-500/10 hover:border-rose-400';
                    }

                    return (
                      <button
                        key={dateStr}
                        onClick={() => setSelectedCalDate(dateStr)}
                        className={`h-24 rounded-lg border p-2 text-left flex flex-col justify-between transition ${cardStyle}`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="text-xs font-semibold text-zinc-300">{dayNum}</span>
                          {dayTrades.length > 0 && (
                            <span className="text-[10px] font-mono-num text-zinc-400">
                              {dayTrades.length}t
                            </span>
                          )}
                        </div>
                        {closedDay.length > 0 ? (
                          <div>
                            <div
                              className={`font-mono-num text-xs font-bold truncate ${
                                dayPnl > 0
                                  ? 'text-emerald-400'
                                  : dayPnl < 0
                                  ? 'text-rose-400'
                                  : 'text-zinc-300'
                              }`}
                            >
                              {formatMoney(dayPnl, currency, true)}
                            </div>
                            <div className="text-[10px] text-zinc-400">
                              {wins}W • {losses}L
                            </div>
                          </div>
                        ) : dayTrades.length > 0 ? (
                          <div className="text-[10px] text-amber-400">Open Pos</div>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Date Trades Drawer */}
              {selectedCalDate && (
                <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Trades on {selectedCalDate}
                    </h3>
                    <button
                      onClick={() => setSelectedCalDate(null)}
                      className="text-xs text-zinc-400 hover:text-zinc-200"
                    >
                      Close
                    </button>
                  </div>
                  {(tradesByCalDate.get(selectedCalDate) || []).length === 0 ? (
                    <p className="text-xs text-zinc-500">No trades executed on this date.</p>
                  ) : (
                    <div className="divide-y divide-zinc-800">
                      {(tradesByCalDate.get(selectedCalDate) || []).map((t) => (
                        <div
                          key={t.id}
                          onClick={() => setViewingTrade(t)}
                          className="py-2.5 flex items-center justify-between text-xs cursor-pointer hover:bg-zinc-900/50 px-2 rounded"
                        >
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-zinc-100">{t.symbol}</span>
                            <DirectionBadge direction={t.direction} />
                            <span className="text-zinc-400">{t.timeframe}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span
                              className={`font-mono-num font-bold ${
                                (t.net_pnl ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {t.outcome === 'Open'
                                ? 'OPEN'
                                : formatMoney(t.net_pnl, currency, true)}
                            </span>
                            <OutcomeBadge outcome={t.outcome} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================= 7. REPORTS & PDF/CSV EXPORT ================= */}
          {activeNav === 'reports' && (() => {
            // Group trades based on reportType
            const groups = new Map<string, Trade[]>();
            dateFilteredTrades.forEach((t) => {
              const localD = getLocalDateKey(t.trade_date, timeZone);
              let key = localD;
              if (reportType === 'monthly') key = localD.slice(0, 7);
              else if (reportType === 'weekly') {
                const d = new Date(localD);
                const day = d.getUTCDay();
                const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
                const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), diff));
                key = `Week of ${monday.toISOString().slice(0, 10)}`;
              } else if (reportType === 'strategy') {
                key = t.strategy_id ? strategyMap.get(t.strategy_id) || 'Unknown' : 'Unassigned';
              } else if (reportType === 'symbol') {
                key = t.symbol;
              }
              const arr = groups.get(key) || [];
              arr.push(t);
              groups.set(key, arr);
            });

            const reportRows = Array.from(groups.entries()).map(([label, grp]) => ({
              label,
              metrics: calculateDashboardMetrics(grp),
            }));

            return (
              <div className="space-y-6">
                <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h1 className="text-xl font-bold text-zinc-100">
                      Performance Reports & Statements
                    </h1>
                    <p className="text-xs text-zinc-400">
                      Generate printable PDF statements or export raw ledger CSVs
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() => exportTradesToCSV(dateFilteredTrades, strategies, timeZone)}
                      className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#111114] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-900"
                    >
                      <Download className="h-3.5 w-3.5" /> Export CSV
                    </button>
                    <button
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                    >
                      <Printer className="h-3.5 w-3.5" /> Save as PDF / Print
                    </button>
                  </div>
                </div>

                <div className="no-print flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['daily', 'Daily'],
                        ['weekly', 'Weekly'],
                        ['monthly', 'Monthly'],
                        ['strategy', 'By Strategy'],
                        ['symbol', 'By Symbol'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        onClick={() => setReportType(k)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium border ${
                          reportType === k
                            ? 'bg-zinc-100 text-zinc-950 border-white'
                            : 'bg-[#111114] border-zinc-800 text-zinc-400'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <DateFilterBar />
                </div>

                {/* Printable Report Container */}
                <div className="print-only-clean rounded-xl border border-zinc-800/80 bg-[#111114] p-6 space-y-6">
                  <div className="border-b border-zinc-800 pb-4 flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold">
                        APEX QUANTITATIVE STATEMENT — {reportType.toUpperCase()}
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Account: {profile?.display_name} • Currency: {currency} • Timezone: {timeZone}
                      </p>
                    </div>
                    <div className="text-right font-mono-num text-xs text-zinc-400">
                      Generated: {new Date().toISOString().slice(0, 10)}
                    </div>
                  </div>

                  {/* Summary Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
                    <div>
                      <span className="text-zinc-500 block">Total Closed</span>
                      <span className="font-mono-num text-base font-bold">
                        {dashboardMetrics.closedTrades}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Win Rate</span>
                      <span className="font-mono-num text-base font-bold">
                        {dashboardMetrics.winRate.toFixed(1)}%
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Net P&L</span>
                      <span className="font-mono-num text-base font-bold">
                        {formatMoney(dashboardMetrics.netPnl, currency, true)}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Profit Factor</span>
                      <span className="font-mono-num text-base font-bold">
                        {dashboardMetrics.profitFactor === null
                          ? '—'
                          : dashboardMetrics.profitFactor === Infinity
                          ? '∞'
                          : dashboardMetrics.profitFactor.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Max Drawdown</span>
                      <span className="font-mono-num text-base font-bold">
                        {formatMoney(dashboardMetrics.maxDrawdown, currency)}
                      </span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-800 text-zinc-400 uppercase text-[11px]">
                        <tr>
                          <th className="py-2.5 pr-4">Group</th>
                          <th className="py-2.5 px-3 text-right">Trades</th>
                          <th className="py-2.5 px-3 text-right">Win Rate</th>
                          <th className="py-2.5 px-3 text-right">Avg Win</th>
                          <th className="py-2.5 px-3 text-right">Avg Loss</th>
                          <th className="py-2.5 px-3 text-right">Profit Factor</th>
                          <th className="py-2.5 px-3 text-right">Drawdown</th>
                          <th className="py-2.5 pl-3 text-right">Net P&L</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60 font-mono-num">
                        {reportRows.map(({ label, metrics: m }) => (
                          <tr key={label}>
                            <td className="py-2.5 pr-4 font-sans font-semibold">{label}</td>
                            <td className="py-2.5 px-3 text-right">{m.closedTrades}</td>
                            <td className="py-2.5 px-3 text-right">{m.winRate.toFixed(1)}%</td>
                            <td className="py-2.5 px-3 text-right">
                              {formatMoney(m.avgWin, currency)}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {formatMoney(m.avgLoss, currency)}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {m.profitFactor === null
                                ? '—'
                                : m.profitFactor === Infinity
                                ? '∞'
                                : m.profitFactor.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {formatMoney(m.maxDrawdown, currency)}
                            </td>
                            <td
                              className={`py-2.5 pl-3 text-right font-bold ${
                                m.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {formatMoney(m.netPnl, currency, true)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ================= 8. SETTINGS ================= */}
          {activeNav === 'settings' && (
            <div className="max-w-3xl mx-auto space-y-6">
              <div>
                <h1 className="text-xl font-bold text-zinc-100">Terminal & Account Settings</h1>
                <p className="text-xs text-zinc-400">
                  Configure display currency, timezone, default execution parameters, and security
                </p>
              </div>

              <form
                onSubmit={handleSaveSettings}
                className="rounded-xl border border-zinc-800/80 bg-[#111114] p-6 space-y-5"
              >
                <h3 className="text-sm font-semibold text-zinc-100">General & Trading Defaults</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Display Name</label>
                    <input
                      type="text"
                      value={settingsForm.display_name}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, display_name: e.target.value })
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      Preferred Currency (Display Symbol Only)
                    </label>
                    <select
                      value={settingsForm.preferred_currency}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, preferred_currency: e.target.value })
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                    >
                      {Object.keys(CURRENCY_SYMBOLS).map((c) => (
                        <option key={c} value={c}>
                          {c} ({CURRENCY_SYMBOLS[c].trim()})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Timezone</label>
                    <select
                      value={settingsForm.timezone}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, timezone: e.target.value })
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                    >
                      {[
                        'Asia/Kolkata',
                        'UTC',
                        'America/New_York',
                        'Europe/London',
                        'Asia/Dubai',
                        'Asia/Singapore',
                        'Asia/Tokyo',
                      ].map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Default Timeframe</label>
                    <select
                      value={settingsForm.default_timeframe}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, default_timeframe: e.target.value })
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                    >
                      {TIMEFRAMES.map((tf) => (
                        <option key={tf} value={tf}>
                          {tf}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      Default Risk % per Trade
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={settingsForm.default_risk_pct}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, default_risk_pct: e.target.value })
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono-num text-sm text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      Default Contract Multiplier
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={settingsForm.default_multiplier}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, default_multiplier: e.target.value })
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono-num text-sm text-zinc-100"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="rounded-lg bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                  >
                    {savingSettings ? 'Saving...' : 'Save Preferences'}
                  </button>
                </div>
              </form>

              {/* Password Management */}
              <form
                onSubmit={handleChangePassword}
                className="rounded-xl border border-zinc-800/80 bg-[#111114] p-6 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-rose-500" />
                  <h3 className="text-sm font-semibold text-zinc-100">Security & Password</h3>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password (min 6 chars)"
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100"
                  />
                  <button
                    type="submit"
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    Update Password
                  </button>
                </div>
              </form>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}