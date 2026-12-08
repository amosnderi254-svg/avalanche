export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';
import nodemailer, { Transporter } from 'nodemailer';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://mytinyverse.co.ke';

// ── Message builders (same logic as the manual routes) ───────────────────────
function buildWaMessage(lead: { name: string; icp_type: string; follow_up_count: number; location?: string | null }): string {
  const firstName = lead.name.split(' ')[0];
  const followUp  = lead.follow_up_count;

  if (lead.icp_type === 'parent') {
    if (followUp === 0) return `Hi ${firstName}! 👋 Thanks for your interest in MyTinyverse.\n\nWe help Nairobi parents buy and sell gently used kids' items — bikes, strollers, clothing, toys and more.\n\nList your first item in 2 minutes → ${APP_URL}\n\nAny questions? Just reply here!\n\n— MyTinyverse Team`;
    if (followUp === 1) return `Hi ${firstName} 😊 Still thinking about it?\n\nMums in your area are already selling bikes, strollers, clothing and more on MyTinyverse. Free to list, easy to sell.\n\nStart here → ${APP_URL}\n\n— MyTinyverse Team`;
    return `Hey ${firstName}, one last note from us at MyTinyverse.\n\nYour kids' items could be earning for you today. Free to list, no commission. 🧸\n\n${APP_URL}\n\n— MyTinyverse Team`;
  }

  if (followUp === 0) return `Hi ${firstName}! 🛒 Great connecting with you today${lead.location ? ' at ' + lead.location : ''}.\n\nYour shop could reach hundreds of Nairobi parents online through MyTinyverse. We're onboarding our first 10 founding shops — the first 10 get 3 months on the Growth plan FREE.\n\nReply YES to get started, or call 0790784084.\n\n— MyTinyverse Team`;
  if (followUp === 1) return `Hi ${firstName} 👋 Following up on the MyTinyverse shop spot.\n\nParents near you are actively searching for second-hand kids' items online. Your kiosk deserves that visibility. Takes 5 minutes to set up.\n\nReply YES or visit ${APP_URL}/shops\n\n— MyTinyverse Team`;
  return `Hi ${firstName}, last follow-up from MyTinyverse.\n\nWe'd love to have your shop as one of our founding partners. Founding shop slot still available 🏪\n\nReply YES or visit ${APP_URL}/shops\n\n— MyTinyverse Team`;
}

function buildEmailContent(lead: { name: string; icp_type: string; follow_up_count: number }): { subject: string; text: string } {
  const firstName = lead.name.split(' ')[0];
  const followUp  = lead.follow_up_count;

  if (lead.icp_type === 'parent') {
    const subjects = [`List your first item on MyTinyverse — it's free`, `Still have kids' items gathering dust?`, `One last note from MyTinyverse`];
    const bodies   = [
      `Hi ${firstName},\n\nYou showed interest in MyTinyverse — Kenya's marketplace for gently used kids' items.\n\nListing is free and takes under 2 minutes.\n\n👉 ${APP_URL}\n\nAmos — MyTinyverse Team`,
      `Hi ${firstName},\n\nMums and dads in your neighbourhood are already selling on MyTinyverse. If you have any kids' items you no longer need, listing them takes 2 minutes and is completely free.\n\n👉 ${APP_URL}\n\nAmos — MyTinyverse Team`,
      `Hi ${firstName},\n\nThis is our last note. If you ever want to sell or buy gently used kids' items, we'll be here: ${APP_URL}\n\nFree to list. No commission.\n\nAmos — MyTinyverse Team`,
    ];
    const idx = Math.min(followUp, 2);
    return { subject: subjects[idx], text: bodies[idx] };
  }

  const subjects = [`Get your kiosk online — founding shop offer`, `Parents near your kiosk are searching online`, `Your founding shop spot is still reserved`];
  const bodies   = [
    `Hi ${firstName},\n\nGreat connecting with you! We're onboarding 10 founding shops on MyTinyverse. First 10 get 3 months Growth FREE.\n\nReply to this email or visit ${APP_URL}/shops\n\nAmos — MyTinyverse Team`,
    `Hi ${firstName},\n\nParents near your kiosk are searching online for second-hand kids' items. A MyTinyverse shop page puts you in front of them.\n\n👉 ${APP_URL}/shops\n\nAmos — MyTinyverse Team`,
    `Hi ${firstName},\n\nLast follow-up — your founding shop spot is still open.\n\n👉 ${APP_URL}/shops\n\nAmos — MyTinyverse Team`,
  ];
  const idx = Math.min(followUp, 2);
  return { subject: subjects[idx], text: bodies[idx] };
}

