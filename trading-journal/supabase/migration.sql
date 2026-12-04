-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Trader',
  preferred_currency TEXT NOT NULL DEFAULT 'INR',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  default_timeframe TEXT NOT NULL DEFAULT '15m',
  default_risk_pct NUMERIC(8, 4) NOT NULL DEFAULT 1.0,
  default_multiplier NUMERIC(14, 4) NOT NULL DEFAULT 1.0,
  compact_mode BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. STRATEGIES TABLE
CREATE TABLE IF NOT EXISTS public.strategies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, name)
);

-- 3. TRADES TABLE
CREATE TABLE IF NOT EXISTS public.trades (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trade_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  symbol TEXT NOT NULL,
  market_category TEXT NOT NULL DEFAULT 'Equity',
  direction TEXT NOT NULL CHECK (direction IN ('Long', 'Short')),
  strategy_id UUID REFERENCES public.strategies(id) ON DELETE SET NULL,
  timeframe TEXT NOT NULL DEFAULT '15m',
  entry_price NUMERIC(18, 6) NOT NULL CHECK (entry_price > 0),
  exit_price NUMERIC(18, 6) CHECK (exit_price IS NULL OR exit_price > 0),
  stop_loss NUMERIC(18, 6),
  take_profit NUMERIC(18, 6),
  quantity NUMERIC(18, 6) NOT NULL CHECK (quantity > 0),
  instrument_multiplier NUMERIC(18, 6) NOT NULL DEFAULT 1.0 CHECK (instrument_multiplier > 0),
  risk_percentage NUMERIC(8, 4),
  planned_rr NUMERIC(10, 4),
  gross_pnl NUMERIC(18, 4),
  fees NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (fees >= 0),
  net_pnl NUMERIC(18, 4),
  outcome TEXT NOT NULL CHECK (outcome IN ('Win', 'Loss', 'Break-even', 'Open')),
  confidence INTEGER CHECK (confidence IS NULL OR (confidence >= 1 AND confidence <= 10)),
  setup_quality TEXT CHECK (setup_quality IS NULL OR setup_quality IN ('A+', 'A', 'B', 'C')),
  emotional_state TEXT DEFAULT 'Calm',
  followed_rules BOOLEAN NOT NULL DEFAULT TRUE,
  mistakes TEXT DEFAULT '',
  lessons_learned TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  screenshot_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. TRADE EDIT HISTORY (AUDIT LOG)
CREATE TABLE IF NOT EXISTS public.trade_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trade_id UUID NOT NULL REFERENCES public.trades(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  changed_fields JSONB NOT NULL,
  edited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- INDEXES FOR FAST FILTERING & ANALYTICS
CREATE INDEX IF NOT EXISTS idx_trades_user_id ON public.trades(user_id);
CREATE INDEX IF NOT EXISTS idx_trades_trade_date ON public.trades(user_id, trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_trades_symbol ON public.trades(user_id, symbol);
CREATE INDEX IF NOT EXISTS idx_trades_outcome ON public.trades(user_id, outcome);
CREATE INDEX IF NOT EXISTS idx_trades_strategy_id ON public.trades(user_id, strategy_id);
CREATE INDEX IF NOT EXISTS idx_strategies_user_id ON public.strategies(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_trade_id ON public.trade_audit_logs(trade_id, edited_at DESC);

-- ROW LEVEL SECURITY (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strategies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles Policies
CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Strategies Policies
CREATE POLICY "Users manage own strategies" ON public.strategies
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Trades Policies
CREATE POLICY "Users manage own trades" ON public.trades
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Audit Logs Policies
CREATE POLICY "Users view own trade audit logs" ON public.trade_audit_logs
  FOR SELECT USING (auth.uid() = user_id);

-- AUTOMATIC UPDATED_AT & SERVER-SIDE FINANCIAL CONSISTENCY TRIGGER
CREATE OR REPLACE FUNCTION public.handle_trade_before_write()
RETURNS TRIGGER AS $$
DECLARE
  v_gross NUMERIC(18, 4);
  v_net NUMERIC(18, 4);
  v_diff JSONB := '{}'::jsonb;
BEGIN
  NEW.updated_at := NOW();

  -- Enforce server-side P&L integrity
  IF NEW.outcome = 'Open' OR NEW.exit_price IS NULL THEN
    NEW.exit_price := NULL;
    NEW.gross_pnl := NULL;
    NEW.net_pnl := NULL;
    NEW.outcome := 'Open';
  ELSE
    IF NEW.direction = 'Long' THEN
      v_gross := (NEW.exit_price - NEW.entry_price) * NEW.quantity * COALESCE(NEW.instrument_multiplier, 1);
    ELSE
      v_gross := (NEW.entry_price - NEW.exit_price) * NEW.quantity * COALESCE(NEW.instrument_multiplier, 1);
    END IF;
    v_net := v_gross - COALESCE(NEW.fees, 0);
    NEW.gross_pnl := ROUND(v_gross, 4);
    NEW.net_pnl := ROUND(v_net, 4);

    IF v_net > 0 THEN
      NEW.outcome := 'Win';
    ELSIF v_net < 0 THEN
      NEW.outcome := 'Loss';
    ELSE
      NEW.outcome := 'Break-even';
    END IF;
  END IF;

  -- Record audit log on UPDATE if key trade parameters changed
  IF TG_OP = 'UPDATE' THEN
    IF OLD.symbol IS DISTINCT FROM NEW.symbol THEN
      v_diff := v_diff || jsonb_build_object('symbol', jsonb_build_array(OLD.symbol, NEW.symbol));
    END IF;
    IF OLD.direction IS DISTINCT FROM NEW.direction THEN
      v_diff := v_diff || jsonb_build_object('direction', jsonb_build_array(OLD.direction, NEW.direction));
    END IF;
    IF OLD.entry_price IS DISTINCT FROM NEW.entry_price THEN
      v_diff := v_diff || jsonb_build_object('entry_price', jsonb_build_array(OLD.entry_price, NEW.entry_price));
    END IF;
    IF OLD.exit_price IS DISTINCT FROM NEW.exit_price THEN
      v_diff := v_diff || jsonb_build_object('exit_price', jsonb_build_array(OLD.exit_price, NEW.exit_price));
    END IF;
    IF OLD.stop_loss IS DISTINCT FROM NEW.stop_loss THEN
      v_diff := v_diff || jsonb_build_object('stop_loss', jsonb_build_array(OLD.stop_loss, NEW.stop_loss));
    END IF;
    IF OLD.quantity IS DISTINCT FROM NEW.quantity THEN
      v_diff := v_diff || jsonb_build_object('quantity', jsonb_build_array(OLD.quantity, NEW.quantity));
    END IF;
    IF OLD.net_pnl IS DISTINCT FROM NEW.net_pnl THEN
      v_diff := v_diff || jsonb_build_object('net_pnl', jsonb_build_array(OLD.net_pnl, NEW.net_pnl));
    END IF;
    IF OLD.outcome IS DISTINCT FROM NEW.outcome THEN
      v_diff := v_diff || jsonb_build_object('outcome', jsonb_build_array(OLD.outcome, NEW.outcome));
    END IF;

    IF v_diff <> '{}'::jsonb THEN
      INSERT INTO public.trade_audit_logs (trade_id, user_id, changed_fields)
      VALUES (NEW.id, NEW.user_id, v_diff);
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_trades_before_write ON public.trades;
CREATE TRIGGER trg_trades_before_write
  BEFORE INSERT OR UPDATE ON public.trades
  FOR EACH ROW EXECUTE FUNCTION public.handle_trade_before_write();

-- AUTO-CREATE PROFILE ON AUTH SIGNUP
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();