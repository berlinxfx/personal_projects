'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  LayoutDashboard,
  Target,
  Settings,
  FileSpreadsheet,
  LogOut,
  Sun,
  Moon,
  ShieldAlert,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Logbook', icon: BookOpen },
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/goals', label: 'Goals', icon: Target },
  { href: '/reports', label: 'Reports', icon: FileSpreadsheet },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export default function NavShell({
  children,
  initialTheme = 'dark-crimson',
}: {
  children: React.ReactNode;
  initialTheme?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState(initialTheme);

  const toggleTheme = async () => {
    const next = theme === 'dark-crimson' ? 'light' : 'dark-crimson';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    await fetch('/api/goals', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'settings', theme: next }),
    }).catch(() => {});
  };

  const handleLogout = async () => {
    await fetch('/api/auth', { method: 'DELETE' });
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2 pt-1">
            <div className="h-8 w-8 rounded-lg bg-red-950 border border-red-800/60 flex items-center justify-center text-red-400">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-wider uppercase">CRIMSON EDGE</div>
              <div className="text-[11px] text-[var(--text-muted)]">Private FX Journal</div>
            </div>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                    active
                      ? 'bg-red-950/70 text-red-200 border border-red-800/50'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium bg-[var(--bg-elevated)] hover:opacity-90 border border-[var(--border-subtle)]"
          >
            <span>{theme === 'dark-crimson' ? 'Dark Crimson' : 'Light Mode'}</span>
            {theme === 'dark-crimson' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[var(--text-muted)] hover:text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Lock Journal</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] sticky top-0 z-30">
        <span className="text-sm font-bold tracking-wider uppercase text-red-500">CRIMSON EDGE</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
          >
            {theme === 'dark-crimson' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Lock journal"
            className="p-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-red-400"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-7 pb-24 md:pb-8 max-w-7xl w-full mx-auto">{children}</main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-card)] py-2">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
                active ? 'text-red-400' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}