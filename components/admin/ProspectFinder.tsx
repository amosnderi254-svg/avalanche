'use client';

import { useCallback, useEffect, useState } from 'react';
import { buildPitch, whatsappLink } from '@/lib/sourcing/outreach';
import { fitLabel } from '@/lib/sourcing/scoring';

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

const KEYWORDS = ['kids clothes shop', 'baby shop', 'toy shop', 'mitumba kids', 'school uniforms', 'children shoes'];
const AREAS = ['Kilimani, Nairobi', 'Westlands, Nairobi', 'Eastleigh, Nairobi', 'Kasarani, Nairobi', 'Githurai, Nairobi', 'Rongai', 'Thika Road, Nairobi', 'Ngong Road, Nairobi'];

const FIT_STYLE = {
  hot:  { bg: '#ECFDF5', fg: '#065F46', label: 'Hot' },
  warm: { bg: '#FFFBEB', fg: '#B45309', label: 'Warm' },
  cold: { bg: '#F3F4F6', fg: '#6B7280', label: 'Cold' },
} as const;

const STATUS_STYLE: Record<string, { bg: string; fg: string; label: string }> = {
  shortlisted:    { bg: '#EEF2FF', fg: '#3730A3', label: 'Shortlisted' },
  contacted:      { bg: '#FFFBEB', fg: '#B45309', label: 'Contacted' },
  replied:        { bg: '#ECFDF5', fg: '#065F46', label: 'Replied' },
  converted:      { bg: '#DCFCE7', fg: '#166534', label: 'Converted' },
  skipped:        { bg: '#F3F4F6', fg: '#6B7280', label: 'Skipped' },
  do_not_contact: { bg: '#FEF2F2', fg: '#B91C1C', label: 'Do not contact' },
};

const card: React.CSSProperties = { background: '#fff', border: '1px solid #EEE9E0', borderRadius: 12, padding: '14px 16px' };
const inputStyle: React.CSSProperties = { padding: '8px 10px', borderRadius: 8, border: '1px solid #EEE9E0', fontSize: 13, boxSizing: 'border-box' };
const chip = (active: boolean): React.CSSProperties => ({
  padding: '5px 11px', borderRadius: 20, fontSize: 12, cursor: 'pointer',
  border: `1px solid ${active ? '#F07828' : '#EEE9E0'}`, background: active ? '#FFF7ED' : '#fff', color: active ? '#C2410C' : '#555',
});
const btn = (bg: string, fg = '#fff'): React.CSSProperties => ({
  padding: '6px 12px', borderRadius: 8, background: bg, color: fg, border: bg === '#fff' ? '1px solid #EEE9E0' : 'none',
  fontSize: 12, fontWeight: 600, cursor: 'pointer', textDecoration: 'none', display: 'inline-block',
});

