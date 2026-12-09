import { createAdminClient } from '@/lib/supabase-server';
import { phoneKey } from './phone';

export interface KnownSets {
  placeIds: Map<string, { id: string; status: string }>;   // existing prospects by place_id
  prospectPhones: Map<string, { id: string; status: string }>;
  leadPhones: Set<string>;
  shopPhones: Set<string>;
}

/** Load everything a search result could collide with, in 4 cheap queries. */
export async function loadKnownSets(): Promise<KnownSets> {
  const supabase = createAdminClient();
  const [prospects, leads, shops] = await Promise.all([
    supabase.from('lead_prospects').select('id, place_id, phone_e164, status').limit(5000),
    supabase.from('leads').select('phone').not('phone', 'is', null).limit(5000),
    supabase.from('seller_profiles').select('phone').eq('is_shop', true).limit(2000),
  ]);

  const placeIds = new Map<string, { id: string; status: string }>();
  const prospectPhones = new Map<string, { id: string; status: string }>();
  for (const r of prospects.data || []) {
    if (r.place_id) placeIds.set(r.place_id, { id: r.id, status: r.status });
    const k = phoneKey(r.phone_e164);
    if (k) prospectPhones.set(k, { id: r.id, status: r.status });
  }
  const leadPhones = new Set<string>();
  for (const r of leads.data || []) { const k = phoneKey(r.phone); if (k) leadPhones.add(k); }
  const shopPhones = new Set<string>();
  for (const r of shops.data || []) { const k = phoneKey(r.phone); if (k) shopPhones.add(k); }

  return { placeIds, prospectPhones, leadPhones, shopPhones };
}

export type Relation =
  | { kind: 'new' }
  | { kind: 'prospect'; id: string; status: string }
  | { kind: 'lead' }
  | { kind: 'shop' }
  | { kind: 'do_not_contact'; id: string };

/** Why (if at all) a result must not be treated as a fresh prospect. */
export function relate(known: KnownSets, placeId: string, phoneE164: string | null): Relation {
  const byPlace = known.placeIds.get(placeId);
  const k = phoneKey(phoneE164);
  const byPhone = k ? known.prospectPhones.get(k) : undefined;
  const hit = byPlace || byPhone;

  if (hit?.status === 'do_not_contact') return { kind: 'do_not_contact', id: hit.id };
  if (k && known.shopPhones.has(k)) return { kind: 'shop' };
  if (k && known.leadPhones.has(k)) return { kind: 'lead' };
  if (hit) return { kind: 'prospect', id: hit.id, status: hit.status };
  return { kind: 'new' };
}
