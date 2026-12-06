import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, isAuthenticated } from '@/lib/server';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const formData = await req.formData().catch(() => null);
  const tradeId = formData?.get('tradeId');
  const file = formData?.get('file');

  if (typeof tradeId !== 'string' || !(file instanceof File)) {
    return NextResponse.json({ error: 'Missing tradeId or file' }, { status: 400 });
  }

  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: 'Only JPEG, PNG, and WebP allowed' }, { status: 400 });
  }

  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'File must be 5 MB or smaller' }, { status: 400 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${tradeId}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const supabase = getSupabaseAdmin();
  const { error: uploadErr } = await supabase.storage
    .from('trade-screenshots')
    .upload(storagePath, buffer, { contentType: file.type, upsert: false });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 500 });
  }

  const { data: record, error: dbErr } = await supabase
    .from('trade_screenshots')
    .insert({
      trade_id: tradeId,
      storage_path: storagePath,
      original_filename: safeName,
      mime_type: file.type,
      file_size_bytes: file.size,
    })
    .select()
    .single();

  if (dbErr) {
    await supabase.storage.from('trade-screenshots').remove([storagePath]);
    return NextResponse.json({ error: dbErr.message }, { status: 500 });
  }

  const { data: signed } = await supabase.storage
    .from('trade-screenshots')
    .createSignedUrl(storagePath, 300);

  return NextResponse.json({ screenshot: { ...record, signedUrl: signed?.signedUrl || null } }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing screenshot id' }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const { data: shot } = await supabase
    .from('trade_screenshots')
    .select('id, storage_path')
    .eq('id', id)
    .single();

  if (!shot) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await supabase.storage.from('trade-screenshots').remove([shot.storage_path]);
  await supabase.from('trade_screenshots').delete().eq('id', id);

  return NextResponse.json({ deleted: true });
}