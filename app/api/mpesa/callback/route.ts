export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';

// Safaricom POSTs the STK push result here. Always answer 200 {ResultCode:0},
// otherwise Safaricom retries. Safaricom does not sign callbacks, so we:
//  1. require ?token=MPESA_CALLBACK_SECRET when that env var is set,
//  2. only accept results for a checkout id we created ourselves,
//  3. check the paid amount against what we asked for.
const ACK = () => NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' });

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.MPESA_CALLBACK_SECRET;
    if (secret && req.nextUrl.searchParams.get('token') !== secret) {
      console.warn('[M-Pesa callback] rejected: bad or missing token');
      return ACK();
    }

    const body = await req.json();
    const result = body?.Body?.stkCallback;
    if (!result?.CheckoutRequestID) {
      console.log('[M-Pesa callback] invalid payload');
      return ACK();
    }

    const { CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = result;
    const supabase = createAdminClient();

    const { data: row } = await supabase
      .from('mpesa_payments')
      .select('id, status, amount, mpesa_receipt')
      .eq('checkout_request_id', CheckoutRequestID)
      .maybeSingle();

    if (!row) {
      console.warn('[M-Pesa callback] unknown checkout id', CheckoutRequestID);
      return ACK();
    }

    const now = new Date().toISOString();

    if (Number(ResultCode) === 0) {
      const items: { Name: string; Value?: string | number }[] = CallbackMetadata?.Item || [];
      const get = (name: string) => items.find(i => i.Name === name)?.Value;
      const receipt = get('MpesaReceiptNumber') ? String(get('MpesaReceiptNumber')) : null;
      const paidAmount = Number(get('Amount'));

      // Already marked paid (e.g. by the status poll): just backfill the receipt if we lack it.
      if (row.status === 'paid') {
        if (!row.mpesa_receipt && receipt) {
          await supabase.from('mpesa_payments').update({ mpesa_receipt: receipt, updated_at: now }).eq('id', row.id);
        }
        return ACK();
      }

      if (!Number.isNaN(paidAmount) && paidAmount < row.amount) {
        console.error('[M-Pesa callback] amount mismatch', { CheckoutRequestID, paidAmount, expected: row.amount });
        await supabase.from('mpesa_payments').update({
          status: 'failed', result_code: 0, result_desc: `Amount mismatch: paid ${paidAmount}, expected ${row.amount}`,
          mpesa_receipt: receipt, updated_at: now,
        }).eq('id', row.id);
        return ACK();
      }

      await supabase.from('mpesa_payments').update({
        status: 'paid', result_code: 0, result_desc: ResultDesc,
        mpesa_receipt: receipt, paid_at: now, updated_at: now,
      }).eq('id', row.id).eq('status', 'pending');
    } else {
      if (row.status === 'pending') {
        await supabase.from('mpesa_payments').update({
          status: Number(ResultCode) === 1032 ? 'cancelled' : 'failed',
          result_code: Number(ResultCode), result_desc: ResultDesc, updated_at: now,
        }).eq('id', row.id);
      }
    }

    return ACK();
  } catch (err) {
    console.error('[M-Pesa callback error]', err instanceof Error ? err.message : err);
    return ACK();
  }
}
