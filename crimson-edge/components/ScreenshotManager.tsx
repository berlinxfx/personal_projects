'use client';

import React, { useState } from 'react';
import { Trash2, Upload, Maximize2, X } from 'lucide-react';

export default function ScreenshotManager({
  tradeId,
  screenshots,
  onChange,
}: {
  tradeId: string;
  screenshots: any[];
  onChange: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);
    setUploading(true);

    for (const file of files) {
      const fd = new FormData();
      fd.append('tradeId', tradeId);
      fd.append('file', file);
      const res = await fetch('/api/screenshots', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Upload failed');
        break;
      }
    }

    setUploading(false);
    e.target.value = '';
    onChange();
  };

  const handleRemove = async (id: string) => {
    await fetch(`/api/screenshots?id=${id}`, { method: 'DELETE' });
    onChange();
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold">Chart Screenshots ({screenshots.length})</h3>
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-900 hover:bg-red-800 text-white text-xs font-medium cursor-pointer">
          <Upload className="h-3.5 w-3.5" />
          <span>{uploading ? 'Uploading...' : 'Add Screenshots'}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={uploading}
            onChange={handleUpload}
            className="hidden"
          />
        </label>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {screenshots.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">No screenshots attached to this trade.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {screenshots.map((s) => (
            <div
              key={s.id}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] overflow-hidden"
            >
              <div className="relative h-44 bg-black">
                {s.signedUrl ? (
                  <img
                    src={s.signedUrl}
                    alt={s.original_filename}
                    loading="lazy"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                    Preview unavailable
                  </div>
                )}
              </div>
              <div className="p-2.5 flex items-center justify-between text-xs">
                <span className="truncate max-w-[160px]">{s.original_filename}</span>
                <div className="flex items-center gap-2">
                  {s.signedUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(s.signedUrl)}
                      aria-label="Open full size"
                      className="text-[var(--text-muted)] hover:text-white"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemove(s.id)}
                    aria-label="Delete screenshot"
                    className="text-[var(--text-muted)] hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-zinc-900 text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full screenshot"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[95vw] object-contain rounded-lg"
          />
        </div>
      )}
    </div>
  );
}