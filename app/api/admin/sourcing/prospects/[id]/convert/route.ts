export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';
import { checkAdminPin } from '@/lib/admin-auth';
import { getClientIp } from '@/lib/rate-limit';
import { sourcingDbError } from '@/lib/sourcing/errors';

// ── POST /api/admin/sourcing/prospects/[id]/convert ──────────────────────────
// Promotes a prospect to a Lead (kiosk ICP) so the follow-up cron can work it.
// Only allowed once the business has replied: that reply is the consent record,
// which keeps the automated follow-ups on the right side of the Data Protection Act.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = checkAdminPin(req.headers, getClientIp(req));
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });

  const supabase = createAdminClient();
  const { data: p } = await supabase.from('lead_prospects').select('*').eq('id', params.id).maybeSingle();
  if (!p) return NextResponse.json({ error: 'Prospect not found' }, { status: 404 });
  if (p.status === 'converted') return NextResponse.json({ error: 'Already converted' }, { status: 409 });
  if (p.status !== 'replied') {
    return NextResponse.json(
      { error: 'Mark the prospect as "Replied" first. Auto follow-ups only run for businesses that engaged with you.' },
      { status: 400 },
    );
  }

  const repliedOn = (p.replied_at ? new Date(p.replied_at) : new Date()).toISOString().slice(0, 10);
  const nextFollowUp = new Date();
  nextFollowUp.setDate(nextFollowUp.getDate() + 1);
  nextFollowUp.setHours(6, 0, 0, 0); // 9am EAT

  const { data: lead, error } = await supabase
    .from('leads')
    .insert({
      name: p.name,
      phone: p.phone_e164,
      icp_type: 'kiosk',
      source: 'other',
      status: 'contacted',
      location: p.area || p.address,
      notes: [`Sourced via Find Prospects (fit ${p.fit_score}).`, p.notes].filter(Boolean).join(' '),
      place_id: p.place_id,
      consent_note: `Replied to one-to-one WhatsApp outreach on ${repliedOn}`,
      follow_up_count: 1,
      last_contacted_at: p.contacted_at || new Date().toISOString(),
      next_follow_up_at: nextFollowUp.toISOString(),
    })
    .select()
    .single();

  if (error) return sourcingDbError(error);

  await supabase
    .from('lead_prospects')
    .update({ status: 'converted', lead_id: lead.id, updated_at: new Date().toISOString() })
    .eq('id', p.id);

  return NextResponse.json({ lead }, { status: 201 });
}
