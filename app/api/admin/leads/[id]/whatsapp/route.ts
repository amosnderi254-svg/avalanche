export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';
import { checkAdminPin } from '@/lib/admin-auth';
import { getClientIp } from '@/lib/rate-limit';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://mytinyverse.co.ke';

// ── Message templates per ICP + follow-up number ─────────────────────────────
function buildWaMessage(lead: {
  name: string;
  icp_type: string;
  follow_up_count: number;
  location?: string | null;
}): string {
  const firstName = lead.name.split(' ')[0];
  const followUp  = lead.follow_up_count; // 0 = initial, 1 = 3-day, 2 = 7-day

  if (lead.icp_type === 'parent') {
    if (followUp === 0) {
      return (
        `Hi ${firstName}! 👋 Thanks for your interest in MyTinyverse.\n\n` +
        `We help Nairobi parents buy and sell gently used kids' items — bikes, strollers, clothing, toys and more.\n\n` +
        `List your first item in 2 minutes → ${APP_URL}\n\n` +
        `Any questions? Just reply here!\n\n— MyTinyverse Team`
      );
    }
    if (followUp === 1) {
      return (
        `Hi ${firstName} 😊 Still thinking about it?\n\n` +
        `Mums in your area are already selling bikes, strollers, clothing and more on MyTinyverse. Free to list, easy to sell.\n\n` +
        `Start here → ${APP_URL}\n\n— MyTinyverse Team`
      );
    }
    // Final follow-up (2+)
    return (
      `Hey ${firstName}, one last note from us at MyTinyverse.\n\n` +
      `Your kids' items could be earning for you today. Free to list, no commission. 🧸\n\n` +
      `${APP_URL}\n\n— MyTinyverse Team`
    );
  }

  // Kiosk ICP
  const locationLine = lead.location ? `at ${lead.location}` : '';
  if (followUp === 0) {
    return (
      `Hi ${firstName}! 🛒 Great connecting with you today${locationLine ? ' ' + locationLine : ''}.\n\n` +
      `Your shop could reach hundreds of Nairobi parents online through MyTinyverse. ` +
      `We're onboarding our first 10 founding shops — the first 10 get 3 months on the Growth plan FREE.\n\n` +
      `Reply YES to get started, or call 0790784084.\n\n— MyTinyverse Team`
    );
  }
  if (followUp === 1) {
    return (
      `Hi ${firstName} 👋 Following up on the MyTinyverse shop spot.\n\n` +
      `Parents near you are actively searching for second-hand kids' items online. ` +
      `Your kiosk deserves that visibility. Takes 5 minutes to set up.\n\n` +
      `Reply YES or visit ${APP_URL}/shops\n\n— MyTinyverse Team`
    );
  }
  return (
    `Hi ${firstName}, last follow-up from MyTinyverse.\n\n` +
    `We'd love to have your shop as one of our founding partners. ` +
    `Founding shop slot still available 🏪\n\n` +
    `Reply YES or visit ${APP_URL}/shops\n\n— MyTinyverse Team`
  );
}

// ── POST /api/admin/leads/[id]/whatsapp  -- send WA follow-up ─────────────────
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResult = checkAdminPin(req.headers, getClientIp(req));
  if (!authResult.ok) return NextResponse.json({ error: authResult.message }, { status: authResult.status });

  const { id } = params;
  const supabase = createAdminClient();

  const { data: lead, error: fetchErr } = await supabase
    .from('leads')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  if (!lead.phone) return NextResponse.json({ error: 'Lead has no phone number' }, { status: 400 });

  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken  = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_WHATSAPP_FROM;

  if (!accountSid || !authToken || !fromNumber) {
    return NextResponse.json({ error: 'Twilio credentials not configured' }, { status: 500 });
  }

  // Normalize phone
  const rawDigits = lead.phone.replace(/\D/g, '');
  const phone = rawDigits.startsWith('254') ? rawDigits
    : rawDigits.startsWith('0') ? '254' + rawDigits.slice(1)
    : rawDigits.length === 9    ? '254' + rawDigits
    : rawDigits;

  const message = buildWaMessage(lead);

  const waParams = new URLSearchParams({
    To:   `whatsapp:+${phone}`,
    From: fromNumber,
    Body: message,
  });

  const waRes = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: 'Basic ' + Buffer.from(`${accountSid}:${authToken}`).toString('base64'),
      },
      body: waParams.toString(),
    }
  );

  if (!waRes.ok) {
    const errText = await waRes.text();
    return NextResponse.json({ error: `Twilio error: ${errText}` }, { status: 502 });
  }

  // Advance follow-up count + update status + schedule next follow-up
  const newCount  = (lead.follow_up_count ?? 0) + 1;
  const newStatus = newCount === 1 ? 'contacted'
    : newCount === 2             ? 'follow_up_1'
    :                              'follow_up_2';

  // Next follow-up: Day 3 after first, Day 7 after second, none after third
  const daysUntilNext = newCount === 1 ? 3 : newCount === 2 ? 4 : null; // 4 days after day-3 = day-7
  const nextFollowUp = daysUntilNext
    ? (() => {
        const d = new Date();
        d.setDate(d.getDate() + daysUntilNext);
        d.setHours(6, 0, 0, 0); // 9am EAT
        return d.toISOString();
      })()
    : null;

  await supabase
    .from('leads')
    .update({
      follow_up_count:   newCount,
      status:            newStatus,
      last_contacted_at: new Date().toISOString(),
      next_follow_up_at: nextFollowUp,
    })
    .eq('id', id);

  return NextResponse.json({ ok: true, follow_up_count: newCount, message_preview: message.slice(0, 80) });
}
