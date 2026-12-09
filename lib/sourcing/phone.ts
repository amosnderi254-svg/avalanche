// Kept dependency-free so the admin UI can import this without pulling server code.
function normalizeKenyanMobile(input: string): string | null {
  const digits = String(input || '').replace(/\D/g, '');
  let p = digits;
  if (p.startsWith('254')) p = digits;
  else if (p.startsWith('0')) p = '254' + p.slice(1);
  else if (p.length === 9 && /^[71]/.test(p)) p = '254' + p;
  return /^254[71]\d{8}$/.test(p) ? p : null;
}

export type PhoneType = 'mobile' | 'landline' | 'unknown';

export interface PhoneCheck {
  e164: string | null;   // 2547XXXXXXXX, only for valid Kenyan mobiles
  type: PhoneType;
  raw: string | null;
}

/**
 * Classify a phone string as returned by a places provider.
 * Kenyan mobiles are 07XX / 01XX (WhatsApp-able). Landlines (020..., 04x...) are
 * valid numbers but can't be reached on WhatsApp, so they are flagged separately.
 */
export function checkPhone(input?: string | null): PhoneCheck {
  const raw = input?.trim() || null;
  if (!raw) return { e164: null, type: 'unknown', raw: null };

  const mobile = normalizeKenyanMobile(raw);
  if (mobile) return { e164: mobile, type: 'mobile', raw };

  const digits = raw.replace(/\D/g, '');
  // +254 20 xxx xxxx, 020 xxx xxxx, 041 xxx xxxx etc.: Kenyan landline
  if (/^(254|0)[2-6]\d{7,8}$/.test(digits)) return { e164: null, type: 'landline', raw };

  return { e164: null, type: 'unknown', raw };
}

/** Comparable key for dedupe across formats (last 9 digits). */
export function phoneKey(input?: string | null): string | null {
  const d = String(input || '').replace(/\D/g, '');
  return d.length >= 9 ? d.slice(-9) : null;
}
