import Link from 'next/link';

/**
 * Homepage hero advert: onboard kids' shops.
 * Server component, no client state. Swap back to the classic hero with
 * SHOW_SHOP_AD in app/page.tsx.
 */

const WA_URL =
  'https://wa.me/254790784084?text=' +
  encodeURIComponent("Hi, I'd like to open a shop on MyTinyverse! (Homepage banner)");

const WA_PATH =
  'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347zm-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884zm8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z';

const TRUST = [
  'No commission on your sales',
  'We help set up your shop page',
  'Plans from KES 0',
];

const CSS = `
.shh { position:relative; overflow:hidden; color:#fff; font-family:Outfit,system-ui,sans-serif;
  background:linear-gradient(140deg,#F58634 0%,#F07828 45%,#E4601A 100%); }
.shh::before, .shh::after { content:""; position:absolute; border-radius:50%; pointer-events:none; }
.shh::before { width:520px; height:520px; right:-160px; top:-220px; background:radial-gradient(circle,rgba(255,255,255,.20),rgba(255,255,255,0) 68%); }
.shh::after  { width:420px; height:420px; left:-180px; bottom:-240px; background:radial-gradient(circle,rgba(125,194,67,.35),rgba(125,194,67,0) 70%); }
.shh-in { position:relative; z-index:1; display:grid; grid-template-columns:1fr; gap:28px; padding-top:36px; padding-bottom:0; }
.shh-eyebrow { display:inline-flex; align-items:center; gap:8px; padding:6px 14px 6px 10px; border-radius:999px; background:rgba(255,255,255,.18); border:1px solid rgba(255,255,255,.32); font-size:13px; font-weight:600; letter-spacing:.01em; backdrop-filter:blur(6px); }
.shh-dot { width:8px; height:8px; border-radius:50%; background:#B7F08A; box-shadow:0 0 0 3px rgba(183,240,138,.35); }
.shh-h { margin:16px 0 12px; font-size:clamp(34px,8.6vw,60px); line-height:1.04; font-weight:900; letter-spacing:-.03em; text-wrap:balance; }
.shh-h em { font-style:normal; color:#1A1310; background:#fff; padding:0 .18em; border-radius:.16em; box-decoration-break:clone; -webkit-box-decoration-break:clone; }
.shh-p { margin:0; max-width:520px; font-size:16.5px; line-height:1.55; color:rgba(255,255,255,.94); font-weight:500; }
.shh-offer { margin-top:20px; max-width:520px; padding:14px 16px; border-radius:18px; background:rgba(26,19,16,.22); border:1px solid rgba(255,255,255,.22); backdrop-filter:blur(8px); }
.shh-offer b { display:block; font-size:13px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; color:#FFE2C7; margin-bottom:4px; }
.shh-offer span.t { font-size:16px; font-weight:600; line-height:1.4; }
.shh-pips { display:flex; align-items:center; gap:5px; margin-top:12px; }
.shh-pip { width:100%; max-width:26px; height:8px; border-radius:4px; background:rgba(255,255,255,.28); }
.shh-pip.on { background:#fff; }
.shh-pipsl { margin-left:8px; font-size:13px; font-weight:700; white-space:nowrap; }
.shh-cta { display:flex; flex-wrap:wrap; gap:10px; margin-top:20px; }
.shh-btn { display:inline-flex; align-items:center; justify-content:center; gap:10px; height:54px; padding:0 24px; border-radius:16px; font-size:16px; font-weight:700; text-decoration:none; transition:transform .12s, box-shadow .12s; }
.shh-btn:active { transform:scale(.98); }
.shh-btn.p { background:#fff; color:#1A1310; box-shadow:0 8px 22px rgba(120,45,0,.28); flex:1 1 280px; }
.shh-btn.p svg { color:#25D366; }
.shh-btn.s { border:1.5px solid rgba(255,255,255,.7); color:#fff; flex:0 0 auto; }
.shh-trust { display:flex; flex-wrap:wrap; gap:8px 18px; margin:18px 0 0; padding:0; list-style:none; font-size:14px; font-weight:500; color:rgba(255,255,255,.95); }
.shh-trust li { display:flex; align-items:center; gap:7px; }
.shh-trust svg { flex:none; }
/* phone mock */
.shh-mock { position:relative; justify-self:center; width:min(300px,100%); height:250px; overflow:hidden; margin-top:4px; }
.shh-phone { background:#fff; color:#1A1310; border-radius:30px 30px 0 0; padding:12px 12px 0; box-shadow:0 24px 60px rgba(90,30,0,.35); border:1px solid rgba(255,255,255,.6); }
.shh-banner { height:74px; border-radius:18px 18px 0 0; background:linear-gradient(120deg,#FFD9B8,#FFB27A 55%,#FF9A52); position:relative; }
.shh-avatar { position:absolute; left:14px; bottom:-22px; width:52px; height:52px; border-radius:50%; background:#1A1310; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:18px; border:3px solid #fff; }
.shh-sname { margin:28px 0 0 2px; display:flex; align-items:center; gap:6px; font-weight:800; font-size:17px; }
.shh-tick { width:18px; height:18px; border-radius:50%; background:#7DC243; display:inline-flex; align-items:center; justify-content:center; }
.shh-sarea { margin:2px 0 0 2px; font-size:12.5px; color:#8B7355; }
.shh-sbtn { margin-top:10px; height:36px; border-radius:11px; background:#25D366; color:#fff; font-size:13px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:6px; }
.shh-tiles { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:12px; }
.shh-tile { border-radius:14px; background:#FBF6EE; padding:8px; }
.shh-img { height:62px; border-radius:10px; }
.shh-bar { height:7px; border-radius:4px; background:#E8DDCB; margin-top:8px; }
.shh-bar.s { width:55%; background:#F2B98C; }
.shh-fade { position:absolute; left:0; right:0; bottom:0; height:70px; background:linear-gradient(180deg,rgba(228,96,26,0),rgba(228,96,26,.0)); pointer-events:none; }
@media (min-width: 880px) {
  .shh-in { grid-template-columns:1.15fr .85fr; align-items:center; gap:48px; padding-top:56px; padding-bottom:56px; }
  .shh-mock { height:auto; overflow:visible; width:310px; justify-self:end; transform:rotate(2.5deg); }
  .shh-phone { border-radius:34px; padding-bottom:14px; }
  .shh-btn.p { flex:0 1 auto; }
}
`;

