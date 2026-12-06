-- Enable UUID extension
create extension if not exists "pgcrypto";

-- 1. TRADES TABLE
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  trade_date date not null,
  asset text not null,
  session text not null check (session in ('Asia', 'London', 'New York', 'Overlap', 'Other')),
  session_note text,
  direction text not null check (direction in ('Buy', 'Sell')),
  outcome text not null check (outcome in ('Win', 'Loss', 'Break-even', 'Open')),
  risk_percent numeric not null check (risk_percent > 0 and risk_percent <= 100),
  planned_rr numeric,
  actual_rr numeric,
  confidence integer not null check (confidence between 1 and 10),
  mistake_tags text[] not null default '{}',
  learning_notes text,
  checklist_responses jsonb default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_trades_date on public.trades(trade_date desc);
create index if not exists idx_trades_asset on public.trades(asset);
create index if not exists idx_trades_outcome on public.trades(outcome);
create index if not exists idx_trades_session on public.trades(session);

-- 2. TRADE SCREENSHOTS TABLE
create table if not exists public.trade_screenshots (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trades(id) on delete cascade,
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes integer not null check (file_size_bytes > 0 and file_size_bytes <= 5242880),
  created_at timestamptz not null default now()
);

create index if not exists idx_screenshots_trade on public.trade_screenshots(trade_id);

-- 3. GOALS TABLE
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  metric_type text not null check (metric_type in (
    'min_trades', 'target_win_rate', 'target_net_r',
    'max_mistake_trades', 'min_notes_pct', 'target_checklist_pct'
  )),
  target_value numeric not null,
  start_date date not null,
  end_date date not null,
  notes text,
  status text not null default 'In progress' check (status in ('Not started', 'In progress', 'Achieved', 'Missed', 'Paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. SETTINGS TABLE (Single row id = 1)
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  theme text not null default 'dark-crimson' check (theme in ('dark-crimson', 'light')),
  timezone text not null default 'Asia/Kolkata',
  default_session text not null default 'London',
  default_asset text default 'EUR/USD',
  enable_xauusd boolean not null default false,
  min_sample_threshold integer not null default 5 check (min_sample_threshold >= 1),
  max_risk_limit numeric not null default 5.0,
  checklist_enabled boolean not null default true,
  checklist_items text[] not null default array[
    'Setup follows my strategy',
    'Entry is planned',
    'Stop-loss is defined',
    'Risk is within my limit',
    'Reward-to-risk is acceptable',
    'I am not trading emotionally'
  ],
  updated_at timestamptz not null default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

-- Auto-update updated_at trigger
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger trg_trades_updated before update on public.trades
  for each row execute function public.set_updated_at();
create trigger trg_goals_updated before update on public.goals
  for each row execute function public.set_updated_at();
create trigger trg_settings_updated before update on public.settings
  for each row execute function public.set_updated_at();

-- ROW LEVEL SECURITY (Deny all anon/public access; server uses service_role behind auth gate)
alter table public.trades enable row level security;
alter table public.trade_screenshots enable row level security;
alter table public.goals enable row level security;
alter table public.settings enable row level security;

-- Private Storage Bucket for Screenshots
insert into storage.buckets (id, name, public)
values ('trade-screenshots', 'trade-screenshots', false)
on conflict (id) do update set public = false;