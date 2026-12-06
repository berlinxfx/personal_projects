'use client';

import React, { useEffect, useState } from 'react';
import { computeMetrics } from '@/lib/analytics';
import { Trash2 } from 'lucide-react';

export default function GoalsPage() {
  const [goals, setGoals] = useState<any[]>([]);
  const [trades, setTrades] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [metricType, setMetricType] = useState('min_trades');
  const [targetValue, setTargetValue] = useState('20');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 8) + '01');
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));

  const load = async () => {
    const res = await fetch('/api/goals');
    if (res.ok) {
      const d = await res.json();
      setGoals(d.goals || []);
      setTrades(d.trades || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await fetch('/api/goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        metric_type: metricType,
        target_value: Number(targetValue),
        start_date: startDate,
        end_date: endDate,
      }),
    });
    setName('');
    load();
  };

  const deleteGoal = async (id: string) => {
    await fetch(`/api/goals?id=${id}`, { method: 'DELETE' });
    load();
  };

  const calcCurrent = (g: any): number => {
    const windowTrades = trades.filter((t) => t.trade_date >= g.start_date && t.trade_date <= g.end_date);
    const m = computeMetrics(windowTrades);
    if (g.metric_type === 'min_trades') return windowTrades.length;
    if (g.metric_type === 'target_win_rate') return Number((m.winRate ?? 0).toFixed(1));
    if (g.metric_type === 'target_net_r') return Number(m.netRealizedR.toFixed(2));
    if (g.metric_type === 'max_mistake_trades') {
      return windowTrades.filter((t) => (t.mistake_tags || []).some((x: string) => x !== 'None')).length;
    }
    if (g.metric_type === 'min_notes_pct') {
      if (!windowTrades.length) return 0;
      const withNotes = windowTrades.filter((t) => Boolean(t.learning_notes?.trim())).length;
      return Number(((withNotes / windowTrades.length) * 100).toFixed(1));
    }
    return 0;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Goals & Discipline</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Track period targets directly from your logged trades without altering records.
        </p>
      </div>

      <form
        onSubmit={createGoal}
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
      >
        <div className="sm:col-span-2">
          <label className="block text-xs text-[var(--text-muted)] mb-1">Goal Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. December +10R Target"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Metric</label>
          <select
            value={metricType}
            onChange={(e) => setMetricType(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
          >
            <option value="min_trades">Min Trades</option>
            <option value="target_win_rate">Win Rate %</option>
            <option value="target_net_r">Net Realized R</option>
            <option value="max_mistake_trades">Mistake Trades</option>
            <option value="min_notes_pct">Notes %</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Target</label>
          <input
            type="number"
            step="0.1"
            required
            value={targetValue}
            onChange={(e) => setTargetValue(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Start / End</label>
          <div className="flex gap-1">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-1/2 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-1.5 text-[11px]"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-1/2 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-1.5 text-[11px]"
            />
          </div>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-red-800 hover:bg-red-700 py-2 px-4 text-xs font-semibold text-white"
        >
          Add Goal
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {goals.map((g) => {
          const current = calcCurrent(g);
          const pct = Math.min(100, Math.max(0, (current / Number(g.target_value || 1)) * 100));
          return (
            <div
              key={g.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-sm">{g.name}</h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {g.metric_type} · {g.start_date} → {g.end_date}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteGoal(g.id)}
                  className="text-[var(--text-muted)] hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="flex justify-between text-xs font-mono">
                <span>Current: {current}</span>
                <span>Target: {g.target_value}</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                <div className="h-full bg-red-700" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}