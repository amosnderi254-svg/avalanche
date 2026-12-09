export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { initiateStkPush, isMpesaConfigured, normalizeKenyanPhone } from '@/lib/mpesa';
import { getFeeTier } from '@/lib/constants';
import { createRateLimiter, getClientIp } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase-server';

// 5 STK push attempts per IP per 10 minutes -- prevents M-Pesa API abuse / charges
const rateLimiter = createRateLimiter({ maxRequests: 5, windowMs: 10 * 60_000, keyPrefix: 'stk' });

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimiter.check(ip);
  if (!rl.ok) {
    return NextResponse.json(
      { success: false, error: 'Too many payment requests. Please wait 10 minutes before trying again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
    );
  }

  try {
    const { phone, price, account_ref } = await req.json();

    if (!phone || price === undefined || price === null) {
      return NextResponse.json({ success: false, error: 'Phone and price are required' }, { status: 400 });
    }

    const normalizedPhone = normalizeKenyanPhone(phone);
    if (!normalizedPhone) {
      return NextResponse.json(
        { success: false, error: 'Enter a valid Safaricom number, e.g. 0712 345 678' },
        { status: 400 }
      );
    }

    if (!isMpesaConfigured()) {
      console.error('[STK Push] M-Pesa env vars are not set');
      return NextResponse.json(
        { success: false, error: 'Online payment is unavailable right now. Pay to Till 5002337 and enter the code instead.' },
        { status: 503 }
      );
    }

    // The fee is derived server-side from the listing price: the client cannot choose the amount.
    const { fee: amount } = getFeeTier(Number(price));
    if (amount === 0) {
      return NextResponse.json({ success: false, error: 'No listing fee required for donations' }, { status: 400 });
    }

    const supabase = createAdminClient();

    // Double-tap guard: reuse a prompt sent to this number in the last 90 seconds
    // instead of charging the seller's phone with a second prompt.
    try {
      const since = new Date(Date.now() - 90_000).toISOString();
      const { data: recent } = await supabase
        .from('mpesa_payments')
        .select('checkout_request_id, amount')
        .eq('phone', normalizedPhone)
        .eq('status', 'pending')
        .eq('amount', amount)
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (recent) {
        return NextResponse.json({
          success: true,
          tracked: true,
          checkout_request_id: recent.checkout_request_id,
          amount,
          reused: true,
        });
      }
    } catch { /* table missing or transient error: fall through and send a fresh prompt */ }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://mytinyverse.co.ke';
    const secret = process.env.MPESA_CALLBACK_SECRET;
    const callbackUrl = `${appUrl}/api/mpesa/callback${secret ? `?token=${encodeURIComponent(secret)}` : ''}`;

    const result = await initiateStkPush({
      phone: normalizedPhone,
      amount,
      accountRef: account_ref || 'TINYVERSE',
      description: 'Listing Fee',
      callbackUrl,
    });

    if (result.ResponseCode !== '0') {
      return NextResponse.json(
        { success: false, error: result.ResponseDescription || 'STK push failed' },
        { status: 400 }
      );
    }

    // Record the attempt so the callback / status poll / listing creation can find it.
    let tracked = true;
    const { error: insertErr } = await supabase.from('mpesa_payments').insert({
      checkout_request_id: result.CheckoutRequestID,
      merchant_request_id: result.MerchantRequestID,
      phone: normalizedPhone,
      amount,
      status: 'pending',
    });
    if (insertErr) {
      // Prompt already went out. Don't fail the seller: the UI falls back to manual code entry.
      console.error('[STK Push] could not record payment (is supabase/mpesa-payments.sql applied?):', insertErr.message);
      tracked = false;
    }

    return NextResponse.json({
      success: true,
      tracked,
      checkout_request_id: result.CheckoutRequestID,
      amount,
    });
  } catch (err: unknown) {
    // Never leak Daraja internals or credentials to the browser
    const detail = err instanceof Error ? err.message : 'unknown error';
    console.error('[STK Push error]', detail);
    return NextResponse.json(
      { success: false, error: 'Could not send the payment prompt. Please try again, or pay manually to Till 5002337.' },
      { status: 502 }
    );
  }
}
