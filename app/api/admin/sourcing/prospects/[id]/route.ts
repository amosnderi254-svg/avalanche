export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';
import { checkAdminPin } from '@/lib/admin-auth';
import { getClientIp } from '@/lib/rate-limit';
import { sourcingDbError } from '@/lib/sourcing/errors';

const STATUSES = ['shortlisted', 'contacted', 'replied', 'skipped', 'do_not_contact'] as const;

// ── PATCH /api/admin/sourcing/prospects/[id]  -- move through the pipeline / edit notes
// 'converted' is only reachable through the /convert route, so consent is always recorded.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = checkAdminPin(req.headers, getClientIp(req));
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if ('status' in b) {
    if (!STATUSES.includes(b.status as typeof STATUSES[number])) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }
    patch.status = b.status;
    if (b.status === 'contacted') patch.contacted_at = new Date().toISOString();
    if (b.status === 'replied')   patch.replied_at   = new Date().toISOString();
  }
  if ('notes' in b) patch.notes = b.notes ? String(b.notes).slice(0, 1000) : null;
  if (Object.keys(patch).length === 1) return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });

  const supabase = createAdminClient();
  // Converted prospects are history and opt-outs are permanent: neither can be rewound here.
  const { data, error } = await supabase
    .from('lead_prospects')
    .update(patch)
    .eq('id', params.id)
    .not('status', 'in', '(converted,do_not_contact)')
    .select()
    .maybeSingle();

  if (error) return sourcingDbError(error);
  if (!data) return NextResponse.json({ error: 'Prospect not found, converted, or opted out' }, { status: 404 });
  return NextResponse.json({ prospect: data });
}
