'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { DEFAULT_MISTAKES, OUTCOMES, SESSIONS } from '@/lib/validation';
import { Image as ImageIcon, Trash2, Search, RotateCcw } from 'lucide-react';

export default function TradeHistory({ refreshKey = 0 }: { refreshKey?: number }) {
  const [trades, setTrades] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [session, setSession] = useState('ALL');
  const [outcome, setOutcome] = useState('ALL');
  const [direction, setDirection] = useState('ALL');
  const [mistake, setMistake] = useState('ALL');
  const [sortBy, setSortBy] = useState('trade_date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const pageSize = 15;

  const fetchTrades = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      sortBy,
      sortDir,
    });
    if (search.trim()) params.set('search', search.trim());
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    if (session !== 'ALL') params.set('session', session);
    if (outcome !== 'ALL') params.set('outcome', outcome);
    if (direction !== 'ALL') params.set('direction', direction);
    if (mistake !== 'ALL') params.set('mistake', mistake);

    const res = await fetch(`/api/trades?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setTrades(data.trades || []);
      setTotal(data.total || 0);
    }
    setLoading(false);
  }, [page, sortBy, sortDir, search, fromDate, toDate, session, outcome, direction, mistake]);

  useEffect(() => {
    fetchTrades();
  }, [fetchTrades, refreshKey]);

  const resetFilters = () => {
    setSearch('');
    setFromDate('');
    setToDate('');
    setSession('ALL');
    setOutcome('ALL');
    setDirection('ALL');
    setMistake('ALL');
    setPage(1);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this trade and all its screenshots permanently?')) return;
    await fetch(`/api/trades?id=${id}`, { method: 'DELETE' });
    fetchTrades();
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold">Trade History ({total})</h2>
          <p className="text-xs text-[var(--text-muted)]">Click any row to inspect details, edit, or manage screenshots</p>
        </div>
        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:opacity-90"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
        </button>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="relative lg:col-span-2">
          <Search className="h-3.5 w-3.5 absolute left-3 top-3 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search pair or notes..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs"
          />
        </div>

        <input
          type="date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
        />

        <input
          type="date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
        />

        <select
          value={outcome}
          onChange={(e) => {
            setOutcome(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
        >
          <option value="ALL">All Outcomes</option>
          {OUTCOMES.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>

        <select
          value={session}
          onChange={(e) => {
            setSession(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
        >
          <option value="ALL">All Sessions</option>
          {SESSIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2.5 text-xs">
        <select
          value={direction}
          onChange={(e) => setDirection(e.target.value)}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
        >
          <option value="ALL">Buy & Sell</option>
          <option value="Buy">Buy only</option>
          <option value="Sell">Sell only</option>
        </select>

        <select
          value={mistake}
          onChange={(e) => setMistake(e.target.value)}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
        >
          <option value="ALL">All Mistake Tags</option>
          {DEFAULT_MISTAKES.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <select
          value={`${sortBy}:${sortDir}`}
          onChange={(e) => {
            const [col, dir] = e.target.value.split(':');
            setSortBy(col);
            setSortDir(dir as 'asc' | 'desc');
          }}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
        >
          <option value="trade_date:desc">Date (Newest)</option>
          <option value="trade_date:asc">Date (Oldest)</option>
          <option value="actual_rr:desc">Realized R (High → Low)</option>
          <option value="actual_rr:asc">Realized R (Low → High)</option>
          <option value="confidence:desc">Confidence (10 → 1)</option>
          <option value="asset:asc">Asset (A → Z)</option>
        </select>
      </div>

      {loading ? (
        <div className="py-10 text-center text-xs text-[var(--text-muted)]">Loading trades...</div>
      ) : trades.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <p className="text-sm font-medium">No trades match the current criteria.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-3 py-1.5 rounded-lg bg-red-900 text-white text-xs"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase">
                  <th className="py-2.5 px-2">Date</th>
                  <th className="py-2.5 px-2">Asset</th>
                  <th className="py-2.5 px-2">Session</th>
                  <th className="py-2.5 px-2">Dir</th>
                  <th className="py-2.5 px-2">Outcome</th>
                  <th className="py-2.5 px-2">Risk %</th>
                  <th className="py-2.5 px-2">Plan RR</th>
                  <th className="py-2.5 px-2">Realized R</th>
                  <th className="py-2.5 px-2">Conf</th>
                  <th className="py-2.5 px-2">Shots</th>
                  <th className="py-2.5 px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {trades.map((t) => {
                  const rVal = typeof t.actual_rr === 'number' ? t.actual_rr : null;
                  return (
                    <tr key={t.id} className="hover:bg-[var(--bg-elevated)]/60">
                      <td className="py-2.5 px-2 font-mono">{t.trade_date}</td>
                      <td className="py-2.5 px-2 font-semibold">
                        <Link href={`/trades/${t.id}`} className="hover:text-red-400">
                          {t.asset}
                        </Link>
                      </td>
                      <td className="py-2.5 px-2">{t.session}</td>
                      <td className="py-2.5 px-2">{t.direction}</td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            t.outcome === 'Win'
                              ? 'bg-emerald-950 text-emerald-300'
                              : t.outcome === 'Loss'
                              ? 'bg-red-950 text-red-300'
                              : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {t.outcome}
                        </span>
                      </td>
                      <td className="py-2.5 px-2">{t.risk_percent}%</td>
                      <td className="py-2.5 px-2">{t.planned_rr ?? '-'}</td>
                      <td
                        className={`py-2.5 px-2 font-mono font-semibold ${
                          rVal === null
                            ? ''
                            : rVal > 0
                            ? 'text-emerald-400'
                            : rVal < 0
                            ? 'text-red-400'
                            : ''
                        }`}
                      >
                        {rVal !== null ? `${rVal > 0 ? '+' : ''}${rVal}R` : '-'}
                      </td>
                      <td className="py-2.5 px-2">{t.confidence}/10</td>
                      <td className="py-2.5 px-2">
                        {t.screenshot_count > 0 && (
                          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                            <ImageIcon className="h-3.5 w-3.5" /> {t.screenshot_count}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right space-x-2">
                        <Link
                          href={`/trades/${t.id}`}
                          className="text-red-400 hover:underline font-medium"
                        >
                          View/Edit
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDelete(t.id)}
                          aria-label="Delete trade"
                          className="text-[var(--text-muted)] hover:text-red-400 align-middle"
                        >
                          <Trash2 className="h-3.5 w-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {trades.map((t) => (
              <Link
                key={t.id}
                href={`/trades/${t.id}`}
                className="block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{t.asset}</span>
                  <span className="text-xs font-mono text-[var(--text-muted)]">{t.trade_date}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span>
                    {t.direction} · {t.session} · {t.outcome}
                  </span>
                  <span className="font-mono font-semibold">
                    {typeof t.actual_rr === 'number'
                      ? `${t.actual_rr > 0 ? '+' : ''}${t.actual_rr}R`
                      : '-'}
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between pt-2 text-xs text-[var(--text-muted)]">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 rounded border border-[var(--border-subtle)] disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded border border-[var(--border-subtle)] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}