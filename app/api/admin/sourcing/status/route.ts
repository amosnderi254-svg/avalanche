export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';
import { checkAdminPin } from '@/lib/admin-auth';
import { getClientIp } from '@/lib/rate-limit';
import { isPlacesConfigured } from '@/lib/sourcing/places';
import { isMissingTable } from '@/lib/sourcing/errors';

// ── GET /api/admin/sourcing/status -- what is still missing before search works
export async function GET(req: NextRequest) {
  const auth = checkAdminPin(req.headers, getClientIp(req));
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });

  const { error } = await createAdminClient().from('lead_prospects').select('id', { head: true, count: 'exact' }).limit(1);
  return NextResponse.json({
    places_configured: isPlacesConfigured(),
    tables_ready: !isMissingTable(error),
  });
}
