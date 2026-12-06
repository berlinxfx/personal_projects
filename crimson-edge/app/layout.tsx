import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'CRIMSON EDGE — Trading Journal',
  description: 'Private Forex trading logbook, analytics, goals, and reporting.',
};

const themeInitScript = `
  try {
    var t = localStorage.getItem('ce_theme') || 'dark-crimson';
    document.documentElement.setAttribute('data-theme', t);
    if (t === 'dark-crimson') document.documentElement.classList.add('dark');
  } catch (e) {}
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen antialiased selection:bg-red-800 selection:text-white">
        {children}
      </body>
    </html>
  );
}