export default function ProspectFinder({ pin, onLeadConverted }: { pin: string; onLeadConverted: () => void }) {
  const headers = { 'x-admin-pin': pin, 'Content-Type': 'application/json' };

  // search
  const [keyword, setKeyword]     = useState(KEYWORDS[0]);
  const [area, setArea]           = useState('Kilimani, Nairobi');
  const [coords, setCoords]       = useState<{ lat: number; lng: number } | null>(null);
  const [radiusM, setRadiusM]     = useState(3000);
  const [results, setResults]     = useState<Result[]>([]);
  const [nextToken, setNextToken] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched]   = useState(false);
  const [onlyReachable, setOnlyReachable] = useState(true);

  // pipeline
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [pFilter, setPFilter]     = useState('active');
  const [lang, setLang]           = useState<'en' | 'sw'>('en');
  const [busy, setBusy]           = useState('');
  const [msg, setMsg]             = useState('');

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 4500); };

  const loadProspects = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/sourcing/prospects', { headers });
      const d = await r.json();
      if (r.ok) setProspects(d.prospects || []);
      else if (!/relation .* does not exist/.test(d.error || '')) flash('✗ ' + (d.error || 'Could not load pipeline'));
      else flash('✗ Run supabase/lead-sourcing.sql in Supabase first');
    } catch { flash('✗ Network error'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  useEffect(() => { loadProspects(); }, [loadProspects]);

  async function runSearch(token?: string) {
    if (!keyword.trim() || !area.trim()) { flash('✗ Enter what to find and an area'); return; }
    setSearching(true);
    try {
      const r = await fetch('/api/admin/sourcing/search', {
        method: 'POST', headers,
        body: JSON.stringify({ query: keyword, area, lat: coords?.lat, lng: coords?.lng, radiusM, pageToken: token }),
      });
      const d = await r.json();
      if (!r.ok) { flash('✗ ' + (d.error || 'Search failed')); return; }
      setResults(prev => (token ? [...prev, ...d.results] : d.results));
      setNextToken(d.nextPageToken || null);
      setSearched(true);
    } catch { flash('✗ Network error'); }
    finally { setSearching(false); }
  }

  function useMyLocation() {
    if (!navigator.geolocation) { flash('✗ Location not available in this browser'); return; }
    navigator.geolocation.getCurrentPosition(
      pos => { setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setArea('Near me'); flash('✓ Using your location'); },
      () => flash('✗ Location blocked. Type an area instead.'),
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  async function shortlist(r: Result) {
    setBusy(r.place_id);
    try {
      const res = await fetch('/api/admin/sourcing/prospects', {
        method: 'POST', headers, body: JSON.stringify({ ...r, area: coords ? 'Near me' : area }),
      });
      const d = await res.json();
      if (res.ok) {
        setResults(prev => prev.map(x => x.place_id === r.place_id ? { ...x, relation: { kind: 'prospect', id: d.prospect.id, status: 'shortlisted' } } : x));
        loadProspects();
      } else flash('✗ ' + (d.error || 'Could not save'));
    } catch { flash('✗ Network error'); }
    finally { setBusy(''); }
  }

  async function setStatus(p: Prospect, status: string) {
    setBusy(p.id);
    try {
      const res = await fetch(`/api/admin/sourcing/prospects/${p.id}`, { method: 'PATCH', headers, body: JSON.stringify({ status }) });
      const d = await res.json();
      if (!res.ok) flash('✗ ' + (d.error || 'Update failed'));
      await loadProspects();
    } catch { flash('✗ Network error'); }
    finally { setBusy(''); }
  }

  async function saveNote(p: Prospect, notes: string) {
    if ((p.notes || '') === notes) return;
    await fetch(`/api/admin/sourcing/prospects/${p.id}`, { method: 'PATCH', headers, body: JSON.stringify({ notes }) });
    loadProspects();
  }

  async function convert(p: Prospect) {
    setBusy(p.id);
    try {
      const res = await fetch(`/api/admin/sourcing/prospects/${p.id}/convert`, { method: 'POST', headers });
      const d = await res.json();
      if (res.ok) { flash('✓ Converted to a lead. Follow-ups start tomorrow 9am.'); onLeadConverted(); }
      else flash('✗ ' + (d.error || 'Convert failed'));
      await loadProspects();
    } catch { flash('✗ Network error'); }
    finally { setBusy(''); }
  }

  function openWhatsApp(p: Prospect) {
    const link = whatsappLink(p.phone_e164, buildPitch({ businessName: p.name, area: p.area, lang }));
    if (!link) return;
    window.open(link, '_blank', 'noopener');
    // Opening the chat is a manual, one-to-one send. Record it once.
    if (p.status === 'shortlisted') setStatus(p, 'contacted');
  }

  const shown = results.filter(r => !onlyReachable || r.phone_type !== 'unknown');
  const activeStatuses = ['shortlisted', 'contacted', 'replied'];
  const pShown = prospects.filter(p => pFilter === 'all' ? true : pFilter === 'active' ? activeStatuses.includes(p.status) : p.status === pFilter);
  const counts = (s: string) => prospects.filter(p => p.status === s).length;

  return (
    <div>
      {msg && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: msg.startsWith('✓') ? '#ECFDF5' : '#FEF2F2', color: msg.startsWith('✓') ? '#065F46' : '#B91C1C', marginBottom: 14, fontSize: 13 }}>{msg}</div>
      )}

      {/* ── Search ─────────────────────────────────────────── */}
      <div style={{ ...card, marginBottom: 18 }}>
        <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 10 }}>1. Find businesses in an area</div>

        <div style={{ fontSize: 12, color: '#666', marginBottom: 6 }}>What to look for</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
          {KEYWORDS.map(k => <button key={k} onClick={() => setKeyword(k)} style={chip(keyword === k)}>{k}</button>)}
        </div>
        <input value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="or type your own, e.g. baby clothes" style={{ ...inputStyle, width: '100%', marginBottom: 12 }} />

        <div style={{ fontSize: 12, color: '#666', marginBottom: 6 }}>Where</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
          {AREAS.map(a => <button key={a} onClick={() => { setArea(a); setCoords(null); }} style={chip(area === a && !coords)}>{a.split(',')[0]}</button>)}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input value={area} onChange={e => { setArea(e.target.value); setCoords(null); }} placeholder="Area, estate or town" style={{ ...inputStyle, flex: 1, minWidth: 180 }} />
          <button onClick={useMyLocation} style={btn('#fff', '#333')}>📍 Near me</button>
          {coords && (
            <select value={radiusM} onChange={e => setRadiusM(Number(e.target.value))} style={inputStyle}>
              {[1000, 2000, 3000, 5000, 10000].map(m => <option key={m} value={m}>{m / 1000} km</option>)}
            </select>
          )}
          <button onClick={() => runSearch()} disabled={searching} style={{ ...btn('#F07828'), padding: '9px 20px', fontSize: 13, opacity: searching ? 0.6 : 1 }}>
            {searching ? 'Searching…' : 'Search'}
          </button>
        </div>
      </div>

      {/* ── Results ────────────────────────────────────────── */}
      {searched && (
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>2. Verified results ({shown.length})</div>
            <label style={{ fontSize: 12, color: '#666', marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={onlyReachable} onChange={e => setOnlyReachable(e.target.checked)} />
              Hide results with no phone
            </label>
          </div>

          {shown.length === 0 && <div style={{ ...card, textAlign: 'center', color: '#888', fontSize: 13 }}>No contactable businesses found. Try another keyword or a wider area.</div>}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {shown.map(r => {
              const fit = FIT_STYLE[fitLabel(r.fit_score)];
              const rel = r.relation;
              return (
                <div key={r.place_id} style={{ ...card, opacity: rel.kind === 'new' ? 1 : 0.7 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600, fontSize: 14 }}>{r.name}</span>
                        <span style={{ padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: fit.bg, color: fit.fg }}>{fit.label} · {r.fit_score}</span>
                        {rel.kind === 'shop' && <span style={{ ...tag('#ECFDF5', '#065F46') }}>Already a shop</span>}
                        {rel.kind === 'lead' && <span style={{ ...tag('#EEF2FF', '#3730A3') }}>Already a lead</span>}
                        {rel.kind === 'prospect' && <span style={{ ...tag('#FFFBEB', '#B45309') }}>In pipeline</span>}
                        {rel.kind === 'do_not_contact' && <span style={{ ...tag('#FEF2F2', '#B91C1C') }}>Do not contact</span>}
                      </div>
                      <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>{r.address}</div>
                      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 6, fontSize: 12, color: '#555' }}>
                        <span>
                          {r.phone_type === 'mobile' ? '✅ ' : r.phone_type === 'landline' ? '☎️ ' : '❔ '}
                          {r.phone_raw || 'No phone'}
                          {r.phone_type === 'landline' && ' (landline)'}
                        </span>
                        {r.rating != null && <span>⭐ {r.rating}{r.review_count != null && ` (${r.review_count})`}</span>}
                        {r.website && <a href={r.website} target="_blank" rel="noopener noreferrer" style={{ color: '#C2410C' }}>Website ↗</a>}
                        {r.maps_url && <a href={r.maps_url} target="_blank" rel="noopener noreferrer" style={{ color: '#C2410C' }}>Maps ↗</a>}
                      </div>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
                        {r.fit_reasons.map(x => <span key={x} style={{ fontSize: 11, padding: '2px 7px', borderRadius: 6, background: '#F7F5F0', color: '#666' }}>{x}</span>)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                      {rel.kind === 'new' && (
                        <button onClick={() => shortlist(r)} disabled={busy === r.place_id} style={{ ...btn('#F07828'), opacity: busy === r.place_id ? 0.6 : 1 }}>+ Shortlist</button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {nextToken && (
            <div style={{ textAlign: 'center', marginTop: 12 }}>
              <button onClick={() => runSearch(nextToken)} disabled={searching} style={btn('#fff', '#333')}>{searching ? 'Loading…' : 'Load more results'}</button>
            </div>
          )}
        </div>
      )}

      {/* ── Pipeline ───────────────────────────────────────── */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{searched ? '3. ' : ''}Outreach pipeline</div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, color: '#666' }}>
            Message language
            <button onClick={() => setLang('en')} style={chip(lang === 'en')}>English</button>
            <button onClick={() => setLang('sw')} style={chip(lang === 'sw')}>Kiswahili</button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {[
            ['active', `Active (${counts('shortlisted') + counts('contacted') + counts('replied')})`],
            ['shortlisted', `To contact (${counts('shortlisted')})`],
            ['contacted', `Awaiting reply (${counts('contacted')})`],
            ['replied', `Replied (${counts('replied')})`],
            ['converted', `Converted (${counts('converted')})`],
            ['skipped', 'Skipped'],
            ['do_not_contact', 'Do not contact'],
          ].map(([v, l]) => <button key={v} onClick={() => setPFilter(v)} style={chip(pFilter === v)}>{l}</button>)}
        </div>

        {pShown.length === 0 ? (
          <div style={{ ...card, textAlign: 'center', color: '#888', fontSize: 13, padding: 28 }}>
            Nothing here yet. Search an area above and shortlist the best matches.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {pShown.map(p => {
              const st = STATUS_STYLE[p.status] || STATUS_STYLE.shortlisted;
              const canWA = !!p.phone_e164 && !['do_not_contact', 'converted', 'skipped'].includes(p.status);
              const isBusy = busy === p.id;
              return (
                <div key={p.id} style={card}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</span>
                        <span style={tag(st.bg, st.fg)}>{st.label}</span>
                        <span style={{ fontSize: 11, color: '#999' }}>fit {p.fit_score}</span>
                      </div>
                      <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>
                        {p.phone_raw ? `${p.phone_type === 'landline' ? '☎️' : '📱'} ${p.phone_raw}` : 'No phone'}
                        {p.area && ` · ${p.area}`}
                        {p.contacted_at && ` · messaged ${new Date(p.contacted_at).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}`}
                      </div>
                      <input
                        defaultValue={p.notes || ''} placeholder="Add a note (what they sell, who you spoke to)…"
                        onBlur={e => saveNote(p, e.target.value)}
                        style={{ ...inputStyle, width: '100%', marginTop: 8, fontSize: 12 }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'flex-start', opacity: isBusy ? 0.6 : 1 }}>
                      {canWA && <button onClick={() => openWhatsApp(p)} style={btn('#25D366')}>{p.status === 'shortlisted' ? 'WhatsApp' : 'Open chat'}</button>}
                      {!canWA && p.phone_type === 'landline' && p.status === 'shortlisted' && <button onClick={() => setStatus(p, 'contacted')} style={btn('#fff', '#333')}>Mark called</button>}
                      {p.status === 'contacted' && <button onClick={() => setStatus(p, 'replied')} style={btn('#7DC243')}>They replied</button>}
                      {p.status === 'replied' && <button onClick={() => convert(p)} style={btn('#F07828')}>Convert to lead</button>}
                      {!['skipped', 'converted', 'do_not_contact'].includes(p.status) && <button onClick={() => setStatus(p, 'skipped')} style={btn('#fff', '#666')}>Skip</button>}
                      {p.status !== 'do_not_contact' && p.status !== 'converted' && <button onClick={() => setStatus(p, 'do_not_contact')} style={btn('#fff', '#B91C1C')}>Opt-out</button>}
                      {(p.status === 'skipped') && <button onClick={() => setStatus(p, 'shortlisted')} style={btn('#fff', '#333')}>Restore</button>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p style={{ fontSize: 11, color: '#999', marginTop: 14, lineHeight: 1.5 }}>
          Messages open in your own WhatsApp for you to send one by one. If a business says STOP, tap Opt-out and they will never appear in search or outreach again.
        </p>
      </div>
    </div>
  );
}

function tag(bg: string, fg: string): React.CSSProperties {
  return { padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: bg, color: fg };
}
