'use client';

import React, { useState } from 'react';
import { computeMetrics } from '@/lib/analytics';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Download, FileText } from 'lucide-react';

export default function ReportsPage() {
  const [fromDate, setFromDate] = useState(new Date().toISOString().slice(0, 8) + '01');
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const downloadCsv = (all = false) => {
    const q = all
      ? '?all=1'
      : `?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`;
    window.location.href = `/api/export${q}`;
  };

  const generatePdf = async () => {
    setGeneratingPdf(true);
    try {
      const res = await fetch('/api/goals');
      const data = await res.json();
      const trades = (data.trades || []).filter(
        (t: any) => (!fromDate || t.trade_date >= fromDate) && (!toDate || t.trade_date <= toDate)
      );
      const m = computeMetrics(trades);

      const doc = new jsPDF();
      doc.setFillColor(18, 18, 22);
      doc.rect(0, 0, 210, 28, 'F');
      doc.setTextColor(220, 38, 38);
      doc.setFontSize(16);
      doc.text('CRIMSON EDGE — Trading Performance Report', 14, 15);
      doc.setTextColor(200, 200, 200);
      doc.setFontSize(9);
      doc.text(
        `Range: ${fromDate || 'Start'} to ${toDate || 'End'}  |  Generated: ${new Date().toISOString().slice(0, 10)}`,
        14,
        22
      );

      doc.setTextColor(20, 20, 20);
      doc.setFontSize(11);
      doc.text(
        `Closed: ${m.totalClosed}  |  Win Rate: ${m.winRate !== null ? m.winRate.toFixed(1) + '%' : '-'}  |  Net Realized R: ${m.netRealizedR.toFixed(2)}R  |  Profit Factor: ${m.profitFactor === 'Infinity' ? '∞' : m.profitFactor !== null ? m.profitFactor.toFixed(2) : '-'}`,
        14,
        38
      );

      autoTable(doc, {
        startY: 45,
        head: [['Date', 'Asset', 'Session', 'Dir', 'Outcome', 'Risk %', 'Plan RR', 'Realized R', 'Conf']],
        body: trades.map((t: any) => [
          t.trade_date,
          t.asset,
          t.session,
          t.direction,
          t.outcome,
          `${t.risk_percent}%`,
          t.planned_rr ?? '-',
          t.actual_rr ?? '-',
          `${t.confidence}/10`,
        ]),
        headStyles: { fillColor: [153, 27, 27] },
        styles: { fontSize: 8 },
      });

      doc.save(`crimson-edge-report-${fromDate || 'start'}-to-${toDate || 'end'}.pdf`);
    } finally {
      setGeneratingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Custom Reports & Exports</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Export full matching records as formula-safe CSV or a formatted PDF summary.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1">Start Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1">End Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => downloadCsv(false)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-800 hover:bg-red-700 text-white text-xs font-semibold"
          >
            <Download className="h-4 w-4" /> Export Range CSV
          </button>
          <button
            type="button"
            onClick={() => downloadCsv(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold"
          >
            <Download className="h-4 w-4" /> Export All Trades CSV
          </button>
          <button
            type="button"
            disabled={generatingPdf}
            onClick={generatePdf}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold"
          >
            <FileText className="h-4 w-4" /> {generatingPdf ? 'Building PDF...' : 'Download PDF Report'}
          </button>
        </div>
      </div>
    </div>
  );
}