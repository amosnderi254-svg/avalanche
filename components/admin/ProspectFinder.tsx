'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildPitch, whatsappLink } from '@/lib/sourcing/outreach';
import { fitLabel } from '@/lib/sourcing/scoring';
import { MIGRATION_SQL } from '@/lib/sourcing/migration-sql';

/* ───────────────────────── types ───────────────────────── */

type Relation =
  | { kind: 'new' }
  | { kind: 'prospect'; id: string; status: string }
  | { kind: 'lead' }
  | { kind: 'shop' }
  | { kind: 'do_not_contact'; id: string };

interface Result {
  place_id: string; name: string; address: string | null; lat: number | null; lng: number | null;
  phone_raw: string | null; phone_e164: string | null; phone_type: 'mobile' | 'landline' | 'unknown';
  website: string | null; maps_url: string | null; rating: number | null; review_count: number | null;
  business_status: string | null; fit_score: number; fit_reasons: string[]; relation: Relation;
}

interface Prospect {
  id: string; place_id: string | null; name: string; address: string | null; area: string | null;
  phone_e164: string | null; phone_raw: string | null; phone_type: 'mobile' | 'landline' | 'unknown' | null;
  website: string | null; maps_url: string | null; rating: number | null; review_count: number | null;
  fit_score: number; fit_reasons: string[]; status: string; notes: string | null;
  contacted_at: string | null; replied_at: string | null; created_at: string;
}

type Sheet =
  | { type: 'msg'; p: Prospect }
  | { type: 'menu'; p: Prospect }
  | { type: 'note'; p: Prospect }
  | null;

export type FinderView = 'discover' | 'outreach';

interface Props {
  pin: string;
  view: FinderView;
  hidden?: boolean;
  onNavigate: (v: FinderView | 'leads') => void;
  onLeadConverted: () => void;
  onActiveCount: (n: number) => void;
}

/* ───────────────────────── constants ───────────────────────── */

const KEYWORDS = ['Kids clothes', 'Baby shop', 'Toy shop', 'Mitumba kids', 'School uniforms', 'Children shoes'];
const AREAS = ['Kilimani, Nairobi', 'Westlands, Nairobi', 'Eastleigh, Nairobi', 'Kasarani, Nairobi', 'Githurai, Nairobi', 'Rongai', 'Thika Road, Nairobi', 'Ngong Road, Nairobi'];
const FIT_COLOR = { hot: '#3E9B3E', warm: '#F0A028', cold: '#B8AD9C' } as const;
const FIT_TEXT  = { hot: 'Strong fit', warm: 'Good fit', cold: 'Low fit' } as const;

type Stage = 'shortlisted' | 'contacted' | 'replied' | 'archive';

/* ───────────────────────── tiny icons ───────────────────────── */

function Icon({ d, size = 18, stroke = 2 }: { d: string; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const I = {
  search: 'M21 21l-4.3-4.3M11 18a7 7 0 100-14 7 7 0 000 14z',
  pin: 'M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  locate: 'M12 2v3M12 19v3M2 12h3M19 12h3M12 17a5 5 0 100-10 5 5 0 000 10z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  check: 'M20 6L9 17l-5-5',
  chat: 'M21 12a8 8 0 01-11.6 7.1L3 21l1.9-5.4A8 8 0 1121 12z',
  phone: 'M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1.9.4 1.8.7 2.7a2 2 0 01-.5 2.1L8.1 9.8a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.7.7a2 2 0 011.7 2z',
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.3-6.2 3.3L7 14.2 2 9.3l6.9-1L12 2z',
  plus: 'M12 5v14M5 12h14',
  x: 'M18 6L6 18M6 6l12 12',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5h13l3.5 7v6a2 2 0 01-2 2H4a2 2 0 01-2-2v-6l3.5-7z',
  db: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 11-7.8 7.8 5.5 5.5 0 017.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4',
};

/* ───────────────────────── helpers ───────────────────────── */

function ago(iso: string | null): string {
  if (!iso) return '';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}
function daysSince(iso: string | null): number {
  return iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000) : 0;
}

function ScoreRing({ score }: { score: number }) {
  const fit = fitLabel(score);
  const r = 19, c = 2 * Math.PI * r;
  return (
    <div title={FIT_TEXT[fit]} style={{ position: 'relative', width: 46, height: 46 }}>
      <svg width="46" height="46" viewBox="0 0 46 46" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="23" cy="23" r={r} fill="none" stroke="#F0EBE2" strokeWidth="4" />
        <circle cx="23" cy="23" r={r} fill="none" stroke={FIT_COLOR[fit]} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(4, score) / 100)} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700 }}>{score}</div>
    </div>
  );
}

