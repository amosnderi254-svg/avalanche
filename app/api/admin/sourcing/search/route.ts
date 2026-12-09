export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { checkAdminPin } from '@/lib/admin-auth';
import { createRateLimiter, getClientIp } from '@/lib/rate-limit';
import { isPlacesConfigured, searchPlaces } from '@/lib/sourcing/places';
import { loadKnownSets, relate } from '@/lib/sourcing/dedupe';

// Each search page is a billed Places call, so cap it even for the admin.
const limiter = createRateLimiter({ maxRequests: 30, windowMs: 10 * 60_000, keyPrefix: 'sourcing' });

// ── POST /api/admin/sourcing/search ──────────────────────────────────────────
// Body: { query, area, lat?, lng?, radiusM?, pageToken? }
// Returns fit-ranked, verified, de-duplicated results. Nothing is stored.
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const auth = checkAdminPin(req.headers, ip);
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });

  if (!isPlacesConfigured()) {
    return NextResponse.json(
      { error: 'Search is not set up yet. Add GOOGLE_PLACES_API_KEY in Vercel and redeploy.', code: 'not_configured' },
      { status: 503 },
    );
  }
  if (!limiter.check(ip).ok) {
    return NextResponse.json({ error: 'Too many searches. Wait a few minutes.' }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const query = String(body.query || '').trim().slice(0, 80);
  const area  = String(body.area  || '').trim().slice(0, 80);
  if (query.length < 2 || area.length < 2) {
    return NextResponse.json({ error: 'Enter what to look for and an area' }, { status: 400 });
  }
  const lat = typeof body.lat === 'number' && Math.abs(body.lat) <= 90  ? body.lat : undefined;
  const lng = typeof body.lng === 'number' && Math.abs(body.lng) <= 180 ? body.lng : undefined;
  const radiusM = typeof body.radiusM === 'number' ? body.radiusM : undefined;
  const pageToken = typeof body.pageToken === 'string' && body.pageToken.length < 2000 ? body.pageToken : undefined;

  try {
    const [{ results, nextPageToken }, known] = await Promise.all([
      searchPlaces({ query, area, lat, lng, radiusM, pageToken }),
      loadKnownSets(),
    ]);

    const enriched = results
      .map(r => ({ ...r, relation: relate(known, r.place_id, r.phone_e164) }))
      .sort((a, b) => {
        // Fresh, reachable, high-fit first; things you already have sink to the bottom.
        const rank = (x: typeof a) => (x.relation.kind === 'new' ? 0 : 1);
        return rank(a) - rank(b) || b.fit_score - a.fit_score;
      });

    return NextResponse.json({ results: enriched, nextPageToken });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Search failed';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
