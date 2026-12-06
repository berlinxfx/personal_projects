import { NextRequest, NextResponse } from 'next/server';
import { createSessionCookie } from '@/lib/server';
import { cookies } from 'next/headers';

const attempts = new Map<string, { count: number; resetAt: number }>();

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') || 'local';
  const now = Date.now();
  const entry = attempts.get(ip);

  if (entry && entry.resetAt > now && entry.count >= 8) {
    return NextResponse.json({ error: 'Too many attempts. Try again shortly.' }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const expected = process.env.JOURNAL_ACCESS_PASSWORD?.trim();

  if (!expected || typeof body.password !== 'string' || body.password !== expected) {
    attempts.set(ip, {
      count: entry && entry.resetAt > now ? entry.count + 1 : 1,
      resetAt: entry && entry.resetAt > now ? entry.resetAt : now + 15 * 60 * 1000,
    });
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
  }

  attempts.delete(ip);
  await createSessionCookie();
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const store = await cookies();
  store.delete('ce_session');
  return NextResponse.json({ ok: true });
}