function Reach({ type, raw }: { type: 'mobile' | 'landline' | 'unknown' | null; raw: string | null }) {
  if (type === 'mobile') return <span className="pf-reach ok"><Icon d={I.check} size={15} stroke={2.6} />{raw} <span style={{ fontWeight: 500, color: '#8B7355' }}>WhatsApp</span></span>;
  if (type === 'landline') return <span className="pf-reach call"><Icon d={I.phone} size={14} />{raw} <span style={{ fontWeight: 500, color: '#8B7355' }}>call only</span></span>;
  return <span className="pf-reach none">No phone listed</span>;
}

/* ───────────────────────── sheet shell ───────────────────────── */

export function SheetShell({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="pf-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="pf-sheet" onClick={e => e.stopPropagation()}>
        <div className="grab" />
        {children}
      </div>
    </div>
  );
}

/* ───────────────────────── main component ───────────────────────── */

export default function ProspectFinder({ pin, view, hidden, onNavigate, onLeadConverted, onActiveCount }: Props) {
  const headers = useMemo(() => ({ 'x-admin-pin': pin, 'Content-Type': 'application/json' }), [pin]);

  // setup status
  const [setup, setSetup] = useState<{ tables: boolean; key: boolean } | null>(null);

  // search
  const [keyword, setKeyword]     = useState(KEYWORDS[0]);
  const [area, setArea]           = useState('Kilimani, Nairobi');
  const [coords, setCoords]       = useState<{ lat: number; lng: number } | null>(null);
  const [radiusM, setRadiusM]     = useState(3000);
  const [results, setResults]     = useState<Result[]>([]);
  const [nextToken, setNextToken] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched]   = useState(false);
  const [formOpen, setFormOpen]   = useState(true);
  const [reach, setReach]         = useState<'mobile' | 'landline' | 'all'>('mobile');
  const [open, setOpen]           = useState<string>('');
  const resultsRef = useRef<HTMLDivElement>(null);

  // outreach
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [loadedP, setLoadedP]     = useState(false);
  const [stage, setStage]         = useState<Stage>('shortlisted');
  const [sheet, setSheet]         = useState<Sheet>(null);
  const [busy, setBusy]           = useState('');
  const [toast, setToast]         = useState<{ text: string; err?: boolean } | null>(null);

  const say = useCallback((text: string, err = false) => {
    setToast({ text, err });
    setTimeout(() => setToast(t => (t && t.text === text ? null : t)), 3800);
  }, []);

  /* ── data loading ── */
  const loadStatus = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/sourcing/status', { headers });
      if (r.ok) { const d = await r.json(); setSetup({ tables: !!d.tables_ready, key: !!d.places_configured }); }
    } catch { /* leave null: UI falls back to per-action errors */ }
  }, [headers]);

  const loadProspects = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/sourcing/prospects', { headers });
      const d = await r.json();
      if (r.ok) { setProspects(d.prospects || []); setLoadedP(true); }
      else if (d.code === 'not_migrated') setSetup(s => ({ tables: false, key: s?.key ?? true }));
      else say(d.error || 'Could not load your pipeline', true);
    } catch { say('Network error', true); }
  }, [headers, say]);

  useEffect(() => { loadStatus(); loadProspects(); }, [loadStatus, loadProspects]);

  const activeCount = prospects.filter(p => ['shortlisted', 'contacted', 'replied'].includes(p.status)).length;
  useEffect(() => { onActiveCount(activeCount); }, [activeCount, onActiveCount]);

  /* ── search ── */
  async function runSearch(token?: string) {
    if (!keyword.trim() || !area.trim()) { say('Enter what to find and where', true); return; }
    setSearching(true);
    if (!token) { setFormOpen(false); setOpen(''); }
    try {
      const r = await fetch('/api/admin/sourcing/search', {
        method: 'POST', headers,
        body: JSON.stringify({ query: keyword, area, lat: coords?.lat, lng: coords?.lng, radiusM, pageToken: token }),
      });
      const d = await r.json();
      if (!r.ok) {
        if (d.code === 'not_configured') setSetup(s => ({ tables: s?.tables ?? true, key: false }));
        else say(d.error || 'Search failed', true);
        if (!token) setFormOpen(true);
        return;
      }
      setResults(prev => (token ? [...prev, ...d.results] : d.results));
      setNextToken(d.nextPageToken || null);
      setSearched(true);
      if (!token) {
        const hasMobile = (d.results as Result[]).some(x => x.phone_type === 'mobile');
        setReach(hasMobile ? 'mobile' : 'all');
        setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      }
    } catch { say('Network error', true); if (!token) setFormOpen(true); }
    finally { setSearching(false); }
  }

  function useMyLocation() {
    if (!navigator.geolocation) { say('Location is not available in this browser', true); return; }
    navigator.geolocation.getCurrentPosition(
      pos => { setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setArea('Near me'); say('Using your location'); },
      () => say('Location is blocked. Type an area instead.', true),
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  /* ── prospect actions ── */
  async function shortlist(r: Result) {
    setBusy(r.place_id);
    try {
      const res = await fetch('/api/admin/sourcing/prospects', {
        method: 'POST', headers, body: JSON.stringify({ ...r, area: coords ? 'Near me' : area }),
      });
      const d = await res.json();
      if (res.ok) {
        setResults(prev => prev.map(x => x.place_id === r.place_id ? { ...x, relation: { kind: 'prospect', id: d.prospect.id, status: 'shortlisted' } } : x));
        say(`${r.name} added to Outreach`);
        loadProspects();
      } else if (d.code === 'not_migrated') { setSetup(s => ({ tables: false, key: s?.key ?? true })); }
      else say(d.error || 'Could not save', true);
    } catch { say('Network error', true); }
    finally { setBusy(''); }
  }

  async function patch(p: Prospect, body: Record<string, unknown>, okText?: string) {
    setBusy(p.id);
    try {
      const res = await fetch(`/api/admin/sourcing/prospects/${p.id}`, { method: 'PATCH', headers, body: JSON.stringify(body) });
      const d = await res.json();
      if (!res.ok) say(d.error || 'Update failed', true);
      else if (okText) say(okText);
      await loadProspects();
      return res.ok;
    } catch { say('Network error', true); return false; }
    finally { setBusy(''); }
  }

  async function convert(p: Prospect) {
    setBusy(p.id);
    try {
      const res = await fetch(`/api/admin/sourcing/prospects/${p.id}/convert`, { method: 'POST', headers });
      const d = await res.json();
      if (res.ok) { say('Converted. Follow-ups start tomorrow at 9am.'); onLeadConverted(); }
      else say(d.error || 'Convert failed', true);
      await loadProspects();
    } catch { say('Network error', true); }
    finally { setBusy(''); }
  }

  function sendWhatsApp(p: Prospect, text: string) {
    const link = whatsappLink(p.phone_e164, text);
    if (!link) return;
    window.open(link, '_blank', 'noopener');
    if (p.status === 'shortlisted') patch(p, { status: 'contacted' });
    setSheet(null);
  }

  /* ───────── setup cards ───────── */

  const tablesCard = setup && !setup.tables && (
    <div className="pf-card pf-setup">
      <div className="pf-row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <div style={{ width: 40, height: 40, borderRadius: 12, background: '#FFF4EE', color: '#F07828', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Icon d={I.db} /></div>
        <div>
          <div className="pf-title">One-time database setup</div>
          <div className="pf-sub">Find Prospects needs two small tables. It takes about a minute.</div>
        </div>
      </div>
      <ol className="pf-steps">
        <li><span>Tap <b>Copy setup SQL</b> below.</span></li>
        <li><span>Open Supabase, then <b>SQL Editor</b>, paste, and tap <b>Run</b>.</span></li>
        <li><span>Come back here and tap <b>I have run it</b>.</span></li>
      </ol>
      <div className="pf-stack" style={{ gap: 10 }}>
        <button className="pf-btn primary block" onClick={async () => {
          try { await navigator.clipboard.writeText(MIGRATION_SQL); say('SQL copied'); } catch { say('Copy failed. Open the SQL below and select it.', true); }
        }}><Icon d={I.copy} /> Copy setup SQL</button>
        <button className="pf-btn ghost block" onClick={async () => { await loadStatus(); await loadProspects(); }}>I have run it</button>
        <details>
          <summary style={{ fontSize: 13, color: '#8B7355', cursor: 'pointer', padding: '4px 0' }}>Preview the SQL</summary>
          <pre className="pf-code" style={{ marginTop: 8 }}>{MIGRATION_SQL}</pre>
        </details>
      </div>
    </div>
  );

  const keyCard = setup && !setup.key && (
    <div className="pf-card pf-setup">
      <div className="pf-row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <div style={{ width: 40, height: 40, borderRadius: 12, background: '#FFF4EE', color: '#F07828', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Icon d={I.key} /></div>
        <div>
          <div className="pf-title">Connect Google Places to search</div>
          <div className="pf-sub">Searching needs a Google Maps key. Shortlisting and outreach work without it.</div>
        </div>
      </div>
      <ol className="pf-steps">
        <li><span>In Google Cloud, enable <b>Places API (New)</b> and turn on billing.</span></li>
        <li><span>Create an API key restricted to that API.</span></li>
        <li><span>In Vercel, add it as <b>GOOGLE_PLACES_API_KEY</b> and redeploy.</span></li>
      </ol>
      <button className="pf-btn ghost block" onClick={loadStatus}>Check again</button>
    </div>
  );

  /* ───────── DISCOVER ───────── */

  const counts = {
    mobile: results.filter(r => r.phone_type === 'mobile').length,
    landline: results.filter(r => r.phone_type === 'landline').length,
    all: results.length,
  };
  const shown = results.filter(r => reach === 'all' ? true : r.phone_type === reach);

  const discover = (
    <div className="pf-stack" style={{ gap: 14 }}>
      {tablesCard}
      {keyCard}

      {!searched || formOpen ? (
        <div className="pf-card pf-stack" style={{ gap: 16 }}>
          <div>
            <p className="pf-label">What are you looking for?</p>
            <label className="pf-field">
              <Icon d={I.search} />
              <input value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="e.g. baby clothes" enterKeyHint="search"
                onKeyDown={e => { if (e.key === 'Enter') runSearch(); }} />
            </label>
            <div className="pf-scroll" style={{ marginTop: 10 }}>
              {KEYWORDS.map(k => <button key={k} className="pf-chip" aria-pressed={keyword === k} onClick={() => setKeyword(k)}>{k}</button>)}
            </div>
          </div>

          <div>
            <p className="pf-label">Where?</p>
            <div className="pf-row">
              <label className="pf-field" style={{ flex: 1, minWidth: 0 }}>
                <Icon d={I.pin} />
                <input value={area} onChange={e => { setArea(e.target.value); setCoords(null); }} placeholder="Area, estate or town" enterKeyHint="search"
                  onKeyDown={e => { if (e.key === 'Enter') runSearch(); }} />
              </label>
              <button className="pf-icon-btn" style={{ height: 50, width: 50, ...(coords ? { borderColor: '#F07828', color: '#F07828', background: '#FFF4EE' } : {}) }} onClick={useMyLocation} aria-label="Use my location"><Icon d={I.locate} /></button>
            </div>
            <div className="pf-scroll" style={{ marginTop: 10 }}>
              {AREAS.map(a => <button key={a} className="pf-chip" aria-pressed={area === a && !coords} onClick={() => { setArea(a); setCoords(null); }}>{a.split(',')[0]}</button>)}
            </div>
            {coords && (
              <div className="pf-row" style={{ marginTop: 10, fontSize: 13, color: '#8B7355' }}>
                Within
                <select value={radiusM} onChange={e => setRadiusM(Number(e.target.value))} style={{ height: 36, borderRadius: 10, border: '1.5px solid #E7DFD2', padding: '0 8px', font: '500 14px Outfit, sans-serif', background: '#fff' }}>
                  {[1000, 2000, 3000, 5000, 10000].map(m => <option key={m} value={m}>{m / 1000} km</option>)}
                </select>
                of you
              </div>
            )}
          </div>

          <button className="pf-btn primary block" onClick={() => runSearch()} disabled={searching || (!!setup && !setup.key)}>
            <Icon d={I.search} /> {searching ? 'Searching…' : 'Find businesses'}
          </button>
          {!searched && <p className="pf-sub" style={{ textAlign: 'center', margin: '-4px 0 0' }}>We check every number, rank by fit and flag duplicates.</p>}
        </div>
      ) : (
        <button className="pf-summary" onClick={() => setFormOpen(true)}>
          <Icon d={I.search} />
          <span className="t">{keyword} · {coords ? 'Near me' : area.split(',')[0]}</span>
          <span className="e">Edit</span>
        </button>
      )}

      <div ref={resultsRef} style={{ scrollMarginTop: 8 }} />

      {searching && !results.length && <div className="pf-stack"><div className="pf-skel" /><div className="pf-skel" /><div className="pf-skel" /></div>}

      {searched && (
        <>
          <div className="pf-row" style={{ justifyContent: 'space-between' }}>
            <div className="pf-title">{shown.length} {shown.length === 1 ? 'business' : 'businesses'}</div>
            <div className="pf-sub">best fit first</div>
          </div>
          <div className="pf-scroll" style={{ marginTop: -4 }}>
            <button className="pf-chip" aria-pressed={reach === 'mobile'} onClick={() => setReach('mobile')}>WhatsApp ready · {counts.mobile}</button>
            <button className="pf-chip" aria-pressed={reach === 'landline'} onClick={() => setReach('landline')}>Call only · {counts.landline}</button>
            <button className="pf-chip" aria-pressed={reach === 'all'} onClick={() => setReach('all')}>All · {counts.all}</button>
          </div>

          {shown.length === 0 && !searching && (
            <div className="pf-card pf-empty">
              <div className="big"><Icon d={I.search} size={26} /></div>
              <div className="pf-title">Nothing here</div>
              <p className="pf-sub" style={{ margin: '4px 0 0' }}>Try another keyword, a nearby area, or switch the filter above.</p>
            </div>
          )}

          <div className="pf-grid">
            {shown.map(r => {
              const isOpen = open === r.place_id;
              const rel = r.relation;
              const fit = fitLabel(r.fit_score);
              const topReasons = r.fit_reasons.filter(x => !/mobile|phone|landline/i.test(x)).slice(0, 2);
              return (
                <div key={r.place_id} className={`pf-card ${rel.kind === 'new' ? '' : 'dim'}`}>
                  <div className="pf-res" onClick={() => setOpen(isOpen ? '' : r.place_id)} style={{ cursor: 'pointer' }}>
                    <ScoreRing score={r.fit_score} />
                    <div style={{ minWidth: 0 }}>
                      <div className="pf-name">{r.name}</div>
                      <div className="pf-meta">{r.address?.replace(/, Kenya$/, '') || ''}</div>
                      <div className="pf-line"><Reach type={r.phone_type} raw={r.phone_raw} /></div>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="pf-more">
                      <div className="pf-sub"><b style={{ color: FIT_COLOR[fit] }}>{FIT_TEXT[fit]}.</b> Why:</div>
                      <div className="pf-tags">{r.fit_reasons.map(x => <span key={x} className="pf-tag">{x}</span>)}</div>
                      <div className="pf-line" style={{ marginTop: 0, color: '#5C4A36' }}>
                        {r.rating != null && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon d={I.star} size={14} />{r.rating}{r.review_count != null && ` (${r.review_count} reviews)`}</span>}
                      </div>
                      <div className="pf-links">
                        {r.website && <a href={r.website} target="_blank" rel="noopener noreferrer">Website ↗</a>}
                        {r.maps_url && <a href={r.maps_url} target="_blank" rel="noopener noreferrer">Google Maps ↗</a>}
                      </div>
                    </div>
                  )}

                  <div className="pf-foot">
                    <div className="grow">
                      {!isOpen && topReasons.length > 0 && rel.kind === 'new' && (
                        <button className="pf-expand" onClick={() => setOpen(r.place_id)}>{topReasons[0]}{r.fit_reasons.length > 1 ? ` +${r.fit_reasons.length - 1} more` : ''}</button>
                      )}
                      {rel.kind === 'shop' && <span className="pf-pill ok">Already a shop</span>}
                      {rel.kind === 'lead' && <span className="pf-pill info">Already a lead</span>}
                      {rel.kind === 'prospect' && <span className="pf-pill warn">In Outreach</span>}
                      {rel.kind === 'do_not_contact' && <span className="pf-pill bad">Opted out</span>}
                    </div>
                    {rel.kind === 'new' && (
                      <button className="pf-btn primary sm" disabled={busy === r.place_id} onClick={() => shortlist(r)}>
                        <Icon d={I.plus} size={16} stroke={2.6} /> Shortlist
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {searching && <div className="pf-skel" />}
          {nextToken && !searching && (
            <button className="pf-btn ghost block" onClick={() => runSearch(nextToken)}>Load more results</button>
          )}
        </>
      )}
    </div>
  );

  /* ───────── OUTREACH ───────── */

  const by = (s: string) => prospects.filter(p => p.status === s);
  const archive = prospects.filter(p => ['converted', 'skipped', 'do_not_contact'].includes(p.status));
  const list: Prospect[] = stage === 'archive' ? archive : by(stage);

  const stageTabs: { id: Stage; label: string; n: number }[] = [
    { id: 'shortlisted', label: 'To contact', n: by('shortlisted').length },
    { id: 'contacted',   label: 'Waiting',    n: by('contacted').length },
    { id: 'replied',     label: 'Replied',    n: by('replied').length },
    { id: 'archive',     label: 'Archive',    n: archive.length },
  ];

  const emptyCopy: Record<Stage, { t: string; s: string }> = {
    shortlisted: { t: 'No one to contact yet', s: 'Search an area and shortlist the businesses that fit.' },
    contacted:   { t: 'No one waiting on a reply', s: 'Businesses you have messaged show up here.' },
    replied:     { t: 'No replies yet', s: 'When someone replies, move them here and convert them to a lead.' },
    archive:     { t: 'Archive is empty', s: 'Skipped, opted-out and converted businesses live here.' },
  };

  const outreach = (
    <div className="pf-stack" style={{ gap: 14 }}>
      {tablesCard}

      <div className="pf-seg" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }} role="tablist">
        {stageTabs.map(t => (
          <button key={t.id} role="tab" aria-selected={stage === t.id} onClick={() => setStage(t.id)}>
            <b>{t.n}</b>{t.label}
          </button>
        ))}
      </div>

      {loadedP && list.length === 0 && (
        <div className="pf-card pf-empty">
          <div className="big"><Icon d={I.inbox} size={26} /></div>
          <div className="pf-title">{emptyCopy[stage].t}</div>
          <p className="pf-sub" style={{ margin: '4px 0 14px' }}>{emptyCopy[stage].s}</p>
          {stage === 'shortlisted' && <button className="pf-btn primary sm" onClick={() => onNavigate('discover')}><Icon d={I.search} size={16} /> Find businesses</button>}
        </div>
      )}

      <div className="pf-grid">
        {list.map(p => {
          const isBusy = busy === p.id;
          const waiting = daysSince(p.contacted_at);
          const canWA = !!p.phone_e164;
          return (
            <div key={p.id} className="pf-card">
              <div className="pf-row" style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="pf-name">{p.name}</div>
                  <div className="pf-meta">{[p.area?.split(',')[0], p.phone_raw].filter(Boolean).join(' · ')}</div>
                </div>
                {stage === 'archive'
                  ? <span className={`pf-pill ${p.status === 'converted' ? 'ok' : p.status === 'do_not_contact' ? 'bad' : 'mute'}`}>{p.status === 'converted' ? 'Converted' : p.status === 'do_not_contact' ? 'Opted out' : 'Skipped'}</span>
                  : <button className="pf-icon-btn plain" aria-label="More actions" onClick={() => setSheet({ type: 'menu', p })}><Icon d={I.more} size={22} stroke={2.6} /></button>}
              </div>

              {p.status === 'contacted' && (
                <div className={`pf-pill ${waiting >= 3 ? 'warn' : 'mute'}`} style={{ marginTop: 10 }}>
                  Messaged {ago(p.contacted_at)}{waiting >= 3 ? ' · time to nudge' : ''}
                </div>
              )}
              {p.notes && <div className="pf-sub" style={{ marginTop: 10, fontStyle: 'italic' }}>“{p.notes.length > 90 ? p.notes.slice(0, 90) + '…' : p.notes}”</div>}

              <div className="pf-stack" style={{ marginTop: 12, gap: 8, opacity: isBusy ? 0.6 : 1 }}>
                {p.status === 'shortlisted' && (canWA
                  ? <button className="pf-btn wa block" onClick={() => setSheet({ type: 'msg', p })}><Icon d={I.chat} /> Message on WhatsApp</button>
                  : <button className="pf-btn ghost block" onClick={() => patch(p, { status: 'contacted' }, 'Marked as called')}><Icon d={I.phone} /> I called them</button>)}

                {p.status === 'contacted' && (
                  <div className="pf-row">
                    {canWA && <button className="pf-btn ghost" style={{ flex: 1 }} onClick={() => setSheet({ type: 'msg', p })}><Icon d={I.chat} size={16} /> Open chat</button>}
                    <button className="pf-btn ok" style={{ flex: 1 }} onClick={() => patch(p, { status: 'replied' }, 'Great. Convert them when ready.')}><Icon d={I.check} size={16} stroke={2.6} /> They replied</button>
                  </div>
                )}

                {p.status === 'replied' && (
                  <button className="pf-btn primary block" onClick={() => convert(p)}>Convert to lead</button>
                )}

                {stage === 'archive' && p.status === 'skipped' && (
                  <button className="pf-btn ghost block sm" onClick={() => patch(p, { status: 'shortlisted' }, 'Restored')}>Restore</button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {list.length > 0 && stage !== 'archive' && (
        <p className="pf-sub" style={{ textAlign: 'center', fontSize: 12 }}>
          Messages open in your own WhatsApp and you press send. If someone says STOP, choose Opt out from the ⋯ menu.
        </p>
      )}
    </div>
  );

  /* ───────── sheets ───────── */

  const sheetEl = sheet && (
    <SheetShell onClose={() => setSheet(null)}>
      {sheet.type === 'msg' && <MessageSheet p={sheet.p} onSend={t => sendWhatsApp(sheet.p, t)} say={say} />}
      {sheet.type === 'note' && <NoteSheet p={sheet.p} onSave={async t => { if (await patch(sheet.p, { notes: t }, 'Note saved')) setSheet(null); }} />}
      {sheet.type === 'menu' && (
        <>
          <h3>{sheet.p.name}</h3>
          <div className="pf-sub">{sheet.p.phone_raw || 'No phone listed'}</div>
          <div className="pf-menu">
            <button onClick={() => setSheet({ type: 'note', p: sheet.p })}>{sheet.p.notes ? 'Edit note' : 'Add a note'}<small>Who you spoke to, what they sell</small></button>
            {sheet.p.status === 'contacted' && <button onClick={() => { patch(sheet.p, { status: 'shortlisted' }); setSheet(null); }}>Move back to To contact<small>Undo “messaged”</small></button>}
            <button onClick={() => { patch(sheet.p, { status: 'skipped' }, 'Skipped'); setSheet(null); }}>Skip<small>Not a good fit. You can restore later.</small></button>
            <button className="bad" onClick={() => { patch(sheet.p, { status: 'do_not_contact' }, 'Opted out. They will not appear again.'); setSheet(null); }}>Opt out<small>They asked to stop. Never contact again.</small></button>
          </div>
        </>
      )}
    </SheetShell>
  );

  return (
    <div className="pf" hidden={hidden}>
      {view === 'discover' ? discover : outreach}
      {sheetEl}
      {toast && <div className={`pf-toast ${toast.err ? 'err' : ''}`} role="status">{toast.text}</div>}
    </div>
  );
}

/* ───────────────────────── sheet bodies ───────────────────────── */

function MessageSheet({ p, onSend, say }: { p: Prospect; onSend: (text: string) => void; say: (t: string, err?: boolean) => void }) {
  const [lang, setLang] = useState<'en' | 'sw'>('en');
  const make = (l: 'en' | 'sw') => buildPitch({ businessName: p.name, area: p.area, lang: l });
  const [text, setText] = useState(make('en'));
  return (
    <>
      <h3>Message {p.name}</h3>
      <div className="pf-sub">To {p.phone_raw}. Opens in your WhatsApp and you press send.</div>
      <div className="pf-seg row" style={{ gridTemplateColumns: '1fr 1fr', margin: '14px 0 10px' }}>
        <button aria-selected={lang === 'en'} onClick={() => { setLang('en'); setText(make('en')); }}>English</button>
        <button aria-selected={lang === 'sw'} onClick={() => { setLang('sw'); setText(make('sw')); }}>Kiswahili</button>
      </div>
      <textarea className="pf-text" rows={7} value={text} onChange={e => setText(e.target.value)} />
      <div className="pf-stack" style={{ marginTop: 12, gap: 8 }}>
        <button className="pf-btn wa block" onClick={() => onSend(text)}><Icon d={I.chat} /> Open WhatsApp</button>
        <button className="pf-btn ghost block sm" onClick={async () => { try { await navigator.clipboard.writeText(text); say('Message copied'); } catch { say('Copy failed', true); } }}><Icon d={I.copy} size={16} /> Copy text</button>
      </div>
    </>
  );
}

function NoteSheet({ p, onSave }: { p: Prospect; onSave: (t: string) => void }) {
  const [t, setT] = useState(p.notes || '');
  return (
    <>
      <h3>Note for {p.name}</h3>
      <textarea className="pf-text" rows={4} value={t} onChange={e => setT(e.target.value)} placeholder="Spoke to Mary, sells baby clothes, open Mon to Sat" style={{ marginTop: 12 }} autoFocus />
      <button className="pf-btn primary block" style={{ marginTop: 12 }} onClick={() => onSave(t)}>Save note</button>
    </>
  );
}
