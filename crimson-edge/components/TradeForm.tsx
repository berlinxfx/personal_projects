'use client';

import React, { useEffect, useState } from 'react';
import {
  CORE_PAIRS,
  DEFAULT_MISTAKES,
  DIRECTIONS,
  OUTCOMES,
  SESSIONS,
} from '@/lib/validation';
import { CheckCircle2, AlertTriangle, Plus, X } from 'lucide-react';

interface ChecklistItem {
  label: string;
  checked: boolean;
}

export interface TradeFormProps {
  initialData?: any;
  settings?: any;
  onSaved?: (savedTrade: any, pendingFiles: File[]) => void;
  submitLabel?: string;
}

function getLocalDateStr(tz?: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export default function TradeForm({
  initialData,
  settings,
  onSaved,
  submitLabel = 'Save Trade',
}: TradeFormProps) {
  const defaultDate = getLocalDateStr(settings?.timezone);
  const pairList = [
    ...CORE_PAIRS,
    ...(settings?.enable_xauusd ? ['XAU/USD'] : []),
  ];

  const [tradeDate, setTradeDate] = useState(initialData?.trade_date || defaultDate);
  const [asset, setAsset] = useState(
    initialData?.asset || settings?.default_asset || 'EUR/USD'
  );
  const [customAsset, setCustomAsset] = useState('');
  const [session, setSession] = useState(
    initialData?.session || settings?.default_session || 'London'
  );
  const [sessionNote, setSessionNote] = useState(initialData?.session_note || '');
  const [direction, setDirection] = useState<'Buy' | 'Sell'>(initialData?.direction || 'Buy');
  const [outcome, setOutcome] = useState<'Win' | 'Loss' | 'Break-even' | 'Open'>(
    initialData?.outcome || 'Open'
  );
  const [riskPercent, setRiskPercent] = useState<string>(
    initialData?.risk_percent !== undefined ? String(initialData.risk_percent) : '1'
  );
  const [plannedRR, setPlannedRR] = useState<string>(
    initialData?.planned_rr !== null && initialData?.planned_rr !== undefined
      ? String(initialData.planned_rr)
      : ''
  );
  const [actualRR, setActualRR] = useState<string>(
    initialData?.actual_rr !== null && initialData?.actual_rr !== undefined
      ? String(initialData.actual_rr)
      : ''
  );
  const [confidence, setConfidence] = useState<number>(initialData?.confidence || 6);
  const [mistakeTags, setMistakeTags] = useState<string[]>(initialData?.mistake_tags || []);
  const [customMistake, setCustomMistake] = useState('');
  const [learningNotes, setLearningNotes] = useState(initialData?.learning_notes || '');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(() => {
    if (initialData?.checklist_responses?.length) return initialData.checklist_responses;
    const items: string[] = settings?.checklist_items || [];
    return items.map((label) => ({ label, checked: false }));
  });

  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [unusualWarning, setUnusualWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const urls = pendingFiles.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [pendingFiles]);

  const toggleMistake = (tag: string) => {
    setMistakeTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addCustomMistake = () => {
    const t = customMistake.trim();
    if (!t) return;
    if (!mistakeTags.includes(t)) setMistakeTags((prev) => [...prev, t]);
    setCustomMistake('');
  };

  const handleFilesSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const valid = files.filter(
      (f) => ['image/jpeg', 'image/png', 'image/webp'].includes(f.type) && f.size <= 5 * 1024 * 1024
    );
    if (valid.length !== files.length) {
      setError('Some files were skipped: only JPEG, PNG, or WebP up to 5 MB are allowed.');
    }
    setPendingFiles((prev) => [...prev, ...valid]);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent, confirmUnusual = false) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    const finalAsset = customAsset.trim() ? customAsset.trim().toUpperCase() : asset;
    const parsedActual = actualRR === '' ? null : Number(actualRR);
    const parsedPlanned = plannedRR === '' ? null : Number(plannedRR);

    try {
      const endpoint = '/api/trades';
      const method = initialData?.id ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: initialData?.id,
          trade_date: tradeDate,
          asset: finalAsset,
          session,
          session_note: session === 'Other' ? sessionNote : null,
          direction,
          outcome,
          risk_percent: Number(riskPercent),
          planned_rr: parsedPlanned,
          actual_rr: outcome === 'Open' ? null : parsedActual,
          confidence,
          mistake_tags: mistakeTags,
          learning_notes: learningNotes || null,
          checklist_responses: settings?.checklist_enabled !== false ? checklist : [],
          confirm_unusual_rr: confirmUnusual,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data.issues?.fieldErrors?.actual_rr?.[0] || data.error || 'Could not save trade';
        if (String(msg).startsWith('UNUSUAL_RR:')) {
          setUnusualWarning(String(msg).replace('UNUSUAL_RR:', '').trim());
          setSubmitting(false);
          return;
        }
        setError(msg);
        setSubmitting(false);
        return;
      }

      setUnusualWarning(null);
      const savedTrade = data.trade;

      if (pendingFiles.length > 0 && savedTrade?.id) {
        for (const file of pendingFiles) {
          const fd = new FormData();
          fd.append('tradeId', savedTrade.id);
          fd.append('file', file);
          const up = await fetch('/api/screenshots', { method: 'POST', body: fd });
          if (!up.ok) {
            setError('Trade saved, but one or more screenshots failed to upload. Open trade to retry.');
            break;
          }
        }
      }

      setSuccessMsg(initialData?.id ? 'Trade updated.' : 'Trade logged.');
      if (!initialData?.id) {
        setActualRR('');
        setPlannedRR('');
        setLearningNotes('');
        setMistakeTags([]);
        setPendingFiles([]);
        setCustomAsset('');
      }
      if (onSaved) onSaved(savedTrade, pendingFiles);
    } catch {
      setError('Network error saving trade.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => handleSubmit(e, false)}
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-6"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
        <div>
          <h2 className="text-base font-bold">{initialData?.id ? 'Edit Trade' : 'New Trade Entry'}</h2>
          <p className="text-xs text-[var(--text-muted)]">Fast manual execution & review log</p>
        </div>
        {successMsg && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-green-400">
            <CheckCircle2 className="h-4 w-4" /> {successMsg}
          </span>
        )}
      </div>

      {/* Section 1: Trade Identification */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Trade Date</label>
          <input
            type="date"
            value={tradeDate}
            onChange={(e) => setTradeDate(e.target.value)}
            required
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Pair / Asset</label>
          <select
            value={asset}
            onChange={(e) => setAsset(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm"
          >
            {pairList.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Or custom pair (e.g. EUR/AUD)"
            value={customAsset}
            onChange={(e) => setCustomAsset(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Session</label>
          <select
            value={session}
            onChange={(e) => setSession(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm"
          >
            {SESSIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {session === 'Other' && (
            <input
              type="text"
              placeholder="Session note..."
              value={sessionNote}
              onChange={(e) => setSessionNote(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs"
            />
          )}
        </div>

        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Direction & Outcome</label>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as 'Buy' | 'Sell')}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-sm"
            >
              {DIRECTIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as any)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-sm"
            >
              {OUTCOMES.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Section 2: Risk & R-Multiples */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Risk %</label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            max="100"
            required
            value={riskPercent}
            onChange={(e) => setRiskPercent(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Planned RR (R)</label>
          <input
            type="number"
            step="0.05"
            value={plannedRR}
            onChange={(e) => setPlannedRR(e.target.value)}
            placeholder="e.g. 2.5"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Actual Realized RR (R)</label>
          <input
            type="number"
            step="0.05"
            disabled={outcome === 'Open'}
            value={outcome === 'Open' ? '' : actualRR}
            onChange={(e) => setActualRR(e.target.value)}
            placeholder={outcome === 'Open' ? 'Open trade' : 'e.g. 1.8 or -1'}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>
      </div>

      {/* Section 3: Confidence 1-10 */}
      <div>
        <label className="block text-xs text-[var(--text-muted)] mb-2">
          Confidence: <span className="font-bold text-[var(--text-primary)]">{confidence} / 10</span>
        </label>
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setConfidence(n)}
              className={`py-2 rounded-lg text-xs font-semibold border transition ${
                confidence === n
                  ? 'bg-red-800 border-red-600 text-white'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      {/* Section 4: Mistakes & Learning Notes */}
      <div className="space-y-3">
        <label className="block text-xs text-[var(--text-muted)]">Mistake Tags (Optional)</label>
        <div className="flex flex-wrap gap-1.5">
          {DEFAULT_MISTAKES.map((tag) => {
            const active = mistakeTags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleMistake(tag)}
                className={`px-2.5 py-1 rounded-full text-xs border transition ${
                  active
                    ? 'bg-red-950 border-red-700 text-red-200'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
        <div className="flex gap-2 max-w-xs">
          <input
            type="text"
            value={customMistake}
            onChange={(e) => setCustomMistake(e.target.value)}
            placeholder="Custom mistake tag"
            className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={addCustomMistake}
            className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs inline-flex items-center gap-1"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </div>

        <textarea
          rows={3}
          value={learningNotes}
          onChange={(e) => setLearningNotes(e.target.value)}
          placeholder="Setup notes, execution review, emotion check, lessons learned..."
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm"
        />
      </div>

      {/* Section 5: Optional Checklist */}
      {settings?.checklist_enabled !== false && checklist.length > 0 && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Pre-Trade Discipline Checklist
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {checklist.map((item, idx) => (
              <label key={item.label} className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => {
                    const next = [...checklist];
                    next[idx] = { ...item, checked: e.target.checked };
                    setChecklist(next);
                  }}
                  className="accent-red-700"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Section 6: Screenshots */}
      {!initialData?.id && (
        <div className="space-y-2">
          <label className="block text-xs text-[var(--text-muted)]">
            Chart Screenshots (JPEG, PNG, WebP — max 5 MB each)
          </label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFilesSelect}
            className="block text-xs text-[var(--text-muted)] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-red-950 file:text-red-200 hover:file:bg-red-900"
          />
          {previews.length > 0 && (
            <div className="flex flex-wrap gap-3 pt-2">
              {previews.map((src, i) => (
                <div key={src} className="relative h-20 w-28 rounded-lg overflow-hidden border border-[var(--border-subtle)]">
                  <img src={src} alt="Preview" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPendingFiles((p) => p.filter((_, idx) => idx !== i))}
                    className="absolute top-1 right-1 bg-black/75 rounded-full p-0.5 text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {unusualWarning && (
        <div className="rounded-lg border border-amber-700/60 bg-amber-950/30 p-3 flex items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{unusualWarning}</span>
          </div>
          <button
            type="button"
            onClick={(e) => handleSubmit(e as any, true)}
            className="px-3 py-1.5 rounded bg-amber-700 text-white font-semibold shrink-0"
          >
            Confirm Save
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-2.5 rounded-lg bg-red-800 hover:bg-red-700 disabled:opacity-50 text-sm font-semibold text-white transition"
        >
          {submitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}