export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';
import { checkAdminPin } from '@/lib/admin-auth';
import { getClientIp } from '@/lib/rate-limit';
import nodemailer from 'nodemailer';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://mytinyverse.co.ke';

// ── Email templates ───────────────────────────────────────────────────────────
function buildEmail(lead: {
  name: string;
  icp_type: string;
  follow_up_count: number;
}): { subject: string; html: string; text: string } {
  const firstName = lead.name.split(' ')[0];
  const followUp  = lead.follow_up_count;

  if (lead.icp_type === 'parent') {
    const subjects = [
      'List your first item on MyTinyverse — it\'s free',
      'Still have kids\' items gathering dust?',
      'One last note from MyTinyverse',
    ];
    const bodies = [
      `Hi ${firstName},\n\nYou showed interest in MyTinyverse — Kenya's marketplace for gently used kids' items.\n\nListing is free and takes under 2 minutes. Parents in Nairobi are actively looking for bikes, strollers, clothes, and toys right now.\n\n👉 List your first item: ${APP_URL}\n\nAny questions? Reply to this email and we'll help you get set up.\n\nWarm regards,\nAmos — MyTinyverse Team`,
      `Hi ${firstName},\n\nJust checking in! Mums and dads in your neighbourhood are already selling on MyTinyverse.\n\nIf you have any kids' items you no longer need, listing them takes 2 minutes and it's completely free.\n\n👉 ${APP_URL}\n\nSee you there!\nAmos — MyTinyverse Team`,
      `Hi ${firstName},\n\nThis is our last note — we don't want to fill your inbox!\n\nIf you ever want to sell or buy gently used kids' items, we'll be here: ${APP_URL}\n\nFree to list. No commission.\n\nAll the best,\nAmos — MyTinyverse Team`,
    ];
    const idx = Math.min(followUp, 2);
    return {
      subject: subjects[idx],
      text:    bodies[idx],
      html:    bodies[idx]
        .replace(/\n\n/g, '</p><p>')
        .replace(/\n/g, '<br>')
        .replace(/👉/g, '→')
        .replace(
          new RegExp(`(${APP_URL}[^\\s<]*)`, 'g'),
          `<a href="$1" style="color:#F07828">$1</a>`
        )
        .replace(/^/, '<p style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#333">')
        .replace(/$/, '</p>'),
    };
  }

  // Kiosk ICP
  const subjects = [
    'Get your kiosk online — founding shop offer (free for first 10)',
    'Parents near your kiosk are searching online',
    'Your founding shop spot is still reserved',
  ];
  const bodies = [
    `Hi ${firstName},\n\nGreat connecting with you! MyTinyverse is onboarding our first 10 founding shops in Nairobi.\n\nWhat you get as a founding shop:\n• 3 months on the Growth plan FREE (normally KES 499/month)\n• Online shop page on MyTinyverse\n• Direct WhatsApp contact from buyers\n• 25 active listings\n\nIt takes 5 minutes to set up. Reply to this email to get started, or visit:\n👉 ${APP_URL}/shops\n\nWarm regards,\nAmos — MyTinyverse Team`,
    `Hi ${firstName},\n\nParents in Nairobi are actively searching for second-hand kids' items — bikes, clothes, strollers, toys.\n\nYour kiosk has exactly what they're looking for. An online shop page on MyTinyverse puts you in front of them.\n\nFounding shop spot still available → ${APP_URL}/shops\n\nReply to this email or call 0790784084.\n\nAmos — MyTinyverse Team`,
    `Hi ${firstName},\n\nThis is our last follow-up. Your founding shop spot on MyTinyverse is still open, but spots are limited to the first 10 shops.\n\nWe'd love to have you as a founding partner.\n\n👉 ${APP_URL}/shops\n\nAll the best,\nAmos — MyTinyverse Team`,
  ];
  const idx = Math.min(followUp, 2);
  return {
    subject: subjects[idx],
    text:    bodies[idx],
    html:    bodies[idx]
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br>')
      .replace(/👉/g, '→')
      .replace(
        new RegExp(`(${APP_URL}[^\\s<]*)`, 'g'),
        `<a href="$1" style="color:#F07828">$1</a>`
      )
      .replace(/^/, '<p style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#333">')
      .replace(/$/, '</p>'),
  };
}

// ── POST /api/admin/leads/[id]/email  -- send email follow-up ─────────────────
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
  if (!lead.email) return NextResponse.json({ error: 'Lead has no email address' }, { status: 400 });

  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD;

  if (!gmailUser || !gmailPass) {
    return NextResponse.json({ error: 'Gmail SMTP not configured. Add GMAIL_USER and GMAIL_APP_PASSWORD to Vercel env vars.' }, { status: 500 });
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: gmailUser, pass: gmailPass },
  });

  const { subject, html, text } = buildEmail(lead);

  await transporter.sendMail({
    from:    `"MyTinyverse" <${gmailUser}>`,
    to:      lead.email,
    subject,
    text,
    html:    `<!DOCTYPE html><html><body style="margin:0;padding:20px;background:#fafafa">${html}<hr style="border:none;border-top:1px solid #EEE9E0;margin:24px 0"><p style="font-family:sans-serif;font-size:12px;color:#999">MyTinyverse · Nairobi, Kenya · <a href="${APP_URL}" style="color:#999">${APP_URL}</a></p></body></html>`,
  });

  // Advance follow-up count + update status
  const newCount  = (lead.follow_up_count ?? 0) + 1;
  const newStatus = newCount === 1 ? 'contacted'
    : newCount === 2             ? 'follow_up_1'
    :                              'follow_up_2';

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
      last_contacted_at: new Date().toISOString(),
      next_follow_up_at: nextFollowUp,
    })
    .eq('id', id);

  return NextResponse.json({ ok: true, subject });
}
