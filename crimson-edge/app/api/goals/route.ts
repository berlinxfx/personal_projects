import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, isAuthenticated } from '@/lib/server';

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const [{ data: goals }, { data: settings }, { data: trades }, { data: shots }] = await Promise.all([
    supabase.from('goals').select('*').order('created_at', { ascending: false }),
    supabase.from('settings').select('*').eq('id', 1).single(),
    supabase.from('trades').select('*').order('trade_date', { ascending: true }),
    supabase.from('trade_screenshots').select('file_size_bytes'),
  ]);

  const storageBytes = (shots || []).reduce((acc, s) => acc + (s.file_size_bytes || 0), 0);

  return NextResponse.json({
    goals: goals || [],
    settings: settings || null,
    trades: trades || [],
    storageBytes,
  });
}

export async function POST(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body?.name || !body?.metric_type || body?.target_value === undefined) {
    return NextResponse.json({ error: 'Invalid goal payload' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('goals')
    .insert({
      name: String(body.name).trim(),
      metric_type: body.metric_type,
      target_value: Number(body.target_value),
      start_date: body.start_date,
      end_date: body.end_date,
      notes: body.notes || null,
      status: body.status || 'In progress',
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ goal: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const supabase = getSupabaseAdmin();

  if (body?.kind === 'settings') {
    const { kind: _k, ...fields } = body;
    const { data, error } = await supabase
      .from('settings')
      .update(fields)
      .eq('id', 1)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ settings: data });
  }

  if (body?.kind === 'wipe_all' && body?.confirm === 'DELETE ALL JOURNAL DATA') {
    const { data: shots } = await supabase.from('trade_screenshots').select('storage_path');
    if (shots && shots.length > 0) {
      await supabase.storage.from('trade-screenshots').remove(shots.map((s) => s.storage_path));
    }
    await supabase.from('trades').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    return NextResponse.json({ wiped: true });
  }

  if (!body?.id) return NextResponse.json({ error: 'Missing goal id' }, { status: 400 });
  const { id, ...updates } = body;
  const { data, error } = await supabase.from('goals').update(updates).eq('id', id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ goal: data });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('goals').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: true });
}