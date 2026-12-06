import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, isAuthenticated } from '@/lib/server';
import { tradeSchema } from '@/lib/validation';

export async function GET(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');

  if (id) {
    const { data: trade, error } = await supabase.from('trades').select('*').eq('id', id).single();
    if (error) return NextResponse.json({ error: 'Trade not found' }, { status: 404 });

    const { data: shots } = await supabase
      .from('trade_screenshots')
      .select('*')
      .eq('trade_id', id)
      .order('created_at', { ascending: true });

    const signed = await Promise.all(
      (shots || []).map(async (s) => {
        const { data } = await supabase.storage
          .from('trade-screenshots')
          .createSignedUrl(s.storage_path, 300);
        return { ...s, signedUrl: data?.signedUrl || null };
      })
    );

    return NextResponse.json({ trade, screenshots: signed });
  }

  const search = (searchParams.get('search') || '').trim();
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
  const session = searchParams.get('session') || '';
  const outcome = searchParams.get('outcome') || '';
  const direction = searchParams.get('direction') || '';
  const mistake = searchParams.get('mistake') || '';
  const minConf = Number(searchParams.get('minConf') || '1');
  const maxConf = Number(searchParams.get('maxConf') || '10');
  const sortBy = searchParams.get('sortBy') || 'trade_date';
  const sortDir = searchParams.get('sortDir') === 'asc' ? true : false;
  const page = Math.max(1, Number(searchParams.get('page') || '1'));
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get('pageSize') || '20')));

  const allowedSort = new Set(['trade_date', 'asset', 'confidence', 'actual_rr', 'created_at']);
  const orderCol = allowedSort.has(sortBy) ? sortBy : 'trade_date';

  let query = supabase.from('trades').select('*', { count: 'exact' });

  if (from) query = query.gte('trade_date', from);
  if (to) query = query.lte('trade_date', to);
  if (session && session !== 'ALL') query = query.eq('session', session);
  if (outcome && outcome !== 'ALL') query = query.eq('outcome', outcome);
  if (direction && direction !== 'ALL') query = query.eq('direction', direction);
  if (mistake && mistake !== 'ALL') query = query.contains('mistake_tags', [mistake]);
  if (!Number.isNaN(minConf)) query = query.gte('confidence', minConf);
  if (!Number.isNaN(maxConf)) query = query.lte('confidence', maxConf);
  if (search) {
    query = query.or(`asset.ilike.%${search}%,learning_notes.ilike.%${search}%`);
  }

  query = query.order(orderCol, { ascending: sortDir });
  const offset = (page - 1) * pageSize;
  query = query.range(offset, offset + pageSize - 1);

  const { data: trades, count, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const ids = (trades || []).map((t) => t.id);
  const countsMap = new Map<string, number>();
  if (ids.length > 0) {
    const { data: shotRows } = await supabase
      .from('trade_screenshots')
      .select('trade_id')
      .in('trade_id', ids);
    for (const r of shotRows || []) {
      countsMap.set(r.trade_id, (countsMap.get(r.trade_id) || 0) + 1);
    }
  }

  const enriched = (trades || []).map((t) => ({
    ...t,
    screenshot_count: countsMap.get(t.id) || 0,
  }));

  return NextResponse.json({ trades: enriched, total: count || 0, page, pageSize });
}

export async function POST(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = tradeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { confirm_unusual_rr: _ignore, ...payload } = parsed.data;
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.from('trades').insert(payload).select().single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ trade: data }, { status: 201 });
}

export async function PUT(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body?.id) return NextResponse.json({ error: 'Missing trade id' }, { status: 400 });

  const parsed = tradeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { confirm_unusual_rr: _ignore, ...payload } = parsed.data;
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('trades')
    .update(payload)
    .eq('id', body.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ trade: data });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const { data: shots } = await supabase
    .from('trade_screenshots')
    .select('storage_path')
    .eq('trade_id', id);

  if (shots && shots.length > 0) {
    await supabase.storage
      .from('trade-screenshots')
      .remove(shots.map((s) => s.storage_path));
  }

  const { error } = await supabase.from('trades').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: true });
}