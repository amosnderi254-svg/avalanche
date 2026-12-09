import type { PhoneType } from './phone';

export interface ScoreInput {
  name: string;
  types?: string[];
  phoneType: PhoneType;
  businessStatus?: string | null;
  rating?: number | null;
  reviewCount?: number | null;
  website?: string | null;
}

export interface FitScore {
  score: number;        // 0..100
  reasons: string[];    // short human-readable positives and flags
  excluded: boolean;    // permanently closed: never worth a message
}

// Large chains and non-targets: they will not onboard on a founder's WhatsApp.
const CHAIN_RE = /\b(carrefour|naivas|quickmart|tuskys|chandarana|game stores?|toys\s?r\s?us|mr price|woolworths|decathlon|lc waikiki|jumia|kilimall|shoprite|pep(?:\s?stores?)?|mothercare)\b/i;
// Words that say "kids", in English / Swahili / Sheng.
const KIDS_RE = /\b(kids?|child(?:ren)?|baby|babies|toddlers?|infants?|watoto|mtoto|toto|junior|tiny|little|nursery|school uniforms?|toys?|playhouse)\b/i;
const SECOND_HAND_RE = /\b(mitumba|second[\s-]?hand|thrift|pre[\s-]?loved|used|gently|resale|bales?)\b/i;
const RELEVANT_TYPES = ['clothing_store', 'toy_store', 'baby_store', 'children_store', 'shoe_store', 'thrift_store', 'second_hand_store', 'store'];

export function scoreProspect(p: ScoreInput): FitScore {
  const reasons: string[] = [];
  let score = 0;

  if (p.businessStatus === 'CLOSED_PERMANENTLY') {
    return { score: 0, reasons: ['Permanently closed'], excluded: true };
  }
  if (p.businessStatus === 'CLOSED_TEMPORARILY') {
    score -= 15;
    reasons.push('Temporarily closed');
  }

  // Reachability is the biggest factor: a WhatsApp-able number is the whole point.
  if (p.phoneType === 'mobile') { score += 35; reasons.push('Mobile number (WhatsApp-able)'); }
  else if (p.phoneType === 'landline') { score += 8; reasons.push('Landline only (call, not WhatsApp)'); }
  else { reasons.push('No phone found'); }

  const nameHit   = KIDS_RE.test(p.name);
  const secondHit = SECOND_HAND_RE.test(p.name);
  if (secondHit) { score += 25; reasons.push('Second-hand / mitumba in name'); }
  if (nameHit)   { score += 20; reasons.push('Kids / baby focus in name'); }

  const typeHit = (p.types || []).some(t => RELEVANT_TYPES.includes(t));
  if (typeHit) { score += 8; reasons.push('Relevant store category'); }

  if (CHAIN_RE.test(p.name)) { score -= 30; reasons.push('Looks like a large chain'); }

  // Active but small: a few reviews means customers exist; thousands means a big brand.
  const rc = p.reviewCount ?? 0;
  if (rc >= 3 && rc <= 250) { score += 8; reasons.push('Active small business'); }
  else if (rc > 800)        { score -= 10; reasons.push('Very high traffic, likely a larger brand'); }

  if ((p.rating ?? 0) >= 4) { score += 4; reasons.push('Well rated'); }

  // Independent sellers without a website are the ones a free marketplace helps most.
  if (!p.website) { score += 8; reasons.push('No website (needs a storefront)'); }

  return { score: Math.max(0, Math.min(100, score)), reasons, excluded: false };
}

export function fitLabel(score: number): 'hot' | 'warm' | 'cold' {
  return score >= 65 ? 'hot' : score >= 40 ? 'warm' : 'cold';
}
