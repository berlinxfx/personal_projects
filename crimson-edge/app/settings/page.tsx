'use client';

import React, { useEffect, useState } from 'react';
import { SESSIONS, CORE_PAIRS } from '@/lib/validation';

export default function SettingsPage() {
  const [settings, setSettings] = useState<any>(null);
  const [storageBytes, setStorageBytes] = useState(0);
  const [savedNotice, setSavedNotice] = useState('');
  const [wipePhrase, setWipePhrase] = useState('');

  useEffect(() => {
    fetch('/api/goals')
      .then((r) => r.json())
      .then((d) => {
        setSettings(d.settings);
        setStorageBytes(d.storageBytes || 0);
      });
  }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice('');
    const res = await fetch('/api/goals', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'settings', ...settings }),
    });
    if (res.ok) {
      if (settings.theme) {
        document.documentElement.setAttribute('data-theme', settings.theme);
      }
      setSavedNotice('Preferences saved.');
    }
  };

  const handleWipe = async () => {
    if (wipePhrase !== 'DELETE ALL JOURNAL DATA') return;
    await fetch('/api/goals', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'wipe_all', confirm: wipePhrase }),
    });
    setWipePhrase('');
    setSavedNotice('All journal trades and screenshots wiped.');
  };

  if (!settings) return <div className="text-xs text-[var(--text-muted)]">Loading settings...</div>;

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Appearance, defaults, instrument toggles, and data management.
        </p>
      </div>

      <form
        onSubmit={saveSettings}
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4 text-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[var(--text-muted)] mb-1">Theme</label>
            <select
              value={settings.theme}
              onChange={(e) => setSettings({ ...settings, theme: e.target.value })}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            >
              <option value="dark-crimson">Dark Crimson (Default)</option>
              <option value="light">Light</option>
            </select>
          </div>

          <div>
            <label className="block text-[var(--text-muted)] mb-1">Timezone</label>
            <input
              type="text"
              value={settings.timezone}
              onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-[var(--text-muted)] mb-1">Default Session</label>
            <select
              value={settings.default_session}
              onChange={(e) => setSettings({ ...settings, default_session: e.target.value })}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            >
              {SESSIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[var(--text-muted)] mb-1">Default Pair</label>
            <select
              value={settings.default_asset || 'EUR/USD'}
              onChange={(e) => setSettings({ ...settings, default_asset: e.target.value })}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            >
              {CORE_PAIRS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[var(--text-muted)] mb-1">Min Sample Size (Best Rankings)</label>
            <input
              type="number"
              min="1"
              value={settings.min_sample_threshold}
              onChange={(e) =>
                setSettings({ ...settings, min_sample_threshold: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(settings.enable_xauusd)}
            onChange={(e) => setSettings({ ...settings, enable_xauusd: e.target.checked })}
            className="accent-red-700"
          />
          <span>Enable XAU/USD in Forex pair selector</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(settings.checklist_enabled)}
            onChange={(e) => setSettings({ ...settings, checklist_enabled: e.target.checked })}
            className="accent-red-700"
          />
          <span>Enable pre-trade discipline checklist</span>
        </label>

        <div className="flex items-center justify-between pt-2">
          <span className="text-emerald-400">{savedNotice}</span>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-red-800 hover:bg-red-700 text-white font-semibold"
          >
            Save Preferences
          </button>
        </div>
      </form>

      {/* Danger Zone */}
      <div className="rounded-xl border border-red-900/60 bg-[var(--bg-card)] p-5 space-y-3 text-xs">
        <h2 className="font-bold text-red-400 uppercase tracking-wider">Data & Storage</h2>
        <p className="text-[var(--text-muted)]">
          Screenshot storage used: <strong>{(storageBytes / (1024 * 1024)).toFixed(2)} MB</strong>
        </p>
        <p className="text-[var(--text-muted)]">
          To delete all trades and screenshots permanently, type{' '}
          <code className="text-red-300">DELETE ALL JOURNAL DATA</code> below:
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            value={wipePhrase}
            onChange={(e) => setWipePhrase(e.target.value)}
            placeholder="DELETE ALL JOURNAL DATA"
            className="flex-1 rounded-lg border border-red-900/60 bg-[var(--bg-elevated)] px-3 py-2"
          />
          <button
            type="button"
            onClick={handleWipe}
            disabled={wipePhrase !== 'DELETE ALL JOURNAL DATA'}
            className="px-4 py-2 rounded-lg bg-red-950 border border-red-700 text-red-200 font-semibold disabled:opacity-40"
          >
            Wipe All
          </button>
        </div>
      </div>
    </div>
  );
}