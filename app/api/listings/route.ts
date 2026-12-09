export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, createAdminClient } from '@/lib/supabase-server';
import { getFeeTier } from '@/lib/constants';
import { getSessionFromCookieHeader } from '@/lib/shop-auth';
import { normalizeKenyanPhone } from '@/lib/mpesa';

// GET /api/listings?category=bikes&q=trek&page=1&limit=20
export async function GET(req: NextRequest) {
  try {
    const supabase = createServerClient();
    const { searchParams } = new URL(req.url);
    const category = searchParams.get('category');
    const q = searchParams.get('q');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20')));
    const from = (page - 1) * limit;
    const to = from + limit - 1;
    const now = new Date().toISOString();

    const min         = searchParams.get('min');
    const max         = searchParams.get('max');
    const area        = searchParams.get('area');
    const sort        = searchParams.get('sort') || 'newest';
    const sellerType  = searchParams.get('seller_type'); // 'all' | 'shop' | 'parent'

    // ── seller_type filter: resolve shop phones first ────────────────────────
    // We need shop phones to filter listings by seller origin.
    // Only hit seller_profiles when the caller wants filtered view.
    let shopPhoneSet: Set<string> | null = null;
    if (sellerType === 'shop' || sellerType === 'parent') {
      const { data: shopRows } = await supabase
        .from('seller_profiles')
        .select('phone')
        .eq('is_shop', true);
      shopPhoneSet = new Set((shopRows ?? []).map((r: { phone: string }) => r.phone));
    }

    let query = supabase
      .from('listings')
      .select('*', { count: 'exact' })
      .eq('status', 'live')
      // Exclude expired listings (expires_at is null for older rows = never expires)
      .or(`expires_at.is.null,expires_at.gt.${now}`);

    if (category && category !== 'all') {
      query = query.eq('category', category);
    }
    if (q) {
      query = query.ilike('title', `%${q}%`);
    }
    if (min !== null && min !== '') {
      query = query.gte('price', Number(min));
    }
    if (max !== null && max !== '') {
      query = query.lte('price', Number(max));
    }
    if (area) {
      query = query.ilike('location', `%${area}%`);
    }

    // Apply seller_type filter
    if (shopPhoneSet !== null && shopPhoneSet.size > 0) {
      const phones = Array.from(shopPhoneSet);
      if (sellerType === 'shop') {
        query = query.in('seller_phone', phones);
      } else if (sellerType === 'parent') {
        // PostgREST not.in() — exclude shop phones
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        query = (query as any).not('seller_phone', 'in', `(${phones.map(p => `"${p}"`).join(',')})`);
      }
    } else if (sellerType === 'shop' && shopPhoneSet !== null && shopPhoneSet.size === 0) {
      // No shops at all — return empty
      return NextResponse.json({ listings: [], page, total: 0, hasMore: false });
    }

    // Apply sort before pagination
    if (sort === 'price_asc')  query = query.order('price', { ascending: true });
    else if (sort === 'price_desc') query = query.order('price', { ascending: false });
    else                       query = query.order('created_at', { ascending: false });

    query = query.range(from, to);

    const { data, error, count } = await query;
    if (error) throw error;

    const total = count ?? 0;
    const hasMore = (from + (data?.length ?? 0)) < total;

    // ── Enrich listings with seller shop status ──────────────────────────────
    // Batch-fetch seller_profiles for the phones in this result page so
    // ListingCard can render a "Shop" badge without an extra round-trip.
    let enriched = data ?? [];
    if (enriched.length > 0) {
      const phones = [...new Set(enriched.map((l: { seller_phone: string }) => l.seller_phone))];
      const { data: profiles } = await supabase
        .from('seller_profiles')
        .select('phone, is_shop, shop_name')
        .in('phone', phones);
      const profileMap: Record<string, { is_shop: boolean; shop_name: string | null }> = {};
      for (const p of profiles ?? []) {
        profileMap[p.phone] = { is_shop: p.is_shop, shop_name: p.shop_name };
      }
      enriched = enriched.map((l: { seller_phone: string }) => ({
        ...l,
        seller_is_shop: profileMap[l.seller_phone]?.is_shop ?? false,
        seller_shop_name: profileMap[l.seller_phone]?.shop_name ?? null,
      }));
    }

    // Log search event fire-and-forget -- only when a text query is present
    // (category-only browsing is navigation, not a search intent signal)
    if (q && q.trim()) {
      void supabase.from('search_events').insert({
        query: q.trim().toLowerCase(),
        category: category || null,
        result_count: total,
      });
    }
    // Log filter-only browsing events (area or price filter with no keyword)
    if (!q && (min || max || area || sort !== 'newest') && total >= 0) {
      void supabase.from('search_events').insert({
        query: null,
        category: category || null,
        result_count: total,
      }).then(() => {});
    }

    return NextResponse.json({ listings: enriched, page, total, hasMore });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch listings';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/listings -- create a new listing
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      title, price, category, condition, description, location,
      seller_name, seller_phone, seller_whatsapp, seller_email,
      images = [],
      fee_tier, fee_amount, mpesa_code, checkout_request_id,
    } = body;

    // Auto-approve: listings go live immediately so sellers never wait.
    // Admin reviews the live feed and removes anything problematic.
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 60);

    // Basic validation
    if (!title || !category || !condition || !location || !seller_name || !seller_phone) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Recalculate fee server-side -- never trust client-submitted fee_tier/fee_amount.
    // A seller could manipulate the payload to pass fee_amount: 0 and skip payment.
    const listingPrice = Number(price) || 0;

    // Shops pay a flat monthly subscription, not per-listing fees. The fee is waived ONLY when the
    // request carries a valid signed shop session AND the seller phone is that shop's own number.
    let isShopOwner = false;
    const shopSession = getSessionFromCookieHeader(req.headers.get('cookie'));
    if (shopSession) {
      const { data: shopRow } = await createAdminClient()
        .from('seller_profiles')
        .select('phone')
        .eq('id', shopSession.shop_id)
        .eq('is_shop', true)
        .maybeSingle();
      const sellerPhone = normalizeKenyanPhone(String(seller_phone || ''));
      isShopOwner = !!shopRow && !!sellerPhone && shopRow.phone === sellerPhone;
    }

    const { tier: serverFeeTier, fee: serverFeeAmount }: { tier: string; fee: number } =
      isShopOwner ? { tier: 'shop', fee: 0 } : getFeeTier(listingPrice);

    // Suppress unused variable warning -- client values are intentionally ignored
    void fee_tier;
    void fee_amount;

    const supabase = createServerClient();

    // ── Payment check ────────────────────────────────────────────────────────
    // Paid listings need EITHER a verified STK push payment (checkout_request_id) OR a
    // manually typed M-Pesa code (admin verifies those by hand, as before).
    let finalMpesaCode: string | null = mpesa_code ? String(mpesa_code).trim().toUpperCase() : null;
    let claimedPaymentId: string | null = null;

    if (serverFeeAmount > 0) {
      if (checkout_request_id) {
        // Atomically claim the payment so one STK payment can only publish one listing
        const admin = createAdminClient();
        const { data: claimed } = await admin
          .from('mpesa_payments')
          .update({ consumed_at: new Date().toISOString() })
          .eq('checkout_request_id', String(checkout_request_id))
          .eq('status', 'paid')
          .is('consumed_at', null)
          .gte('amount', serverFeeAmount)
          .select('id, mpesa_receipt')
          .maybeSingle();

        if (!claimed) {
          return NextResponse.json(
            { error: 'We could not confirm your M-Pesa payment for this listing. If you were charged, enter your M-Pesa code instead.' },
            { status: 402 }
          );
        }
        claimedPaymentId = claimed.id;
        finalMpesaCode = claimed.mpesa_receipt || 'STK-VERIFIED';
      } else if (!finalMpesaCode || finalMpesaCode.length < 6) {
        return NextResponse.json({ error: 'Payment is required to publish this listing.' }, { status: 402 });
      }
    } else {
      finalMpesaCode = null;
    }

    const { data, error } = await supabase
      .from('listings')
      .insert({
        title: title.trim(),
        price: listingPrice,
        category,
        condition,
        description: description?.trim() || null,
        location,
        seller_name: seller_name.trim(),
        seller_phone: seller_phone.trim(),
        seller_whatsapp: seller_whatsapp?.trim() || null,
        seller_email: seller_email?.trim() || null,
        images: Array.isArray(images) ? images : [],
        status: 'live',
        fee_tier: serverFeeTier,       // server-calculated, not client value
        fee_amount: serverFeeAmount,   // server-calculated, not client value
        mpesa_code: finalMpesaCode,
        expires_at: expiresAt.toISOString(),
        // edit_token is set by DB default
      })
      .select()
      .single();

    if (error) {
      // Listing failed: give the seller their paid-for slot back so they can retry
      if (claimedPaymentId) {
        await createAdminClient().from('mpesa_payments').update({ consumed_at: null }).eq('id', claimedPaymentId);
      }
      throw error;
    }

    if (claimedPaymentId) {
      await createAdminClient().from('mpesa_payments').update({ listing_id: data.id }).eq('id', claimedPaymentId);
    }

    // Auto-create seller profile using admin client (fire-and-forget -- non-blocking)
    void (async () => {
      try {
        const rawPhone = (data.seller_phone || '').trim();
        const digits   = rawPhone.replace(/\D/g, '');
        const phone    = digits.startsWith('254') ? digits : digits.startsWith('0') ? '254' + digits.slice(1) : digits;
        const name     = (data.seller_name || '').trim();
        const hood     = (data.location || '').split(',')[0].trim().slice(0, 40) || 'Nairobi';

        if (!phone || !name) return;

        const admin = createAdminClient();

        // Skip if profile already exists for this phone
        const { data: existing } = await admin
          .from('seller_profiles')
          .select('id, profile_slug')
          .eq('phone', phone)
          .single();

        if (existing) return; // already has a profile

        // Build slug: name-neighbourhood
        const slugBase = `${name}-${hood}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 60) || `seller-${Math.random().toString(36).slice(2,8)}`;

        // Ensure uniqueness
        let slug = slugBase;
        const { data: taken } = await admin
          .from('seller_profiles')
          .select('id')
          .eq('profile_slug', slug)
          .single();
        if (taken) slug = `${slugBase}-${Math.random().toString(16).slice(2, 6)}`;

        await admin.from('seller_profiles').insert({
          phone,
          display_name: name,
          neighbourhood: hood,
          profile_slug: slug,
        });
      } catch (profileErr) {
        // Non-critical -- log and continue
        console.error('[seller-profile] auto-create failed:', profileErr);
      }
    })();

    // Feature 1: Notify admin via ntfy.sh (fire-and-forget, never block the response)
    const notifyChannel = process.env.ADMIN_NOTIFY_CHANNEL;
    if (notifyChannel) {
      const priceLabel = data.price === 0 ? 'FREE (donation)' : `KES ${data.price.toLocaleString()}`;
      const feeLabel = data.fee_amount > 0 ? ` | Fee: KES ${data.fee_amount}` : ' | Free listing';
      fetch(`https://ntfy.sh/${notifyChannel}`, {
        method: 'POST',
        headers: {
          'Title': 'New listing is LIVE',
          'Priority': 'high',
          'Tags': 'white_check_mark',
          'Content-Type': 'text/plain',
          'Actions': `view, View listing, ${process.env.NEXT_PUBLIC_APP_URL}/listing/${data.id}; view, Admin, ${process.env.NEXT_PUBLIC_APP_URL}/admin`,
        },
        body: `${data.title} -- ${priceLabel}${feeLabel}\nSeller: ${data.seller_name} (${data.seller_phone})\nLocation: ${data.location}`,
      }).catch(() => { /* silent fail -- notification is best-effort */ });
    }

    // Feature 2: WhatsApp seller confirmation (listing is live immediately)
    void (async () => {
      try {
        const accountSid = process.env.TWILIO_ACCOUNT_SID;
        const authToken  = process.env.TWILIO_AUTH_TOKEN;
        const fromNumber = process.env.TWILIO_WHATSAPP_FROM;
        if (!accountSid || !authToken || !fromNumber) return;

        const rawPhone    = (data.seller_whatsapp || data.seller_phone || '').replace(/\s+/g, '').replace(/\D/g, '');
        const sellerPhone = rawPhone.startsWith('254') ? rawPhone : rawPhone.startsWith('0') ? '254' + rawPhone.slice(1) : rawPhone;
        const appUrl      = process.env.NEXT_PUBLIC_APP_URL || 'https://mytinyverse.co.ke';

        // Fetch edit token for profile setup link
        let profileEditLine = '';
        try {
          const admin = createAdminClient();
          const { data: sp } = await admin
            .from('seller_profiles')
            .select('profile_slug, edit_token')
            .eq('phone', sellerPhone)
            .single();
          if (sp?.edit_token) {
            profileEditLine = `\nSet up your seller profile: ${appUrl}/account/profile?token=${sp.edit_token}`;
          }
        } catch { /* non-critical */ }

        const waBody =
          `Hi ${data.seller_name}, your listing "${data.title}" is now LIVE on MyTinyverse!\n\n` +
          `Share it with buyers: ${appUrl}/listing/${data.id}\n\n` +
          `Buyers will contact you directly on WhatsApp. Keep your phone nearby.` +
          profileEditLine;

        const params = new URLSearchParams({
          To: `whatsapp:+${sellerPhone}`,
          From: fromNumber,
          Body: waBody,
        });

        await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization: 'Basic ' + Buffer.from(`${accountSid}:${authToken}`).toString('base64'),
          },
          body: params.toString(),
        });
      } catch { /* non-critical */ }
    })();

    return NextResponse.json(data, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to create listing';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
