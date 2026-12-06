'use client';

import { useCallback, useEffect, useState } from 'react';
import NavShell from '@/components/NavShell';
import TradeForm from '@/components/TradeForm';
import TradeHistory, { type HistoryFilters, type TradeRow } from '@/components/TradeHistory';

const INITIAL_FILTERS: HistoryFilters = {
  q: '',
  from: '',
  to: '',
  session: 'ALL',
  outcome: 'ALL',
  direction: 'ALL',
  mistake: 'ALL',
  minConf: 1,
  maxConf: 10,
  sortBy: 'trade_date',
  sortDir: 'desc',
  page: 1,
};

export default function LogbookPage() {
  const [filters, setFilters] = useState<HistoryFilters>(INITIAL_FILTERS);
  const [trades, setTrades] = useState<TradeRow[]>([]);
  const [total, setTotal] = useState(0);
  const [settings, setSettings] = useState<Record<string, unknown>>({});

  useEffect(() => {
    fetch('/api/goals')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.settings) setSettings(d.settings);
      })
      .catch(() => {});
  }, []);

  const fetchTrades = useCallback(async () => {
    const params = new URLSearchParams({
      q: filters.q,
      from: filters.from,
      to: filters.to,
      session: filters.session,
      outcome: filters.outcome,
      direction: filters.direction,
      mistake: filters.mistake,
      minConf: String(filters.minConf),
      maxConf: String(filters.maxConf),
      sortBy: filters.sortBy,
      sortDir: filters.sortDir,
      page: String(filters.page),
      pageSize: '20',
    });
    const res = await fetch(`/api/trades?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setTrades(data.trades || []);
      setTotal(data.total || 0);
    }
  }, [filters]);

  useEffect(() => {
    fetchTrades();
  }, [fetchTrades]);

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this trade and its screenshots permanently?')) return;
    const res = await fetch(`/api/trades?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) fetchTrades();
  }

  return (
    <NavShell>
      <div className="space-y-6">
        <TradeForm settings={settings} onSaved={fetchTrades} />
        <TradeHistory
          trades={trades}
          total={total}
          filters={filters}
          onFilterChange={(next) => setFilters((prev) => ({ ...prev, ...next }))}
          onResetFilters={() => setFilters(INITIAL_FILTERS)}
          onDelete={handleDelete}
        />
      </div>
    </NavShell>
  );
}