export default function ShopOnboardHero({ spotsLeft }: { spotsLeft: number | null }) {
  const slots = 10;
  const left = spotsLeft == null ? null : Math.max(0, Math.min(slots, spotsLeft));
  const taken = left == null ? 0 : slots - left;

  return (
    <section className="shh" aria-labelledby="shop-ad-title">
      <style>{CSS}</style>
      <div className="container shh-in">
        <div>
          <span className="shh-eyebrow"><span className="shh-dot" aria-hidden="true" />For kids&apos; shops and traders</span>
          <h2 id="shop-ad-title" className="shh-h">
            Open your <em>free</em> kids&apos; shop on MyTinyverse
          </h2>
          <p className="shh-p">
            Get your own shop page in front of Nairobi parents already searching for bikes, strollers,
            clothes and toys. Customers message you on WhatsApp, and you keep every shilling.
          </p>

          {left === null || left > 0 ? (
            <div className="shh-offer">
              <b>Founding Shop offer</b>
              <span className="t">First 10 shops get the Growth plan free for 3 months. That is KES 1,497 saved.</span>
              {left !== null && (
                <div className="shh-pips" aria-label={`${left} of ${slots} founding spots left`}>
                  {Array.from({ length: slots }).map((_, i) => <span key={i} className={`shh-pip ${i < taken ? 'on' : ''}`} />)}
                  <span className="shh-pipsl">{left} left</span>
                </div>
              )}
            </div>
          ) : (
            <div className="shh-offer">
              <b>Start free</b>
              <span className="t">Your own shop page and up to 5 listings at no cost. Upgrade only when you grow.</span>
            </div>
          )}

          <div className="shh-cta">
            <a className="shh-btn p" href={WA_URL} target="_blank" rel="noopener noreferrer">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={WA_PATH} /></svg>
              Open my shop on WhatsApp
            </a>
            <Link className="shh-btn s" href="/shops">See live shops</Link>
          </div>

          <ul className="shh-trust">
            {TRUST.map(t => (
              <li key={t}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5" /></svg>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="shh-mock" aria-hidden="true">
          <div className="shh-phone">
            <div className="shh-banner"><div className="shh-avatar">YS</div></div>
            <div className="shh-sname">Your Shop Name
              <span className="shh-tick"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg></span>
            </div>
            <div className="shh-sarea">Your area, Nairobi</div>
            <div className="shh-sbtn">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d={WA_PATH} /></svg>
              Chat with shop
            </div>
            <div className="shh-tiles">
              {[['#FFE3CC', 'M5 17a2 2 0 100-4 2 2 0 000 4zm14 0a2 2 0 100-4 2 2 0 000 4zM12 17v-5l-3-3 4-4 3 3h3'],
                ['#E3F3D3', 'M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z'],
                ['#DCEBFF', 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'],
                ['#FBE0EC', 'M20.38 3.46L16 2a4 4 0 01-8 0L3.62 3.46a2 2 0 00-1.34 2.23l.58 3.57a1 1 0 00.99.84H6v10a2 2 0 002 2h8a2 2 0 002-2V10h2.15a1 1 0 00.99-.84l.58-3.57a2 2 0 00-1.34-2.23z'],
              ].map(([bg, d], i) => (
                <div key={i} className="shh-tile">
                  <div className="shh-img" style={{ background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1A1310" strokeOpacity=".55" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
                  </div>
                  <div className="shh-bar" /><div className="shh-bar s" />
                </div>
              ))}
            </div>
          </div>
          <div className="shh-fade" />
        </div>
      </div>
    </section>
  );
}
