import { createClient } from '@supabase/supabase-js';
import type { Profile, Strategy, Trade, TradeAuditLog, TradeFormInput } from './types';
import { computeTradeFinancials } from './engine';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project-id')
);

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

// --- AUTH OPERATIONS ---
export const authApi = {
  async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },

  async signUp(email: string, password: string, displayName: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName },
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) throw error;
    return data;
  },

  async resetPassword(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}`,
    });
    if (error) throw error;
  },

  async updatePassword(newPassword: string) {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  },

  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },
};

// --- DATA OPERATIONS (Strictly RLS-scoped) ---
export const dbApi = {
  async getProfile(userId: string): Promise<Profile> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error && error.code === 'PGRST116') {
      const { data: created, error: createErr } = await supabase
        .from('profiles')
        .insert({ id: userId, display_name: 'Trader' })
        .select('*')
        .single();
      if (createErr) throw createErr;
      return created as Profile;
    }
    if (error) throw error;
    return data as Profile;
  },

  async updateProfile(userId: string, updates: Partial<Profile>): Promise<Profile> {
    const { data, error } = await supabase
      .from('profiles')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select('*')
      .single();
    if (error) throw error;
    return data as Profile;
  },

  async listStrategies(userId: string): Promise<Strategy[]> {
    const { data, error } = await supabase
      .from('strategies')
      .select('*')
      .eq('user_id', userId)
      .order('name', { ascending: true });
    if (error) throw error;
    return (data || []) as Strategy[];
  },

  async createStrategy(userId: string, name: string, description: string): Promise<Strategy> {
    const { data, error } = await supabase
      .from('strategies')
      .insert({ user_id: userId, name: name.trim(), description: description.trim() })
      .select('*')
      .single();
    if (error) throw error;
    return data as Strategy;
  },

  async updateStrategy(id: string, name: string, description: string): Promise<Strategy> {
    const { data, error } = await supabase
      .from('strategies')
      .update({
        name: name.trim(),
        description: description.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;
    return data as Strategy;
  },

  async deleteStrategy(id: string): Promise<void> {
    const { error } = await supabase.from('strategies').delete().eq('id', id);
    if (error) throw error;
  },

  async listTrades(userId: string): Promise<Trade[]> {
    const { data, error } = await supabase
      .from('trades')
      .select('*')
      .eq('user_id', userId)
      .order('trade_date', { ascending: false });
    if (error) throw error;
    return ((data || []) as Trade[]).map((t) => ({
      ...t,
      entry_price: Number(t.entry_price),
      exit_price: t.exit_price !== null ? Number(t.exit_price) : null,
      stop_loss: t.stop_loss !== null ? Number(t.stop_loss) : null,
      take_profit: t.take_profit !== null ? Number(t.take_profit) : null,
      quantity: Number(t.quantity),
      instrument_multiplier: Number(t.instrument_multiplier || 1),
      risk_percentage: t.risk_percentage !== null ? Number(t.risk_percentage) : null,
      planned_rr: t.planned_rr !== null ? Number(t.planned_rr) : null,
      gross_pnl: t.gross_pnl !== null ? Number(t.gross_pnl) : null,
      fees: Number(t.fees || 0),
      net_pnl: t.net_pnl !== null ? Number(t.net_pnl) : null,
    }));
  },

  async createTrade(userId: string, input: TradeFormInput): Promise<Trade> {
    const calc = computeTradeFinancials({
      direction: input.direction,
      entryPrice: input.entry_price,
      exitPrice: input.is_open ? null : input.exit_price,
      stopLoss: input.stop_loss,
      takeProfit: input.take_profit,
      quantity: input.quantity,
      multiplier: input.instrument_multiplier,
      fees: input.fees,
      isOpen: input.is_open,
    });

    const payload = {
      user_id: userId,
      trade_date: new Date(input.trade_date).toISOString(),
      symbol: input.symbol.trim().toUpperCase(),
      market_category: input.market_category,
      direction: input.direction,
      strategy_id: input.strategy_id || null,
      timeframe: input.timeframe,
      entry_price: input.entry_price,
      exit_price: input.is_open ? null : input.exit_price,
      stop_loss: input.stop_loss,
      take_profit: input.take_profit,
      quantity: input.quantity,
      instrument_multiplier: input.instrument_multiplier || 1,
      risk_percentage: input.risk_percentage,
      planned_rr: calc.plannedRR,
      gross_pnl: calc.grossPnl,
      fees: input.fees || 0,
      net_pnl: calc.netPnl,
      outcome: calc.outcome,
      confidence: input.confidence,
      setup_quality: input.setup_quality,
      emotional_state: input.emotional_state,
      followed_rules: input.followed_rules,
      mistakes: input.mistakes.trim(),
      lessons_learned: input.lessons_learned.trim(),
      notes: input.notes.trim(),
      screenshot_url: input.screenshot_url.trim(),
    };

    const { data, error } = await supabase.from('trades').insert(payload).select('*').single();
    if (error) throw error;
    return data as Trade;
  },

  async updateTrade(tradeId: string, input: TradeFormInput): Promise<Trade> {
    const calc = computeTradeFinancials({
      direction: input.direction,
      entryPrice: input.entry_price,
      exitPrice: input.is_open ? null : input.exit_price,
      stopLoss: input.stop_loss,
      takeProfit: input.take_profit,
      quantity: input.quantity,
      multiplier: input.instrument_multiplier,
      fees: input.fees,
      isOpen: input.is_open,
    });

    const payload = {
      trade_date: new Date(input.trade_date).toISOString(),
      symbol: input.symbol.trim().toUpperCase(),
      market_category: input.market_category,
      direction: input.direction,
      strategy_id: input.strategy_id || null,
      timeframe: input.timeframe,
      entry_price: input.entry_price,
      exit_price: input.is_open ? null : input.exit_price,
      stop_loss: input.stop_loss,
      take_profit: input.take_profit,
      quantity: input.quantity,
      instrument_multiplier: input.instrument_multiplier || 1,
      risk_percentage: input.risk_percentage,
      planned_rr: calc.plannedRR,
      gross_pnl: calc.grossPnl,
      fees: input.fees || 0,
      net_pnl: calc.netPnl,
      outcome: calc.outcome,
      confidence: input.confidence,
      setup_quality: input.setup_quality,
      emotional_state: input.emotional_state,
      followed_rules: input.followed_rules,
      mistakes: input.mistakes.trim(),
      lessons_learned: input.lessons_learned.trim(),
      notes: input.notes.trim(),
      screenshot_url: input.screenshot_url.trim(),
    };

    const { data, error } = await supabase
      .from('trades')
      .update(payload)
      .eq('id', tradeId)
      .select('*')
      .single();
    if (error) throw error;
    return data as Trade;
  },

  async deleteTrade(tradeId: string): Promise<void> {
    const { error } = await supabase.from('trades').delete().eq('id', tradeId);
    if (error) throw error;
  },

  async getTradeAuditLogs(tradeId: string): Promise<TradeAuditLog[]> {
    const { data, error } = await supabase
      .from('trade_audit_logs')
      .select('*')
      .eq('trade_id', tradeId)
      .order('edited_at', { ascending: false });
    if (error) throw error;
    return (data || []) as TradeAuditLog[];
  },
};