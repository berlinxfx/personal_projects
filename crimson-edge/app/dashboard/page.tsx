'use client';

import React, { useEffect, useState } from 'react';
import DashboardView from '@/components/DashboardView';

export default function DashboardPage() {
  const [trades, setTrades] = useState<any[]>([]);
  const [minSample, setMinSample] = useState(5);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/goals')
      .then((r) => r.json())
      .then((d) => {
        setTrades(d.trades || []);
        if (d.settings?.min_sample_threshold) setMinSample(d.settings.min_sample_threshold);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Performance Dashboard</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Metrics computed strictly from saved journal records.
        </p>
      </div>
      {loading ? <p className="text-xs text-[var(--text-muted)]">Loading analytics...</p> : <DashboardView trades={trades} minSample={minSample} />}
    </div>
  );
}