// ── GET /api/cron/lead-followups  -- daily automated follow-up dispatch ───────
// Called by Vercel Cron or a scheduled task. Protected by CRON_SECRET.
export async function GET(req: NextRequest) {
  const secret = req.headers.get('authorization')?.replace('Bearer ', '');
  const cronSecret = process.env.CRON_SECRET || 'mtvrs-cron-2024';
  if (secret !== cronSecret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = new Date();
  const supabase = createAdminClient();

  // Fetch all leads that are due for follow-up and not yet dead/converted
  const { data: dueLeads, error } = await supabase
    .from('leads')
    .select('*')
    .lte('next_follow_up_at', now.toISOString())
    .not('status', 'in', '("converted","dead")')
    .lt('follow_up_count', 3); // Max 3 follow-ups total

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!dueLeads || dueLeads.length === 0) {
    return NextResponse.json({ ok: true, processed: 0, message: 'No leads due for follow-up' });
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken  = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_WHATSAPP_FROM;
  const gmailUser  = process.env.GMAIL_USER;
  const gmailPass  = process.env.GMAIL_APP_PASSWORD;

  let emailTransporter: Transporter | null = null;
  if (gmailUser && gmailPass) {
    emailTransporter = nodemailer.createTransport({ service: 'gmail', auth: { user: gmailUser, pass: gmailPass } });
  }

  const results: { id: string; name: string; channel: string; ok: boolean; error?: string }[] = [];

  for (const lead of dueLeads) {
    // Prefer WhatsApp if phone exists, fall back to email
    if (lead.phone && accountSid && authToken && fromNumber) {
      const rawDigits = lead.phone.replace(/\D/g, '');
      const phone = rawDigits.startsWith('254') ? rawDigits
        : rawDigits.startsWith('0') ? '254' + rawDigits.slice(1)
        : rawDigits.length === 9    ? '254' + rawDigits
        : rawDigits;

      const message = buildWaMessage(lead);
      const waParams = new URLSearchParams({ To: `whatsapp:+${phone}`, From: fromNumber, Body: message });

      try {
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
        results.push({ id: lead.id, name: lead.name, channel: 'whatsapp', ok: waRes.ok });
      } catch (e) {
        results.push({ id: lead.id, name: lead.name, channel: 'whatsapp', ok: false, error: String(e) });
      }
    } else if (lead.email && emailTransporter) {
      const { subject, text } = buildEmailContent(lead);
      try {
        await emailTransporter.sendMail({
          from: `"MyTinyverse" <${gmailUser}>`,
          to: lead.email,
          subject,
          text,
        });
        results.push({ id: lead.id, name: lead.name, channel: 'email', ok: true });
      } catch (e) {
        results.push({ id: lead.id, name: lead.name, channel: 'email', ok: false, error: String(e) });
      }
    } else {
      results.push({ id: lead.id, name: lead.name, channel: 'none', ok: false, error: 'No contact method available' });
      continue;
    }

    // Advance follow-up count and schedule next
    const newCount  = (lead.follow_up_count ?? 0) + 1;
    const newStatus = newCount === 1 ? 'contacted' : newCount === 2 ? 'follow_up_1' : 'follow_up_2';
    const daysUntilNext = newCount === 1 ? 3 : newCount === 2 ? 4 : null;
    const nextFollowUp = daysUntilNext
      ? (() => {
          const d = new Date();
          d.setDate(d.getDate() + daysUntilNext);
          d.setHours(6, 0, 0, 0);
          return d.toISOString();
        })()
      : null;

    await supabase
      .from('leads')
      .update({
        follow_up_count:   newCount,
        status:            newStatus,
        last_contacted_at: now.toISOString(),
        next_follow_up_at: nextFollowUp,
      })
      .eq('id', lead.id);
  }

  const succeeded = results.filter(r => r.ok).length;
  const failed    = results.filter(r => !r.ok).length;
  return NextResponse.json({ ok: true, processed: dueLeads.length, succeeded, failed, results });
}
