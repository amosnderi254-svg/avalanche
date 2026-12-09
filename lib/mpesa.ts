import axios from 'axios';

/**
 * Daraja (M-Pesa Express / STK push) client.
 *
 * Env vars (set in Vercel, never in code):
 *   MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_PASSKEY
 *   MPESA_SHORTCODE        Till number (PartyB), default 5002337
 *   MPESA_STORE_NUMBER     Optional. Head Office / store number used as BusinessShortCode
 *                          and in the password. Defaults to MPESA_SHORTCODE. Safaricom
 *                          issues a separate store number for some tills at Go Live.
 *   MPESA_ENV              'production' for live money. Anything else = sandbox.
 *   MPESA_CALLBACK_SECRET  Optional but recommended. Appended to the callback URL as ?token=
 *
 * Sandbox ignores your own till: it only works with Safaricom's public test
 * shortcode and PayBill transaction type, so those are forced when not in production.
 */

function config() {
  const sandbox = process.env.MPESA_ENV !== 'production';
  const till = process.env.MPESA_SHORTCODE || '5002337';
  return {
    sandbox,
    baseUrl: sandbox ? 'https://sandbox.safaricom.co.ke' : 'https://api.safaricom.co.ke',
    consumerKey: process.env.MPESA_CONSUMER_KEY,
    consumerSecret: process.env.MPESA_CONSUMER_SECRET,
    passkey: process.env.MPESA_PASSKEY,
    businessShortCode: sandbox ? '174379' : (process.env.MPESA_STORE_NUMBER || till),
    partyB: sandbox ? '174379' : till,
    transactionType: sandbox ? 'CustomerPayBillOnline' : 'CustomerBuyGoodsOnline',
  };
}

export function isMpesaConfigured(): boolean {
  const c = config();
  return !!(c.consumerKey && c.consumerSecret && c.passkey);
}

/** Normalise any Kenyan mobile format to 2547XXXXXXXX / 2541XXXXXXXX, or null if invalid. */
export function normalizeKenyanPhone(input: string): string | null {
  const digits = String(input || '').replace(/\D/g, '');
  let p = digits;
  if (p.startsWith('254')) p = digits;
  else if (p.startsWith('0')) p = '254' + p.slice(1);
  else if (p.length === 9 && /^[71]/.test(p)) p = '254' + p;
  return /^254[71]\d{8}$/.test(p) ? p : null;
}

function timestamp(): string {
  // YYYYMMDDHHmmss
  return new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
}

function password(c: ReturnType<typeof config>, ts: string): string {
  return Buffer.from(`${c.businessShortCode}${c.passkey}${ts}`).toString('base64');
}

export async function getMpesaToken(): Promise<string> {
  const c = config();
  if (!c.consumerKey || !c.consumerSecret || !c.passkey) {
    throw new Error('M-Pesa is not configured (missing MPESA_CONSUMER_KEY / SECRET / PASSKEY)');
  }
  const credentials = Buffer.from(`${c.consumerKey}:${c.consumerSecret}`).toString('base64');
  const { data } = await axios.get(`${c.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${credentials}` },
    timeout: 15000,
  });
  return data.access_token;
}

export async function initiateStkPush({
  phone,
  amount,
  accountRef,
  description,
  callbackUrl,
}: {
  phone: string;       // already normalised (254...)
  amount: number;
  accountRef: string;
  description: string;
  callbackUrl: string;
}) {
  const c = config();
  const token = await getMpesaToken();
  const ts = timestamp();

  const payload = {
    BusinessShortCode: c.businessShortCode,
    Password: password(c, ts),
    Timestamp: ts,
    TransactionType: c.transactionType,
    Amount: Math.ceil(amount),
    PartyA: phone,
    PartyB: c.partyB,
    PhoneNumber: phone,
    CallBackURL: callbackUrl,
    AccountReference: accountRef.slice(0, 12),
    TransactionDesc: description.slice(0, 13),
  };

  const { data } = await axios.post(`${c.baseUrl}/mpesa/stkpush/v1/processrequest`, payload, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 20000,
  });
  return data as {
    MerchantRequestID: string;
    CheckoutRequestID: string;
    ResponseCode: string;
    ResponseDescription: string;
    CustomerMessage: string;
  };
}

export type StkQueryResult =
  | { state: 'paid' }
  | { state: 'failed'; code: number; desc: string }
  | { state: 'pending' };

/**
 * Ask Safaricom directly for the outcome of an STK push. Used to recover when the
 * callback never arrives. Does not return the receipt number.
 */
export async function queryStkStatus(checkoutRequestId: string): Promise<StkQueryResult> {
  const c = config();
  const token = await getMpesaToken();
  const ts = timestamp();
  try {
    const { data } = await axios.post(
      `${c.baseUrl}/mpesa/stkpushquery/v1/query`,
      {
        BusinessShortCode: c.businessShortCode,
        Password: password(c, ts),
        Timestamp: ts,
        CheckoutRequestID: checkoutRequestId,
      },
      { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 }
    );
    const code = Number(data.ResultCode);
    if (Number.isNaN(code)) return { state: 'pending' };
    if (code === 0) return { state: 'paid' };
    return { state: 'failed', code, desc: String(data.ResultDesc || 'Payment failed') };
  } catch {
    // Daraja answers "transaction is being processed" with an HTTP error: still pending
    return { state: 'pending' };
  }
}

/** Safaricom result codes worth telling the seller about in plain words. */
export function friendlyResult(code: number | null | undefined, fallback?: string | null): string {
  switch (code) {
    case 1:    return 'Insufficient M-Pesa balance. Top up and try again.';
    case 1032: return 'You cancelled the payment prompt.';
    case 1037: return 'The prompt timed out. Please try again and enter your PIN within 60 seconds.';
    case 2001: return 'Wrong M-Pesa PIN entered. Please try again.';
    case 1025: case 9999: return 'Could not send the prompt to this number. Check it and try again.';
    default:   return fallback || 'Payment was not completed. Please try again.';
  }
}
