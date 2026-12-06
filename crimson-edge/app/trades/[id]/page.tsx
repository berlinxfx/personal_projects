'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import TradeForm from '@/components/TradeForm';
import ScreenshotManager from '@/components/ScreenshotManager';
import { ArrowLeft, Trash2 } from 'lucide-react';

export default function TradeDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id;

  const [trade, setTrade] = useState<any>(null);
  const [screenshots, setScreenshots] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTrade = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const res = await fetch(`/api/trades?id=${id}`);
    if (res.ok) {
      const d = await res.json();
      setTrade(d.trade);
      setScreenshots(d.screenshots || []);
    } else {
      setTrade(null);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    loadTrade();
  }, [loadTrade]);

  const handleDelete = async () => {
    if (!id || !window.confirm('Delete this trade permanently?')) return;
    await fetch(`/api/trades?id=${id}`, { method: 'DELETE' });
    router.push('/');
  };

  if (loading) return <div className="text-xs text-[var(--text-muted)]">Loading trade...</div>;
  if (!trade) return <div className="text-sm">Trade not found.</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Logbook
        </Link>
        <button
          type="button"
          onClick={handleDelete}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950 border border-red-800 text-red-200 text-xs"
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete Trade
        </button>
      </div>

      <TradeForm initialData={trade} submitLabel="Update Trade" onSaved={loadTrade} />

      <ScreenshotManager tradeId={trade.id} screenshots={screenshots} onChange={loadTrade} />
    </div>
  );
}