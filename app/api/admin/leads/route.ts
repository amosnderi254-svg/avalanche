export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';
import { checkAdminPin } from '@/lib/admin-auth';
import { getClientIp } from '@/lib/rate-limit';

// ── GET /api/admin/leads  -- list leads, optional ?status= ?icp= filter ───────
export async function GET(req: NextRequest) {
  const authResult = checkAdminPin(req.headers, getClientIp(req));
  if (!authResult.ok) return NextResponse.json({ error: authResult.message }, { status: authResult.status });

  const url = new URL(req.url);
  const status = url.searchParams.get('status');
  const icp    = url.searchParams.get('icp');

  const supabase = createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query: any = supabase
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false });

  if (status && status !== 'all') query = query.eq('status', status);
  if (icp    && icp    !== 'all') query = query.eq('icp_type', icp);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ leads: data ?? [] });
}

// ── POST /api/admin/leads  -- create a new lead ───────────────────────────────
export async function POST(req: NextRequest) {
  const authResult = checkAdminPin(req.headers, getClientIp(req));
  if (!authResult.ok) return NextResponse.json({ error: authResult.message }, { status: authResult.status });

  const body = await req.json();
  const { name, phone, email, icp_type, source, notes, location } = body;

  if (!name || !icp_type) {
    return NextResponse.json({ error: 'name and icp_type are required' }, { status: 400 });
  }
  if (!['parent', 'kiosk'].includes(icp_type)) {
    return NextResponse.json({ error: 'icp_type must be parent or kiosk' }, { status: 400 });
  }

  // Schedule first follow-up for tomorrow at 9am EAT
  const nextFollowUp = new Date();
  nextFollowUp.setDate(nextFollowUp.getDate() + 1);
  nextFollowUp.setHours(6, 0, 0, 0); // 9am EAT = 6am UTC

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('leads')
    .insert({
      name,
      phone:    phone    || null,
      email:    email    || null,
      icp_type,
      source:   source   || 'other',
      notes:    notes    || null,
      location: location || null,
      status:   'new',
      follow_up_count:   0,
      next_follow_up_at: nextFollowUp.toISOString(),
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ lead: data }, { status: 201 });
}
