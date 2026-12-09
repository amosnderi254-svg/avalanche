// Mobile-first styles for the Lead Engine. Tokens mirror the admin shell
// (Outfit, warm paper background, brown ink, orange accent).
export const LEAD_ENGINE_CSS = `
.pf { --ink:#1A1310; --muted:#8B7355; --faint:#B09070; --line:#EEE9E0; --field:#E7DFD2; --paper:#F7F4EF;
      --brand:#F07828; --brand-soft:#FFF4EE; --brand-ink:#C2570C; --ok:#2F8F3E; --ok-soft:#EAF6EC;
      --warn:#B45309; --warn-soft:#FFF6E0; --bad:#B91C1C; --bad-soft:#FDECEC; --wa:#25D366;
      font-family: Outfit, system-ui, sans-serif; color: var(--ink); -webkit-tap-highlight-color: transparent; }
.pf *, .pf *::before, .pf *::after { box-sizing: border-box; }
.pf button { font-family: inherit; }
.pf-stack { display:flex; flex-direction:column; gap:12px; }
.pf-grid { display:grid; gap:12px; grid-template-columns: 1fr; }
@media (min-width: 820px) { .pf-grid { grid-template-columns: 1fr 1fr; } }

.pf-card { background:#fff; border:1px solid var(--line); border-radius:18px; padding:14px; }
.pf-card.dim { opacity:.62; }
.pf-title { font-size:15px; font-weight:600; line-height:1.25; }
.pf-sub   { font-size:13px; color:var(--muted); line-height:1.4; }
.pf-h2    { font-size:22px; font-weight:700; letter-spacing:-.01em; margin:0; }
.pf-label { font-size:12px; font-weight:600; color:var(--muted); letter-spacing:.04em; text-transform:uppercase; margin:0 0 8px; }

/* segmented control (tabs + stages) */
.pf-seg { display:grid; gap:2px; background:#EFE9DD; padding:4px; border-radius:16px; }
.pf-seg button { border:0; background:transparent; border-radius:12px; min-height:40px; padding:6px 4px; color:var(--muted);
  font-size:13px; font-weight:500; cursor:pointer; transition:background .15s, color .15s; display:flex; flex-direction:column; align-items:center; justify-content:center; line-height:1.15; }
.pf-seg button b { font-size:17px; font-weight:700; color:var(--ink); }
.pf-seg button[aria-selected="true"] { background:#fff; color:var(--ink); font-weight:600; box-shadow:0 1px 3px rgba(26,19,16,.12); }
.pf-seg.row button { flex-direction:row; gap:6px; font-size:14px; }
.pf-badge { min-width:20px; height:20px; padding:0 6px; border-radius:10px; background:var(--brand); color:#fff; font-size:11px; font-weight:700; display:inline-flex; align-items:center; justify-content:center; }

/* chips in a one-line scroller */
.pf-scroll { display:flex; gap:8px; overflow-x:auto; scrollbar-width:none; margin:0 -14px; padding:2px 14px; scroll-snap-type:x proximity; }
.pf-scroll::-webkit-scrollbar { display:none; }
.pf-chip { flex:none; scroll-snap-align:start; height:36px; padding:0 14px; border-radius:18px; border:1.5px solid var(--field); background:#fff; color:#5C4A36;
  font-size:13px; font-weight:500; white-space:nowrap; cursor:pointer; transition:all .15s; }
.pf-chip[aria-pressed="true"] { background:var(--brand-soft); border-color:var(--brand); color:var(--brand-ink); font-weight:600; }

/* inputs */
.pf-field { display:flex; align-items:center; gap:10px; height:50px; padding:0 14px; border:1.5px solid var(--field); border-radius:14px; background:#fff; color:var(--muted); transition:border-color .15s, box-shadow .15s; }
.pf-field:focus-within { border-color:var(--brand); box-shadow:0 0 0 3px rgba(240,120,40,.14); }
.pf-field input { flex:1; min-width:0; border:0; outline:0; background:transparent; font:400 16px Outfit, system-ui, sans-serif; color:var(--ink); }
.pf-field input::placeholder { color:#B8AD9C; }
.pf-text { width:100%; border:1.5px solid var(--field); border-radius:14px; padding:12px 14px; font:400 16px/1.45 Outfit, system-ui, sans-serif; color:var(--ink); background:#fff; resize:vertical; outline:0; }
.pf-text:focus { border-color:var(--brand); box-shadow:0 0 0 3px rgba(240,120,40,.14); }

/* buttons */
.pf-btn { height:50px; border-radius:14px; border:0; padding:0 18px; display:inline-flex; align-items:center; justify-content:center; gap:8px; font-size:15px; font-weight:600; cursor:pointer; text-decoration:none; transition:transform .1s, opacity .15s, background .15s; }
.pf-btn:active { transform:scale(.98); }
.pf-btn:disabled { opacity:.55; cursor:default; }
.pf-btn.block { width:100%; }
.pf-btn.sm { height:42px; font-size:14px; border-radius:12px; padding:0 14px; }
.pf-btn.primary { background:var(--brand); color:#fff; }
.pf-btn.wa { background:var(--wa); color:#fff; }
.pf-btn.ok { background:var(--ok); color:#fff; }
.pf-btn.ghost { background:#fff; color:var(--ink); border:1.5px solid var(--field); }
.pf-btn.danger { background:var(--bad-soft); color:var(--bad); }
.pf-icon-btn { width:44px; height:44px; flex:none; border-radius:14px; border:1.5px solid var(--field); background:#fff; color:var(--ink); display:inline-flex; align-items:center; justify-content:center; cursor:pointer; }
.pf-icon-btn.plain { border-color:transparent; background:transparent; color:var(--muted); width:40px; height:40px; }
.pf-row { display:flex; gap:10px; align-items:center; }

/* pills */
.pf-pill { display:inline-flex; align-items:center; gap:4px; height:24px; padding:0 9px; border-radius:12px; font-size:12px; font-weight:600; white-space:nowrap; }
.pf-pill.ok   { background:var(--ok-soft);   color:var(--ok); }
.pf-pill.warn { background:var(--warn-soft); color:var(--warn); }
.pf-pill.bad  { background:var(--bad-soft);  color:var(--bad); }
.pf-pill.info { background:#EEF2FF; color:#3730A3; }
.pf-pill.mute { background:#F1ECE2; color:var(--muted); }
.pf-tag { display:inline-block; padding:3px 9px; border-radius:8px; background:#F7F3EA; color:#6B5A44; font-size:12px; }

/* result card */
.pf-res { display:grid; grid-template-columns:46px 1fr; gap:12px; align-items:start; }
.pf-name { font-size:16px; font-weight:600; line-height:1.25; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.pf-meta { font-size:13px; color:var(--muted); margin-top:3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.pf-line { display:flex; flex-wrap:wrap; gap:6px 12px; align-items:center; margin-top:8px; font-size:13.5px; }
.pf-reach { display:inline-flex; align-items:center; gap:6px; font-weight:600; }
.pf-reach.ok { color:var(--ok); } .pf-reach.call { color:var(--warn); } .pf-reach.none { color:var(--faint); }
.pf-more { margin-top:10px; padding-top:10px; border-top:1px dashed var(--line); display:flex; flex-direction:column; gap:10px; }
.pf-tags { display:flex; flex-wrap:wrap; gap:6px; }
.pf-links { display:flex; gap:16px; font-size:13.5px; }
.pf-links a { color:var(--brand-ink); font-weight:600; text-decoration:none; }
.pf-foot { display:flex; gap:10px; align-items:center; margin-top:12px; }
.pf-foot .grow { flex:1; min-width:0; }
.pf-expand { background:none; border:0; padding:0; color:var(--faint); font-size:12.5px; cursor:pointer; text-align:left; }

/* summary + empty + setup */
.pf-summary { display:flex; align-items:center; gap:10px; width:100%; text-align:left; background:#fff; border:1px solid var(--line); border-radius:16px; padding:10px 12px 10px 14px; cursor:pointer; color:var(--ink); }
.pf-summary .t { flex:1; min-width:0; font-size:14px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.pf-summary .e { color:var(--brand-ink); font-size:13px; font-weight:600; }
.pf-empty { text-align:center; padding:32px 20px; }
.pf-empty .big { width:56px; height:56px; margin:0 auto 12px; border-radius:18px; background:var(--brand-soft); color:var(--brand); display:flex; align-items:center; justify-content:center; }
.pf-setup { border-color:#F4D5BD; background:linear-gradient(180deg,#FFF9F4,#fff); }
.pf-steps { margin:10px 0 14px; padding:0; list-style:none; counter-reset:s; display:flex; flex-direction:column; gap:10px; }
.pf-steps li { counter-increment:s; display:flex; gap:10px; font-size:14px; line-height:1.4; }
.pf-steps li::before { content:counter(s); flex:none; width:22px; height:22px; border-radius:11px; background:var(--brand); color:#fff; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:center; margin-top:1px; }
.pf-code { margin:0; max-height:180px; overflow:auto; background:#1A1310; color:#F5E9D8; border-radius:12px; padding:12px; font:12px/1.5 ui-monospace, Menlo, monospace; white-space:pre; }

/* skeleton */
.pf-skel { height:112px; border-radius:18px; background:linear-gradient(90deg,#EFE9DD 25%,#F7F3EA 50%,#EFE9DD 75%); background-size:200% 100%; animation:pf-shimmer 1.2s infinite linear; }
@keyframes pf-shimmer { to { background-position:-200% 0; } }

/* toast */
.pf-toast { position:fixed; left:50%; bottom:calc(78px + env(safe-area-inset-bottom, 0px)); transform:translateX(-50%); z-index:300; max-width:calc(100vw - 32px); padding:12px 16px; border-radius:14px; background:var(--ink); color:#fff; font:500 14px/1.35 Outfit, system-ui, sans-serif; box-shadow:0 8px 24px rgba(26,19,16,.28); animation:pf-pop .2s ease-out; }
.pf-toast.err { background:#7F1D1D; }
@keyframes pf-pop { from { opacity:0; transform:translate(-50%,8px); } to { opacity:1; transform:translate(-50%,0); } }

/* bottom sheet */
.pf-overlay { position:fixed; inset:0; z-index:250; background:rgba(26,19,16,.48); display:flex; align-items:flex-end; justify-content:center; animation:pf-fade .18s ease-out; }
.pf-sheet { width:100%; max-width:520px; max-height:88vh; overflow-y:auto; background:#fff; border-radius:24px 24px 0 0; padding:10px 18px calc(20px + env(safe-area-inset-bottom, 0px)); animation:pf-up .22s cubic-bezier(.2,.8,.2,1); font-family:Outfit, system-ui, sans-serif; color:#1A1310; }
.pf-sheet .grab { width:40px; height:4px; border-radius:2px; background:#DDD3C2; margin:0 auto 14px; }
.pf-sheet h3 { margin:0 0 4px; font-size:19px; font-weight:700; }
@media (min-width: 820px) { .pf-overlay { align-items:center; } .pf-sheet { border-radius:24px; } }
@keyframes pf-up { from { transform:translateY(40px); opacity:.4; } to { transform:none; opacity:1; } }
@keyframes pf-fade { from { opacity:0; } to { opacity:1; } }
.pf-menu { display:flex; flex-direction:column; margin-top:8px; }
.pf-menu button { display:flex; flex-direction:column; align-items:flex-start; gap:2px; padding:14px 4px; border:0; border-bottom:1px solid var(--line, #EEE9E0); background:none; text-align:left; font-size:16px; font-weight:600; color:#1A1310; cursor:pointer; }
.pf-menu button small { font-size:13px; font-weight:400; color:#8B7355; }
.pf-menu button.bad { color:#B91C1C; }
.pf-menu button:last-child { border-bottom:0; }
`;
