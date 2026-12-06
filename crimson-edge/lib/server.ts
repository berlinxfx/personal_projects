import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import crypto from 'crypto';

const COOKIE_NAME = 'ce_session';

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function signToken(payload: string): string {
  const secret = process.env.SESSION_SECRET!;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyToken(token?: string): boolean {
  if (!token) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expected = signToken(payload).split('.')[1];
  if (sig.length !== expected.length) return false;
  const validSig = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  if (!validSig) return false;
  const exp = Number(payload);
  return !Number.isNaN(exp) && Date.now() < exp;
}

export async function createSessionCookie() {
  const expiresMs = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  const token = signToken(String(expiresMs));
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  return verifyToken(cookieStore.get(COOKIE_NAME)?.value);
}