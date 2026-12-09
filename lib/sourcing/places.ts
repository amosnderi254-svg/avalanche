import { checkPhone, type PhoneType } from './phone';
import { scoreProspect } from './scoring';

const ENDPOINT = 'https://places.googleapis.com/v1/places:searchText';

// Phone, website and rating are "Enterprise" fields. They are what makes a result
// contactable, so we request them, but only these fields (field mask controls cost).
const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.websiteUri',
  'places.rating',
  'places.userRatingCount',
  'places.businessStatus',
  'places.types',
  'places.googleMapsUri',
  'nextPageToken',
].join(',');

export function isPlacesConfigured(): boolean {
  return !!process.env.GOOGLE_PLACES_API_KEY;
}

export interface ProspectResult {
  place_id: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  phone_raw: string | null;
  phone_e164: string | null;
  phone_type: PhoneType;
  website: string | null;
  maps_url: string | null;
  rating: number | null;
  review_count: number | null;
  business_status: string | null;
  fit_score: number;
  fit_reasons: string[];
}

export interface SearchParams {
  query: string;
  area: string;
  lat?: number;
  lng?: number;
  radiusM?: number;
  pageToken?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapPlace(p: any): ProspectResult | null {
  if (!p?.id) return null;
  const name: string = p.displayName?.text || '';
  if (!name) return null;

  const phone = checkPhone(p.internationalPhoneNumber || p.nationalPhoneNumber);
  const fit = scoreProspect({
    name,
    types: p.types,
    phoneType: phone.type,
    businessStatus: p.businessStatus,
    rating: p.rating,
    reviewCount: p.userRatingCount,
    website: p.websiteUri,
  });
  if (fit.excluded) return null;

  return {
    place_id: p.id,
    name,
    address: p.formattedAddress || null,
    lat: p.location?.latitude ?? null,
    lng: p.location?.longitude ?? null,
    phone_raw: phone.raw,
    phone_e164: phone.e164,
    phone_type: phone.type,
    website: p.websiteUri || null,
    maps_url: p.googleMapsUri || null,
    rating: typeof p.rating === 'number' ? p.rating : null,
    review_count: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
    business_status: p.businessStatus || null,
    fit_score: fit.score,
    fit_reasons: fit.reasons,
  };
}

export async function searchPlaces(params: SearchParams): Promise<{ results: ProspectResult[]; nextPageToken: string | null }> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error('GOOGLE_PLACES_API_KEY is not set');

  const body: Record<string, unknown> = {
    textQuery: `${params.query} in ${params.area}`,
    regionCode: 'KE',
    languageCode: 'en',
    pageSize: 20,
  };
  if (params.pageToken) body.pageToken = params.pageToken;
  if (typeof params.lat === 'number' && typeof params.lng === 'number') {
    body.locationBias = {
      circle: {
        center: { latitude: params.lat, longitude: params.lng },
        radius: Math.min(Math.max(params.radiusM ?? 3000, 500), 20000),
      },
    };
  }

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': FIELD_MASK,
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    console.error('[sourcing] Places error', res.status, text.slice(0, 300));
    throw new Error(
      res.status === 403 || res.status === 400
        ? 'Google Places rejected the request. Check that Places API (New) is enabled and billing is on for the key.'
        : `Google Places error (${res.status})`
    );
  }

  const data = await res.json();
  const results = ((data.places || []) as unknown[])
    .map(mapPlace)
    .filter((r): r is ProspectResult => !!r);
  return { results, nextPageToken: data.nextPageToken || null };
}
