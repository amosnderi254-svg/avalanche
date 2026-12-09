export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';
import { checkAdminPin } from '@/lib/admin-auth';
import { getClientIp } from '@/lib/rate-limit';
import { checkPhone } from '@/lib/sourcing/phone';
import { loadKnownSets, relate } from '@/lib/sourcing/dedupe';

// ── GET /api/admin/sourcing/prospects?status= ────────────────────────────────
export async function GET(req: NextRequest) {
  const auth = checkAdminPin(req.headers, getClientIp(req));
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });

  const status = new URL(req.url).searchParams.get('status');
  const supabase = createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q: any = supabase.from('lead_prospects').select('*').order('fit_score', { ascending: false }).limit(500);
  if (status && status !== 'all') q = q.eq('status', status);

  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ prospects: data ?? [] });
}

// ── POST /api/admin/sourcing/prospects  -- shortlist a search result (or a manual entry)
export async function POST(req: NextRequest) {
  const auth = checkAdminPin(req.headers, getClientIp(req));
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const name = String(b.name || '').trim().slice(0, 160);
  if (!name) return NextResponse.json({ error: 'name is required' }, { status: 400 });

  // Re-verify the phone server-side; never trust client-supplied classification.
  const phone = checkPhone(String(b.phone_raw || b.phone_e164 || ''));
  const placeId = b.place_id ? String(b.place_id).slice(0, 255) : null;

  const known = await loadKnownSets();
  const rel = relate(known, placeId || '', phone.e164);
  if (rel.kind === 'do_not_contact') return NextResponse.json({ error: 'On your do-not-contact list' }, { status: 409 });
  if (rel.kind === 'shop')     return NextResponse.json({ error: 'Already a MyTinyverse shop' }, { status: 409 });
  if (rel.kind === 'lead')     return NextResponse.json({ error: 'Already in your Leads' }, { status: 409 });
  if (rel.kind === 'prospect') return NextResponse.json({ error: 'Already shortlisted' }, { status: 409 });

  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const { data, error } = await createAdminClient()
    .from('lead_prospects')
    .insert({
      place_id: placeId,
      name,
      address: b.address ? String(b.address).slice(0, 300) : null,
      area: b.area ? String(b.area).slice(0, 120) : null,
      phone_e164: phone.e164,
      phone_raw: phone.raw,
      phone_type: phone.type,
      website: b.website ? String(b.website).slice(0, 300) : null,
      maps_url: b.maps_url ? String(b.maps_url).slice(0, 500) : null,
      lat: num(b.lat), lng: num(b.lng),
      rating: num(b.rating),
      review_count: num(b.review_count),
      business_status: b.business_status ? String(b.business_status).slice(0, 40) : null,
      fit_score: Math.max(0, Math.min(100, Math.round(num(b.fit_score) ?? 0))),
      fit_reasons: Array.isArray(b.fit_reasons) ? b.fit_reasons.slice(0, 12).map(x => String(x).slice(0, 80)) : [],
      status: 'shortlisted',
      notes: b.notes ? String(b.notes).slice(0, 1000) : null,
    })
    .select()
    .single();

  if (error) {
    // 23505 = unique violation on place_id (race with another click)
    if (error.code === '23505') return NextResponse.json({ error: 'Already shortlisted' }, { status: 409 });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ prospect: data }, { status: 201 });
}
