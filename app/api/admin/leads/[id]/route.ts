export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';
import { checkAdminPin } from '@/lib/admin-auth';
import { getClientIp } from '@/lib/rate-limit';

// ── PATCH /api/admin/leads/[id]  -- update status, notes, follow-up date ─────
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResult = checkAdminPin(req.headers, getClientIp(req));
  if (!authResult.ok) return NextResponse.json({ error: authResult.message }, { status: authResult.status });

  const { id } = params;
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

  const body = await req.json();

  // Whitelist allowed update fields
  const allowed = ['status', 'notes', 'next_follow_up_at', 'phone', 'email', 'location', 'name', 'source'] as const;
  type AllowedKey = typeof allowed[number];
  const patch: Record<string, unknown> = {};

  for (const key of allowed) {
    if (key in body) patch[key as AllowedKey] = body[key as AllowedKey];
  }

  // Auto-set converted_at when marking converted
  if (body.status === 'converted') {
    patch.converted_at = new Date().toISOString();
  }
  // Auto-set last_contacted_at when status changes to contacted / follow_up_*
  if (['contacted', 'follow_up_1', 'follow_up_2'].includes(body.status || '')) {
    patch.last_contacted_at = new Date().toISOString();
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('leads')
    .update(patch)
    .eq('id', id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ lead: data });
}
