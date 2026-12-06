import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, isAuthenticated } from '@/lib/server';
import { sanitizeCsvCell } from '@/lib/validation';

export async function GET(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
  const all = searchParams.get('all') === '1';

  const supabase = getSupabaseAdmin();
  let query = supabase.from('trades').select('*').order('trade_date', { ascending: true });

  if (!all) {
    if (from) query = query.gte('trade_date', from);
    if (to) query = query.lte('trade_date', to);
  }

  const { data: trades, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const ids = (trades || []).map((t) => t.id);
  const shotMap = new Map<string, number>();
  if (ids.length > 0) {
    const { data: shots } = await supabase
      .from('trade_screenshots')
      .select('trade_id')
      .in('trade_id', ids);
    for (const s of shots || []) {
      shotMap.set(s.trade_id, (shotMap.get(s.trade_id) || 0) + 1);
    }
  }

  const headers = [
    'Trade ID',
    'Date',
    'Asset',
    'Session',
    'Direction',
    'Outcome',
    'Risk %',
    'Planned RR',
    'Actual Realized RR',
    'Confidence',
    'Mistake Tags',
    'Learning Notes',
    'Screenshot Count',
    'Created At',
    'Updated At',
  ];

  const rows = (trades || []).map((t) => [
    t.id,
    t.trade_date,
    t.asset,
    t.session,
    t.direction,
    t.outcome,
    t.risk_percent,
    t.planned_rr ?? '',
    t.actual_rr ?? '',
    t.confidence,
    t.mistake_tags || [],
    t.learning_notes ?? '',
    shotMap.get(t.id) || 0,
    t.created_at,
    t.updated_at,
  ]);

  const csvContent = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((r) => r.map(sanitizeCsvCell).join(',')),
  ].join('\n');

  const label = all ? 'all-trades' : `${from || 'start'}_to_${to || 'end'}`;
  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="crimson-edge-${label}.csv"`,
    },
  });
}