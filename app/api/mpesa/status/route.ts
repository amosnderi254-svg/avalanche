export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';
import { createRateLimiter, getClientIp } from '@/lib/rate-limit';
import { friendlyResult, queryStkStatus } from '@/lib/mpesa';

// The sell page polls every ~3s for up to 2 minutes
const rateLimiter = createRateLimiter({ maxRequests: 100, windowMs: 5 * 60_000, keyPrefix: 'stk-status' });

// GET /api/mpesa/status?id=<checkout_request_id>
export async function GET(req: NextRequest) {
  if (!rateLimiter.check(getClientIp(req)).ok) {
    return NextResponse.json({ status: 'pending' }, { status: 429 });
  }

  const id = req.nextUrl.searchParams.get('id') || '';
  if (!/^ws_CO_[A-Za-z0-9_]{10,80}$/.test(id)) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: row } = await supabase
    .from('mpesa_payments')
    .select('id, status, result_code, result_desc, mpesa_receipt, created_at, last_queried_at')
    .eq('checkout_request_id', id)
    .maybeSingle();

  if (!row) return NextResponse.json({ status: 'unknown' }, { status: 404 });

  let { status, result_code, result_desc, mpesa_receipt } = row;

  // Callback is the fast path. If it hasn't arrived 20s after the prompt, ask Safaricom directly
  // (at most once per 10s) so a lost callback never leaves a paying seller stuck.
  if (status === 'pending') {
    const age = Date.now() - new Date(row.created_at).getTime();
    const sinceQuery = row.last_queried_at ? Date.now() - new Date(row.last_queried_at).getTime() : Infinity;
    if (age > 20_000 && sinceQuery > 10_000) {
      const now = new Date().toISOString();
      await supabase.from('mpesa_payments').update({ last_queried_at: now }).eq('id', row.id);
      try {
        const q = await queryStkStatus(id);
        if (q.state === 'paid') {
          const { data: upd } = await supabase.from('mpesa_payments')
            .update({ status: 'paid', result_code: 0, paid_at: now, updated_at: now })
            .eq('id', row.id).eq('status', 'pending').select('mpesa_receipt').maybeSingle();
          status = 'paid';
          mpesa_receipt = upd?.mpesa_receipt ?? mpesa_receipt;
        } else if (q.state === 'failed') {
          status = q.code === 1032 ? 'cancelled' : 'failed';
          result_code = q.code;
          result_desc = q.desc;
          await supabase.from('mpesa_payments')
            .update({ status, result_code: q.code, result_desc: q.desc, updated_at: now })
            .eq('id', row.id).eq('status', 'pending');
        }
      } catch { /* keep pending */ }
    }
  }

  return NextResponse.json({
    status,                                              // pending | paid | failed | cancelled
    receipt: status === 'paid' ? mpesa_receipt : null,
    message: status === 'failed' || status === 'cancelled' ? friendlyResult(result_code, result_desc) : null,
  });
}
