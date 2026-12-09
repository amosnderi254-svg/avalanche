/**
 * Shop subscription tiers (finalised pricing, PRD v1.1).
 * Single source of truth: admin screens, shop dashboards and the shop pages read from here.
 * 'starter' is a legacy value from the old pricing: still readable, no longer selectable.
 */

export const SHOP_TIERS = {
  free:   { label: 'Free',   price: 0,   cap: '5 listings' },
  growth: { label: 'Growth', price: 499, cap: '25 listings' },
  pro:    { label: 'Pro',    price: 999, cap: 'Unlimited listings' },
} as const;

export type ShopTier = keyof typeof SHOP_TIERS;

export const FOUNDING_OFFER_DAYS = 90;   // first 10 shops: Growth free for 3 months
export const FOUNDING_OFFER_SLOTS = 10;
export const QUARTERLY_DAYS = 120;       // pay 3 months, get 1 free

export function shopTierLabel(tier: string | null | undefined): string {
  if (!tier) return 'Free';
  if (tier in SHOP_TIERS) return SHOP_TIERS[tier as ShopTier].label;
  if (tier === 'starter') return 'Starter (legacy)';
  return tier.charAt(0).toUpperCase() + tier.slice(1);
}

export function shopTierCap(tier: string | null | undefined): string {
  if (tier && tier in SHOP_TIERS) return SHOP_TIERS[tier as ShopTier].cap;
  if (tier === 'starter') return '30 listings';
  return SHOP_TIERS.free.cap;
}

/** Badge colours: [text, background] */
export function shopTierColors(tier: string | null | undefined): [string, string] {
  if (tier === 'pro')    return ['#7DC243', '#EDF7E2'];
  if (tier === 'growth' || tier === 'starter') return ['#F07828', '#FEF3E8'];
  return ['#8B7355', '#F5F0E8'];
}
