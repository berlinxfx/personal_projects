'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Access denied');
        setLoading(false);
        return;
      }
      router.push('/');
      router.refresh();
    } catch {
      setError('Network error while authenticating');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#09090b] text-[#f4f4f6]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-xl border border-[#272228] bg-[#121216] p-6 space-y-5 shadow-xl"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-red-500">
            <Lock className="h-3.5 w-3.5" /> Private Access
          </div>
          <h1 className="text-xl font-bold">CRIMSON EDGE</h1>
          <p className="text-xs text-[#9a949e]">Enter your journal access key to continue.</p>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#9a949e]">Access Password</label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
            className="w-full rounded-lg border border-[#272228] bg-[#1a181d] px-3 py-2.5 text-sm focus:outline-none focus:border-red-700"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-red-800 hover:bg-red-700 disabled:opacity-50 py-2.5 text-sm font-semibold text-white transition"
        >
          {loading ? 'Verifying...' : 'Unlock Journal'}
        </button>
      </form>
    </div>
  );
}