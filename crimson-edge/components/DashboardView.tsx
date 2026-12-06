'use client';

import React, { useMemo, useState } from 'react';
import { computeMetrics, TradeRecord } from '@/lib/analytics';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  CartesianGrid,
} from 'recharts';

export default function DashboardView({
  trades,
  minSample = 5,
}: {
  trades: TradeRecord[];
  minSample?: number;
}) {
  const [preset, setPreset] = useState('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const filteredTrades = useMemo(() => {
    const today = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const todayStr = iso(today);

    return trades.filter((t) => {
      if (preset === 'today') return t.trade_date === todayStr;
      if (preset === '7d') {
        const d = new Date(today);
        d.setDate(d.getDate() - 7);
        return t.trade_date >= iso(d) && t.trade_date <= todayStr;
      }
      if (preset === '30d') {
        const d = new Date(today);
        d.setDate(d.getDate() - 30);
        return t.trade_date >= iso(d) && t.trade_date <= todayStr;
      }
      if (preset === 'month') {
        return t.trade_date.startsWith(todayStr.slice(0, 7));
      }
      if (preset === 'year') {
        return t.trade_date.startsWith(todayStr.slice(0, 4));
      }
      if (preset === 'custom') {
        if (customFrom && t.trade_date < customFrom) return false;
        if (customTo && t.trade_date > customTo) return false;
      }
      return true;
    });
  }, [trades, preset, customFrom, customTo]);

  const m = useMemo(() => computeMetrics(filteredTrades, minSample), [filteredTrades, minSample]);

  const equityCurve = useMemo(() => {
    let cum = 0;
    return filteredTrades
      .filter((t) => t.outcome !== 'Open' && typeof t.actual_rr === 'number')
      .map((t, idx) => {
        cum += t.actual_rr!;
        return {
          idx: `#${idx + 1}`,
          date: t.trade_date,
          cumR: Number(cum.toFixed(2)),
        };
      });
  }, [filteredTrades]);

  const mistakeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of filteredTrades) {
      for (const tag of t.mistake_tags || []) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);
  }, [filteredTrades]);

  if (trades.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-10 text-center space-y-2">
        <h2 className="text-lg font-bold">No Journal Data Yet</h2>
        <p className="text-xs text-[var(--text-muted)]">
          Log closed or open trades in the Logbook to generate performance and psychology analytics.
        </p>
      </div>
    );
  }

  const fmtNum = (n: number | null | 'Infinity', suffix = '') => {
    if (n === null) return '-';
    if (n === 'Infinity') return '∞';
    return `${n.toFixed(2)}${suffix}`;
  };

  return (
    <div className="space-y-6">
      {/* Date Range Controls */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            ['today', 'Today'],
            ['7d', 'Last 7D'],
            ['30d', 'Last 30D'],
            ['month', 'This Month'],
            ['year', 'This Year'],
            ['all', 'All Time'],
            ['custom', 'Custom'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                preset === key
                  ? 'bg-red-800 text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1"
            />
            <span>to</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1"
            />
          </div>
        )}
      </div>

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <KpiCard label="Closed Trades" value={String(m.totalClosed)} />
        <KpiCard label="Wins / Losses / BE" value={`${m.wins} / ${m.losses} / ${m.breakevens}`} />
        <KpiCard label="Open Trades" value={String(m.open)} />
        <KpiCard label="Win Rate (W / W+L)" value={fmtNum(m.winRate, '%')} />
        <KpiCard label="Net Realized R" value={`${m.netRealizedR > 0 ? '+' : ''}${m.netRealizedR.toFixed(2)}R`} />
        <KpiCard label="Avg Planned RR" value={fmtNum(m.avgPlannedRR, 'R')} />
        <KpiCard label="Avg Realized RR" value={fmtNum(m.avgRealizedRR, 'R')} />
        <KpiCard label="Profit Factor" value={fmtNum(m.profitFactor)} />
        <KpiCard label="Avg Win / Loss R" value={`${fmtNum(m.avgWinningR, 'R')} / ${fmtNum(m.avgLosingR, 'R')}`} />
        <KpiCard label="Break-Even Rate" value={fmtNum(m.breakEvenRate, '%')} />
      </div>

      {/* Rankings Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <RankCard
          title="Best Asset"
          value={
            m.bestAsset
              ? `${m.bestAsset.name} (${m.bestAsset.netR >= 0 ? '+' : ''}${m.bestAsset.netR.toFixed(2)}R, n=${m.bestAsset.count})`
              : `Not enough trades yet (min ${minSample})`
          }
        />
        <RankCard
          title="Best Session"
          value={
            m.bestSession
              ? `${m.bestSession.name} (${m.bestSession.netR >= 0 ? '+' : ''}${m.bestSession.netR.toFixed(2)}R, n=${m.bestSession.count})`
              : `Not enough trades yet (min ${minSample})`
          }
        />
        <RankCard
          title="Most Traded Asset"
          value={m.mostTradedAsset ? `${m.mostTradedAsset.name} (${m.mostTradedAsset.count})` : '-'}
        />
        <RankCard
          title="Most Traded Session"
          value={m.mostTradedSession ? `${m.mostTradedSession.name} (${m.mostTradedSession.count})` : '-'}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <h3 className="text-sm font-bold mb-3">Cumulative Realized R Curve</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={equityCurve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#272228" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="cumR" stroke="#dc2626" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <h3 className="text-sm font-bold mb-3">Mistake Tag Frequency</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mistakeCounts}>
                <CartesianGrid strokeDasharray="3 3" stroke="#272228" />
                <XAxis dataKey="tag" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#991b1b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Psychology Summary */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div>
          <span className="text-[var(--text-muted)]">Avg Confidence on Wins: </span>
          <strong className="text-emerald-400">{fmtNum(m.avgConfidenceWins, '/10')}</strong>
        </div>
        <div>
          <span className="text-[var(--text-muted)]">Avg Confidence on Losses: </span>
          <strong className="text-red-400">{fmtNum(m.avgConfidenceLosses, '/10')}</strong>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
      <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
      <div className="text-base font-bold mt-1 font-mono">{value}</div>
    </div>
  );
}

function RankCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
      <div className="text-[11px] uppercase tracking-wider text-red-400 font-semibold">{title}</div>
      <div className="text-xs font-medium mt-1">{value}</div>
    </div>
  );
}