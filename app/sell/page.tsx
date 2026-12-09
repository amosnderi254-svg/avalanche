'use client';
import { useState, useRef, useCallback, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Nav from '@/components/Nav';
import Footer from '@/components/Footer';
import { getFeeTier } from '@/lib/constants';

/* ── Types ───────────────────────────────────────────────────── */
type Step = 'details' | 'photos' | 'contact' | 'submitting';
type Condition = 'like_new' | 'good' | 'fair';

const CATEGORIES = [
  { id: 'bikes',      label: 'Bikes & Scooters' },
  { id: 'scooters',   label: 'Scooters' },
  { id: 'strollers',  label: 'Strollers' },
  { id: 'car-seats',  label: 'Car Seats' },
  { id: 'toys',       label: 'Toys' },
  { id: 'books',      label: 'Books' },
  { id: 'baby-gear',  label: 'Baby Gear' },
  { id: 'shoes',      label: 'Shoes' },
  { id: 'clothing',   label: 'Clothing' },
];

const CONDITIONS: { id: Condition; label: string; desc: string }[] = [
  { id: 'like_new', label: 'Like New', desc: 'Barely used, no visible wear' },
  { id: 'good',     label: 'Good',     desc: 'Minor signs of use, works perfectly' },
  { id: 'fair',     label: 'Fair',     desc: 'Visible wear but fully functional' },
];

const NAIROBI_AREAS = [
  'Westlands','Kilimani','Karen','Lavington','Runda','Muthaiga','Spring Valley',
  'Kitisuru','Parklands','Upperhill','Kileleshwa','Hurlingham','Lang\'ata',
  'Ngong Road','South B','South C','Embakasi','Kasarani','Ruaka','Kikuyu',
  'Thika Road','Eastleigh','Zimmerman','Githurai','Rongai','Kitengela',
  'Syokimau','Ruiru','Juja','Kabete','Ridgeways',
];

/* ── Progress bar ─────────────────────────────────────────────── */
const STEPS: { id: Step; label: string }[] = [
  { id: 'details',  label: 'Item details' },
  { id: 'photos',   label: 'Photos' },
  { id: 'contact',  label: 'Contact & Pay' },
];

function ProgressBar({ current }: { current: Step }) {
  const idx = STEPS.findIndex(s => s.id === current);
  if (current === 'submitting') return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: 36 }}>
      {STEPS.map((s, i) => (
        <div key={s.id} style={{ display: 'flex', alignItems: 'center', flex: i < STEPS.length - 1 ? 1 : 'none' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
            <div style={{
              width: 32, height: 32, borderRadius: '50%',
              background: i < idx ? 'var(--green)' : i === idx ? 'var(--orange)' : '#ebebeb',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'background .2s',
              flexShrink: 0,
            }}>
              {i < idx ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              ) : (
                <span style={{ font: '700 12px Outfit,sans-serif', color: i === idx ? '#fff' : '#aaa' }}>{i + 1}</span>
              )}
            </div>
            <span className="hide-mobile" style={{ font: `${i === idx ? '600' : '400'} 11px Outfit,sans-serif`, color: i === idx ? 'var(--text-1)' : 'var(--text-3)', whiteSpace: 'nowrap' }}>
              {s.label}
            </span>
          </div>
          {i < STEPS.length - 1 && (
            <div style={{ flex: 1, height: 2, background: i < idx ? 'var(--green)' : '#ebebeb', margin: '0 4px', marginBottom: 18, transition: 'background .2s' }} />
          )}
        </div>
      ))}
    </div>
  );
}

/* ── Photo uploader ───────────────────────────────────────────── */
interface UploadedPhoto {
  url: string;
  previewUrl: string;
  name: string;
}

function PhotoUploader({ photos, setPhotos }: { photos: UploadedPhoto[]; setPhotos: (p: UploadedPhoto[]) => void }) {
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState('');
  const galleryRef = useRef<HTMLInputElement>(null);  // gallery / multiple
  const cameraRef  = useRef<HTMLInputElement>(null);  // live camera capture

  const handleFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (photos.length + files.length > 5) {
      setUploadErr('Maximum 5 photos allowed.');
      return;
    }
    setUploading(true);
    setUploadErr('');
    const added: UploadedPhoto[] = [];
    const imgExts = ['jpg','jpeg','png','webp','gif','heic','heif','avif'];
    for (const file of Array.from(files)) {
      const fileExt = (file.name.split('.').pop() || '').toLowerCase();
      const isImg = file.type.startsWith('image/') || imgExts.includes(fileExt);
      if (!isImg) { setUploadErr('Only image files are allowed.'); continue; }
      if (file.size > 5 * 1024 * 1024) { setUploadErr('Each photo must be under 5MB.'); continue; }
      const previewUrl = URL.createObjectURL(file);
      const fd = new FormData();
      fd.append('file', file);
      try {
        const res = await fetch('/api/upload', { method: 'POST', body: fd });
        if (!res.ok) { const d = await res.json(); setUploadErr(d.error || 'Upload failed.'); continue; }
        const { url } = await res.json();
        added.push({ url, previewUrl, name: file.name });
      } catch {
        setUploadErr('Upload failed. Please try again.');
      }
    }
    setPhotos([...photos, ...added]);
    setUploading(false);
  }, [photos, setPhotos]);

  const removePhoto = (idx: number) => {
    setPhotos(photos.filter((_, i) => i !== idx));
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  };

  const slots = 5 - photos.length;
  const full  = slots === 0;

  return (
    <div>
      {/* Hidden inputs */}
      {/* Gallery: multi-select, no capture — opens photo library */}
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        multiple
        style={{ display: 'none' }}
        onChange={e => { handleFiles(e.target.files); e.target.value = ''; }}
      />
      {/* Camera: single file, capture=environment — opens rear camera directly */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={e => { handleFiles(e.target.files); e.target.value = ''; }}
      />

      {uploading ? (
        <div style={{ border: '1.5px solid var(--border)', borderRadius: 'var(--r-lg)', padding: '28px 20px', textAlign: 'center', background: '#fafaf8', marginBottom: 16 }}>
          <div style={{ width: 28, height: 28, border: '3px solid #f0f0f0', borderTopColor: 'var(--orange)', borderRadius: '50%', margin: '0 auto 10px', animation: 'spin .8s linear infinite' }}/>
          <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
          <p style={{ font: '400 14px Outfit,sans-serif', color: 'var(--text-3)', margin: 0 }}>Uploading photo...</p>
        </div>
      ) : !full ? (
        <>
          {/* Two primary action buttons */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
            {/* Take photo — opens camera directly on mobile */}
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10,
                padding: '20px 12px',
                border: '2px solid var(--orange)',
                borderRadius: 'var(--r-lg)',
                background: '#fff4ec',
                cursor: 'pointer',
                transition: 'background .15s',
              }}
            >
              <div style={{ width: 44, height: 44, background: 'var(--orange)', borderRadius: 'var(--r-md)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {/* Camera shutter icon */}
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/>
                  <circle cx="12" cy="13" r="4"/>
                </svg>
              </div>
              <div>
                <p style={{ font: '600 14px Outfit,sans-serif', color: 'var(--orange)', margin: '0 0 2px', textAlign: 'center' }}>Take a photo</p>
                <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: 0, textAlign: 'center' }}>Opens camera</p>
              </div>
            </button>

            {/* Choose from gallery */}
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              onDrop={onDrop}
              onDragOver={e => e.preventDefault()}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10,
                padding: '20px 12px',
                border: '2px dashed var(--border)',
                borderRadius: 'var(--r-lg)',
                background: '#fafaf8',
                cursor: 'pointer',
                transition: 'border-color .15s, background .15s',
              }}
            >
              <div style={{ width: 44, height: 44, background: '#ede9e2', borderRadius: 'var(--r-md)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {/* Gallery icon */}
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--text-2)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                  <circle cx="8.5" cy="8.5" r="1.5"/>
                  <polyline points="21 15 16 10 5 21"/>
                </svg>
              </div>
              <div>
                <p style={{ font: '600 14px Outfit,sans-serif', color: 'var(--text-1)', margin: '0 0 2px', textAlign: 'center' }}>From gallery</p>
                <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: 0, textAlign: 'center' }}>Or drag and drop</p>
              </div>
            </button>
          </div>

          <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: '0 0 14px', textAlign: 'center' }}>
            {photos.length === 0
              ? 'Add up to 5 photos. First photo is the cover.'
              : `${slots} slot${slots === 1 ? '' : 's'} remaining. First photo is the cover.`}
          </p>
        </>
      ) : (
        <p style={{ font: '400 12px Outfit,sans-serif', color: 'var(--text-3)', margin: '0 0 14px', textAlign: 'center' }}>
          Maximum 5 photos reached.
        </p>
      )}

      {photos.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 10, marginBottom: 8 }}>
          {photos.map((p, i) => (
            <div key={p.url} style={{ position: 'relative', paddingTop: '75%', background: '#f5f4f2', borderRadius: 'var(--r-md)', overflow: 'hidden' }}>
              {/* Blurred backdrop */}
              <img src={p.previewUrl} alt="" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(14px)', transform: 'scale(1.1)', opacity: 0.55 }}/>
              {/* Sharp subject */}
              <img src={p.previewUrl} alt={p.name} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}/>
              {i === 0 && (
                <span style={{ position: 'absolute', bottom: 4, left: 4, background: 'rgba(0,0,0,.55)', color: '#fff', font: '600 9px Outfit,sans-serif', padding: '2px 6px', borderRadius: 'var(--r-pill)' }}>
                  COVER
                </span>
              )}
              <button
                onClick={(e) => { e.stopPropagation(); removePhoto(i); }}
                style={{ position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: '50%', background: 'rgba(0,0,0,.55)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                aria-label="Remove photo"
              >
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="1.8" aria-hidden="true">
                  <line x1="2" y1="2" x2="10" y2="10"/><line x1="10" y1="2" x2="2" y2="10"/>
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
      {uploadErr && <p style={{ font: '400 13px Outfit,sans-serif', color: '#c62828', margin: '8px 0 0' }}>{uploadErr}</p>}
      <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: '8px 0 0' }}>
        Clear photos sell faster. Good light, neutral background, show any wear honestly.
      </p>
    </div>
  );
}

/* ── Main page ────────────────────────────────────────────────── */
export default function SellPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  /* form state */
  const [step, setStep]           = useState<Step>('details');
  const [title, setTitle]         = useState('');
  const [category, setCategory]   = useState('');
  const [condition, setCondition] = useState<Condition | ''>('');
  const [price, setPrice]         = useState('');
  const [description, setDesc]    = useState('');

  /* AI assist state */
  const [aiOpen, setAiOpen]           = useState(false);
  const [aiNotes, setAiNotes]         = useState('');
  const [aiLoading, setAiLoading]     = useState(false);
  const [aiErr, setAiErr]             = useState('');
  const [aiPriceSuggestion, setAiPrice] = useState('');
  const [photos, setPhotos]       = useState<UploadedPhoto[]>([]);
  const [sellerName, setSellerName] = useState('');
  const [sellerPhone, setSellerPhone] = useState('');
  const [sellerEmail, setSellerEmail] = useState('');
  const [area, setArea]           = useState('');
  const [payPhone, setPayPhone]   = useState('');
  const [mpesaCode, setMpesaCode] = useState('');
  const [stkSent, setStkSent]     = useState(false);
  const [stkLoading, setStkLoading] = useState(false);
  const [stkErr, setStkErr]       = useState('');
  // Live STK payment tracking: idle -> waiting -> paid | failed | timeout
  const [checkoutId, setCheckoutId]   = useState('');
  const [payState, setPayState]       = useState<'idle' | 'waiting' | 'paid' | 'failed' | 'timeout'>('idle');
  const [payMsg, setPayMsg]           = useState('');
  const [paidReceipt, setPaidReceipt] = useState('');
  const [paidFee, setPaidFee]         = useState(0);
  const [manualOpen, setManualOpen]   = useState(false);
  const [submitErr, setSubmitErr] = useState('');
  const [returningSellerLoaded, setReturningSellerLoaded] = useState(false);
  const [shopLocked, setShopLocked] = useState(false); // true if seller details come from shop profile

  /* ── Load seller info: shop profile first, then localStorage fallback ── */
  useEffect(() => {
    // Try fetching from authenticated shop profile first
    fetch('/api/my-shop/me', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then((data) => {
        if (data?.shop) {
          const s = data.shop;
          const rawPhone = s.phone ?? '';
          // Normalize: ensure it starts with 0 for display (we store as 254XXXXXXXXX)
          const displayPhone = rawPhone.startsWith('254')
            ? '0' + rawPhone.slice(3)
            : rawPhone;
          setSellerName(s.display_name || s.shop_name || '');
          setSellerPhone(displayPhone);
          setPayPhone(displayPhone);
          if (s.neighbourhood) setArea(s.neighbourhood);
          setShopLocked(true);        // lock fields — phone must match shop
          setReturningSellerLoaded(true);
        } else {
          // Not a shop owner — fall back to localStorage cache
          try {
            const cached = localStorage.getItem('mtv_seller');
            if (cached) {
              const { name, phone, area: savedArea, email } = JSON.parse(cached);
              if (name)      setSellerName(name);
              if (phone)     { setSellerPhone(phone); setPayPhone(phone); }
              if (savedArea) setArea(savedArea);
              if (email)     setSellerEmail(email);
              setReturningSellerLoaded(true);
            }
          } catch { /* localStorage blocked */ }
        }
      })
      .catch(() => {
        // Network error — fall back to localStorage cache
        try {
          const cached = localStorage.getItem('mtv_seller');
          if (cached) {
            const { name, phone, area: savedArea, email } = JSON.parse(cached);
            if (name)      setSellerName(name);
            if (phone)     { setSellerPhone(phone); setPayPhone(phone); }
            if (savedArea) setArea(savedArea);
            if (email)     setSellerEmail(email);
            setReturningSellerLoaded(true);
          }
        } catch { /* silent */ }
      });
  }, []);

  /* ── Restore in-progress draft (handles browser back button on mobile) ──
     sessionStorage survives within the same browser tab so if the user
     hits the hardware/browser back button (which unmounts this component),
     the draft is fully restored when they return to /sell.
     This runs AFTER the localStorage effect so its values take priority. */
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('mtv_sell_draft');
      if (!saved) return;
      const s = JSON.parse(saved) as Partial<{
        title: string; category: string; condition: Condition | '';
        price: string; description: string; step: Step;
        photos: UploadedPhoto[];
        sellerName: string; sellerPhone: string; sellerEmail: string; area: string;
      }>;
      if (s.title)                 setTitle(s.title);
      if (s.category)              setCategory(s.category);
      if (s.condition)             setCondition(s.condition as Condition | '');
      if (s.price !== undefined)   setPrice(s.price);
      if (s.description)           setDesc(s.description);
      if (s.photos?.length) {
        // Blob previewUrls don't survive navigation — reuse the uploaded URL for preview
        setPhotos(s.photos.map(p => ({ ...p, previewUrl: p.url })));
      }
      if (s.sellerName)  setSellerName(s.sellerName);
      if (s.sellerPhone) { setSellerPhone(s.sellerPhone); setPayPhone(s.sellerPhone); }
      if (s.sellerEmail) setSellerEmail(s.sellerEmail);
      if (s.area)        setArea(s.area);
      // Restore step (but never the spinner — user should not see a frozen submitting screen)
      if (s.step && s.step !== 'submitting') setStep(s.step);
    } catch {
      // sessionStorage blocked or corrupt -- silent fail
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Pre-select category from ?category= URL param (overrides draft) ──
     e.g. /sell?category=strollers from the Quick-List Action Strip on the homepage.
     Runs after the draft-restore effect so it always wins. */
  useEffect(() => {
    const param = searchParams.get('category');
    if (!param) return;
    const valid = CATEGORIES.find(c => c.id === param);
    if (valid) setCategory(valid.id);
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Persist form draft to sessionStorage on every change ── */
  useEffect(() => {
    if (step === 'submitting') return; // don't overwrite draft mid-submit
    try {
      sessionStorage.setItem('mtv_sell_draft', JSON.stringify({
        title, category, condition, price, description,
        // Persist uploaded URLs only (blob previewUrls are not serialisable)
        photos: photos.map(p => ({ url: p.url, previewUrl: p.url, name: p.name })),
        sellerName, sellerPhone, sellerEmail, area, step,
      }));
    } catch {
      // sessionStorage blocked -- silent fail
    }
  }, [title, category, condition, price, description, photos, sellerName, sellerPhone, sellerEmail, area, step]);

  // Strip commas before converting — price state stores formatted display value
  const priceNum = Number(price.replace(/,/g, '')) || 0;
  const { tier, fee } = getFeeTier(priceNum);
  const isFree = tier === 'donation';
  // Logged-in shops pay a flat monthly plan, so no per-listing fee (the server re-checks the session)
  const feeWaived = shopLocked && !isFree;
  const noPayment = isFree || feeWaived;

  /* ── AI assist ── */
  async function runAiAssist() {
    if (!aiNotes.trim()) return;
    setAiLoading(true);
    setAiErr('');
    try {
      const res = await fetch('/api/ai/listing-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: aiNotes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI assist failed');
      if (data.title)       setTitle(data.title);
      if (data.category)    setCategory(data.category);
      if (data.condition)   setCondition(data.condition as Condition);
      if (data.description) setDesc(data.description);
      if (data.price_suggestion) setAiPrice(data.price_suggestion);
      setAiOpen(false);
    } catch (err: unknown) {
      setAiErr(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    }
    setAiLoading(false);
  }

  /* ── Validation ── */
  const detailsValid = title.trim().length >= 3 && category && condition && price !== '';
  const sellerValid  = sellerName.trim().length >= 2 && sellerPhone.trim().length >= 9 && area;
  const stkPaid      = payState === 'paid';
  const paymentValid = noPayment || stkPaid || (mpesaCode.trim().length >= 6);

  /* ── STK Push ── */
  async function sendStkPush() {
    setStkLoading(true);
    setStkErr('');
    setPayMsg('');
    const phone = payPhone.trim() || sellerPhone.trim();
    try {
      const res = await fetch('/api/mpesa/stk-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, price: priceNum, account_ref: 'TINYVERSE' }),
      });
      const data = await res.json();
      if (data.success) {
        setStkSent(true);
        if (data.tracked && data.checkout_request_id) {
          setCheckoutId(data.checkout_request_id);
          setPaidFee(fee);
          setPayState('waiting');
        } else {
          // Prompt sent but cannot be tracked: seller enters the SMS code by hand
          setManualOpen(true);
        }
      } else {
        setStkErr(data.error || 'Could not send payment prompt. Please try again.');
      }
    } catch {
      setStkErr('Payment request failed. Please check your connection and try again.');
    }
    setStkLoading(false);
  }

  // Poll payment status every 3s while waiting, give up after 2 minutes
  useEffect(() => {
    if (payState !== 'waiting' || !checkoutId) return;
    const started = Date.now();
    let stopped = false;

    async function check() {
      try {
        const res = await fetch(`/api/mpesa/status?id=${encodeURIComponent(checkoutId)}`, { cache: 'no-store' });
        if (stopped) return;
        const d = await res.json();
        if (d.status === 'paid') {
          setPaidReceipt(d.receipt || '');
          setPayState('paid');
        } else if (d.status === 'failed' || d.status === 'cancelled') {
          setPayMsg(d.message || 'Payment was not completed. Please try again.');
          setStkSent(false);
          setPayState('failed');
        } else if (Date.now() - started > 120_000) {
          setStkSent(false);
          setPayState('timeout');
        }
      } catch { /* transient network error: keep polling */ }
    }

    const timer = setInterval(check, 3000);
    return () => { stopped = true; clearInterval(timer); };
  }, [payState, checkoutId]);

  // If the listing price moves to a different fee tier after paying, the payment no longer matches
  useEffect(() => {
    if (payState !== 'idle' && paidFee && fee !== paidFee) {
      setPayState('idle');
      setCheckoutId('');
      setStkSent(false);
      setPaidReceipt('');
      setPayMsg('');
    }
  }, [fee, paidFee, payState]);

  /* ── Submit listing ── */
  async function submitListing() {
    setStep('submitting');
    setSubmitErr('');

    // Cache seller info so returning sellers skip re-entry next time
    try {
      localStorage.setItem('mtv_seller', JSON.stringify({
        name: sellerName.trim(),
        phone: sellerPhone.trim(),
        area,
        email: sellerEmail.trim(),
      }));
    } catch { /* silent fail */ }

    try {
      const phone = sellerPhone.trim().replace(/\s+/g, '');
      const normalizedPhone = phone.startsWith('0') ? '254' + phone.slice(1) : phone;

      const payload = {
        title: title.trim(),
        price: priceNum,
        category,
        condition,
        description: description.trim() || null,
        location: area,
        seller_name: sellerName.trim(),
        seller_phone: normalizedPhone,
        seller_whatsapp: normalizedPhone,
        seller_email: sellerEmail.trim() || null,
        images: photos.map(p => p.url),
        status: 'pending',
        fee_tier: tier,
        fee_amount: fee,
        mpesa_code: noPayment ? null : (stkPaid ? (paidReceipt || null) : mpesaCode.trim().toUpperCase()),
        // Verified STK payment: server checks it against our payments table
        checkout_request_id: !noPayment && stkPaid ? checkoutId : undefined,
      };

      const res = await fetch('/api/listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Submission failed');
      }

      const listing = await res.json();
      // Store edit token so the seller can edit this listing later
      try {
        const tokens: Record<string, string> = JSON.parse(localStorage.getItem('mtv_edit_tokens') || '{}');
        if (listing.id && listing.edit_token) tokens[listing.id] = listing.edit_token;
        localStorage.setItem('mtv_edit_tokens', JSON.stringify(tokens));
      } catch { /* ignore */ }
      // Clear the draft now that the listing is submitted successfully
      try { sessionStorage.removeItem('mtv_sell_draft'); } catch { /* ignore */ }
      router.push(`/sell/success?ref=${listing.id}`);
    } catch (err: unknown) {
      setSubmitErr(err instanceof Error ? err.message : 'Submission failed. Please try again.');
      setStep('contact');
    }
  }

  /* ── Render: submitting ── */
  if (step === 'submitting') {
    return (
      <>
        <Nav/>
        <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 20px' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ width: 48, height: 48, border: '4px solid #f0f0f0', borderTopColor: 'var(--orange)', borderRadius: '50%', margin: '0 auto 20px', animation: 'spin .8s linear infinite' }}/>
            <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
            <p style={{ font: '600 16px Outfit,sans-serif', color: 'var(--text-1)' }}>Publishing your listing...</p>
            <p style={{ font: '400 13px Outfit,sans-serif', color: 'var(--text-3)' }}>This will only take a moment.</p>
          </div>
        </div>
        <Footer/>
      </>
    );
  }

  return (
    <>
      <Nav/>

      {/* Page header */}
      <div style={{ background: 'var(--text-1)', paddingTop: '32px', paddingBottom: '28px' }}>
        <div className="container" style={{ maxWidth: 640 }}>
          <p style={{ font: '600 11px Outfit,sans-serif', color: 'var(--orange)', textTransform: 'uppercase', letterSpacing: '.09em', margin: '0 0 8px' }}>
            Sell on MyTinyverse
          </p>
          <h1 style={{ font: '700 26px/1.2 Outfit,sans-serif', color: '#fff', margin: 0 }}>
            List your item
          </h1>
          <p style={{ font: '400 14px Outfit,sans-serif', color: 'rgba(255,255,255,.55)', margin: '6px 0 0' }}>
            Fill in the details below. Listings are reviewed and go live within minutes.
          </p>
        </div>
      </div>

      {/* Fee strip */}
      <div style={{ background: '#fff4ec', borderBottom: '1px solid #ffd9b8', paddingTop: '10px', paddingBottom: '10px' }}>
        <div className="container" style={{ maxWidth: 640 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--orange)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="12" y1="1" x2="12" y2="23"/>
              <path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>
            </svg>
            <span style={{ font: '400 13px Outfit,sans-serif', color: 'var(--text-2)' }}>
              Listing fee: <strong style={{ color: 'var(--orange)' }}>{isFree ? 'FREE (donation item)' : feeWaived ? 'FREE (included in your shop plan)' : `KES ${fee}`}</strong>
              {!noPayment && (
                <span style={{ color: 'var(--text-3)', marginLeft: 4 }}>
                  - paid via M-Pesa at the last step
                </span>
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="container" style={{ maxWidth: 640, paddingTop: '36px', paddingBottom: '80px' }}>

        <ProgressBar current={step} />

        {/* ── STEP 1: Item details ── */}
        {step === 'details' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <h2 style={{ font: '700 20px Outfit,sans-serif', color: 'var(--text-1)', margin: 0 }}>
                Tell us about the item
              </h2>
              <button
                type="button"
                onClick={() => { setAiOpen(o => !o); setAiErr(''); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '7px 14px',
                  border: '1.5px solid var(--orange)',
                  borderRadius: 'var(--r-pill)',
                  background: aiOpen ? 'var(--orange)' : '#fff4ec',
                  font: '600 13px Outfit,sans-serif',
                  color: aiOpen ? '#fff' : 'var(--orange)',
                  cursor: 'pointer',
                  flexShrink: 0,
                  transition: 'all .15s',
                }}
              >
                {/* sparkle icon */}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
                AI Assist
              </button>
            </div>

            {/* AI assist panel */}
            {aiOpen && (
              <div style={{ border: '1.5px solid var(--orange)', borderRadius: 'var(--r-lg)', overflow: 'hidden' }}>
                <div style={{ padding: '14px 18px', background: '#fff4ec', borderBottom: '1px solid #ffd9b8', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--orange)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                  </svg>
                  <span style={{ font: '600 14px Outfit,sans-serif', color: 'var(--orange)' }}>
                    AI Listing Assistant
                  </span>
                  <span style={{ font: '400 12px Outfit,sans-serif', color: 'var(--text-3)', marginLeft: 2 }}>
                    Describe the item and AI fills in the form
                  </span>
                </div>
                <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', font: '600 12px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 6 }}>
                      Describe what you are selling
                    </label>
                    <textarea
                      value={aiNotes}
                      onChange={e => setAiNotes(e.target.value)}
                      rows={3}
                      placeholder="e.g. Maclaren stroller, navy, used for about a year, folds easily, one small scratch on the frame, comes with rain cover"
                      style={{ width: '100%', boxSizing: 'border-box', border: '1.5px solid var(--border)', borderRadius: 'var(--r-md)', padding: '10px 12px', font: '400 14px Outfit,sans-serif', color: 'var(--text-1)', background: '#fff', outline: 'none', resize: 'vertical', lineHeight: 1.5 }}
                    />
                    <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: '4px 0 0' }}>
                      Include brand, size, age suitability, condition, what is included. The more detail, the better the result.
                    </p>
                  </div>
                  {aiErr && (
                    <p style={{ font: '400 13px Outfit,sans-serif', color: '#c62828', margin: 0 }}>{aiErr}</p>
                  )}
                  <button
                    type="button"
                    onClick={runAiAssist}
                    disabled={aiLoading || !aiNotes.trim()}
                    className="btn btn-primary"
                    style={{ height: 44, font: '600 14px Outfit,sans-serif', cursor: (aiLoading || !aiNotes.trim()) ? 'default' : 'pointer', opacity: (aiLoading || !aiNotes.trim()) ? 0.6 : 1 }}
                  >
                    {aiLoading ? (
                      <>
                        <div style={{ width: 16, height: 16, border: '2.5px solid rgba(255,255,255,.4)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin .7s linear infinite', marginRight: 8 }}/>
                        Generating...
                      </>
                    ) : (
                      <>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 7 }} aria-hidden="true">
                          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                        </svg>
                        Fill in listing for me
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Price suggestion banner (shown after AI runs) */}
            {aiPriceSuggestion && !aiOpen && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#edf7e2', border: '1px solid #c5e8a0', borderRadius: 'var(--r-md)' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
                <span style={{ font: '400 13px Outfit,sans-serif', color: 'var(--text-2)' }}>
                  AI suggests: <strong style={{ color: 'var(--green)' }}>{aiPriceSuggestion}</strong>
                  <span style={{ color: 'var(--text-3)', marginLeft: 6 }}>-- set your price below</span>
                </span>
                <button
                  type="button"
                  onClick={() => setAiPrice('')}
                  style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-3)', padding: 2, display: 'flex' }}
                  aria-label="Dismiss"
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <line x1="2" y1="2" x2="10" y2="10"/><line x1="10" y1="2" x2="2" y2="10"/>
                  </svg>
                </button>
              </div>
            )}

            {/* Title */}
            <div>
              <label style={{ display: 'block', font: '600 13px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 6 }}>
                Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Maclaren Quest stroller, navy blue"
                maxLength={80}
                style={{ width: '100%', boxSizing: 'border-box', height: 48, border: '1.5px solid var(--border)', borderRadius: 'var(--r-md)', padding: '0 14px', font: '400 15px Outfit,sans-serif', color: 'var(--text-1)', background: '#fff', outline: 'none' }}
              />
              <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: '5px 0 0' }}>
                Be specific - brand, model, colour, size. Good titles get seen more.
              </p>
            </div>

            {/* Category */}
            <div>
              <label style={{ display: 'block', font: '600 13px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 8 }}>
                Category *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }}>
                {CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    style={{
                      padding: '10px 12px',
                      border: `1.5px solid ${category === cat.id ? 'var(--orange)' : 'var(--border)'}`,
                      borderRadius: 'var(--r-md)',
                      background: category === cat.id ? '#fff4ec' : '#fff',
                      font: `${category === cat.id ? '600' : '400'} 13px Outfit,sans-serif`,
                      color: category === cat.id ? 'var(--orange)' : 'var(--text-2)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all .12s',
                    }}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Condition */}
            <div>
              <label style={{ display: 'block', font: '600 13px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 8 }}>
                Condition *
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {CONDITIONS.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCondition(c.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '12px 16px',
                      border: `1.5px solid ${condition === c.id ? 'var(--orange)' : 'var(--border)'}`,
                      borderRadius: 'var(--r-md)',
                      background: condition === c.id ? '#fff4ec' : '#fff',
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all .12s',
                    }}
                  >
                    <div style={{
                      width: 18, height: 18, borderRadius: '50%',
                      border: `2px solid ${condition === c.id ? 'var(--orange)' : 'var(--border)'}`,
                      background: condition === c.id ? 'var(--orange)' : 'transparent',
                      flexShrink: 0, transition: 'all .12s',
                    }}/>
                    <div>
                      <div style={{ font: '600 14px Outfit,sans-serif', color: condition === c.id ? 'var(--orange)' : 'var(--text-1)' }}>
                        {c.label}
                      </div>
                      <div style={{ font: '400 12px Outfit,sans-serif', color: 'var(--text-3)', marginTop: 1 }}>
                        {c.desc}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Price */}
            <div>
              <label style={{ display: 'block', font: '600 13px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 6 }}>
                Asking price *
              </label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', font: '400 15px Outfit,sans-serif', color: 'var(--text-3)', pointerEvents: 'none' }}>
                  KES
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={price}
                  onChange={e => {
                    // Strip commas, allow digits + one decimal point
                    const raw = e.target.value.replace(/,/g, '').replace(/[^\d.]/g, '');
                    if (raw === '') { setPrice(''); return; }
                    // Guard against multiple decimal points
                    const parts = raw.split('.');
                    const intPart = parts[0];
                    const decPart = parts.length > 1 ? '.' + parts.slice(1).join('').slice(0, 2) : '';
                    // Format integer part with commas
                    const formatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + decPart;
                    setPrice(formatted);
                  }}
                  placeholder="0"
                  style={{ width: '100%', boxSizing: 'border-box', height: 48, border: '1.5px solid var(--border)', borderRadius: 'var(--r-md)', padding: '0 14px 0 56px', font: '400 15px Outfit,sans-serif', color: 'var(--text-1)', background: '#fff', outline: 'none' }}
                />
              </div>
              {price !== '' && (
                <div style={{ marginTop: 8, padding: '8px 12px', background: noPayment ? '#edf7e2' : '#fff4ec', borderRadius: 'var(--r-sm)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={noPayment ? 'var(--green)' : 'var(--orange)'} strokeWidth="2" aria-hidden="true">
                    <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                  </svg>
                  <span style={{ font: '400 12px Outfit,sans-serif', color: noPayment ? 'var(--green)' : 'var(--orange)' }}>
                    {isFree ? 'Donation - no listing fee' : feeWaived ? 'No listing fee - included in your shop plan' : `Listing fee: KES ${fee} (paid by M-Pesa)`}
                  </span>
                </div>
              )}
              <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: '5px 0 0' }}>
                Set 0 to give it away for free.
              </p>
            </div>

            {/* Description */}
            <div>
              <label style={{ display: 'block', font: '600 13px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 6 }}>
                Description
                <span style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', marginLeft: 8 }}>optional but recommended</span>
              </label>
              <textarea
                value={description}
                onChange={e => setDesc(e.target.value)}
                rows={4}
                maxLength={600}
                placeholder="Age, dimensions, reason for selling, any wear to mention, accessories included..."
                style={{ width: '100%', boxSizing: 'border-box', border: '1.5px solid var(--border)', borderRadius: 'var(--r-md)', padding: '12px 14px', font: '400 15px Outfit,sans-serif', color: 'var(--text-1)', background: '#fff', outline: 'none', resize: 'vertical', lineHeight: 1.55 }}
              />
              <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: '5px 0 0', textAlign: 'right' }}>
                {description.length}/600
              </p>
            </div>

            <button
              className="btn btn-primary"
              disabled={!detailsValid}
              onClick={() => setStep('photos')}
              style={{ height: 50, font: '600 15px Outfit,sans-serif', cursor: detailsValid ? 'pointer' : 'default', opacity: detailsValid ? 1 : 0.5 }}
            >
              Continue to photos
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 8 }} aria-hidden="true">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
            </button>
          </div>
        )}

        {/* ── STEP 2: Photos ── */}
        {step === 'photos' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div>
              <h2 style={{ font: '700 20px Outfit,sans-serif', color: 'var(--text-1)', margin: '0 0 6px' }}>
                Add photos
              </h2>
              <p style={{ font: '400 14px Outfit,sans-serif', color: 'var(--text-3)', margin: 0 }}>
                Listings with clear photos sell much faster. Add up to 5. The first photo becomes the cover.
              </p>
            </div>

            <PhotoUploader photos={photos} setPhotos={setPhotos} />

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="btn btn-secondary"
                onClick={() => setStep('details')}
                style={{ height: 50, font: '600 15px Outfit,sans-serif' }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 6 }} aria-hidden="true">
                  <path d="M19 12H5M12 19l-7-7 7-7"/>
                </svg>
                Back
              </button>
              <button
                className="btn btn-primary"
                onClick={() => setStep('contact')}
                style={{ flex: 1, height: 50, font: '600 15px Outfit,sans-serif' }}
              >
                {photos.length === 0 ? 'Skip photos and continue' : `Continue with ${photos.length} photo${photos.length > 1 ? 's' : ''}`}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 8 }} aria-hidden="true">
                  <path d="M5 12h14M12 5l7 7-7 7"/>
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 3: Contact & Pay (merged) ── */}
        {step === 'contact' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div>
              <h2 style={{ font: '700 20px Outfit,sans-serif', color: 'var(--text-1)', margin: '0 0 6px' }}>
                Your details & payment
              </h2>
              <p style={{ font: '400 14px Outfit,sans-serif', color: 'var(--text-3)', margin: 0 }}>
                Buyers will contact you on WhatsApp. Your number is never shown publicly in text.
              </p>
            </div>

            {/* Returning seller banner */}
            {returningSellerLoaded && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: shopLocked ? '#FFF5EC' : '#edf7e2', border: `1px solid ${shopLocked ? '#F07828' : '#c5e8a0'}`, borderRadius: 'var(--r-md)' }}>
                {shopLocked ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#F07828" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0110 0v4"/>
                  </svg>
                ) : (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                )}
                <span style={{ font: '400 13px Outfit,sans-serif', color: 'var(--text-2)' }}>
                  {shopLocked
                    ? 'Using your shop contact details. Buyers will WhatsApp you directly.'
                    : 'Welcome back! Your details have been filled in.'}
                </span>
                {!shopLocked && (
                  <button
                    type="button"
                    onClick={() => {
                      setSellerName(''); setSellerPhone(''); setArea('');
                      setSellerEmail(''); setPayPhone('');
                      setReturningSellerLoaded(false);
                    }}
                    style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-3)', font: '400 12px Outfit,sans-serif', padding: '2px 6px', borderRadius: 'var(--r-sm)' }}
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            {/* Seller name */}
            <div>
              <label style={{ display: 'block', font: '600 13px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 6 }}>
                Your name *
              </label>
              <input
                type="text"
                value={sellerName}
                onChange={e => !shopLocked && setSellerName(e.target.value)}
                readOnly={shopLocked}
                placeholder="e.g. Grace Wambua"
                maxLength={60}
                style={{ width: '100%', boxSizing: 'border-box', height: 48, border: `1.5px solid ${shopLocked ? 'rgba(240,120,40,.3)' : 'var(--border)'}`, borderRadius: 'var(--r-md)', padding: '0 14px', font: '400 15px Outfit,sans-serif', color: 'var(--text-1)', background: shopLocked ? '#FDFAF7' : '#fff', outline: 'none', cursor: shopLocked ? 'default' : 'text' }}
              />
            </div>

            {/* WhatsApp phone */}
            <div>
              <label style={{ display: 'block', font: '600 13px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 6 }}>
                WhatsApp number *
              </label>
              <input
                type="tel"
                value={sellerPhone}
                onChange={e => !shopLocked && setSellerPhone(e.target.value)}
                readOnly={shopLocked}
                placeholder="e.g. 0712 345 678"
                style={{ width: '100%', boxSizing: 'border-box', height: 48, border: `1.5px solid ${shopLocked ? 'rgba(240,120,40,.3)' : 'var(--border)'}`, borderRadius: 'var(--r-md)', padding: '0 14px', font: '400 15px Outfit,sans-serif', color: 'var(--text-1)', background: shopLocked ? '#FDFAF7' : '#fff', outline: 'none', cursor: shopLocked ? 'default' : 'text' }}
              />
              <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: '5px 0 0' }}>
                {shopLocked
                  ? '🔒 This is your registered shop number. Buyers will WhatsApp you directly.'
                  : 'Buyers contact you here. Keep notifications on.'}
              </p>
            </div>

            {/* Area */}
            <div>
              <label style={{ display: 'block', font: '600 13px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 6 }}>
                Your area in Nairobi *
              </label>
              <select
                value={area}
                onChange={e => setArea(e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', height: 48, border: '1.5px solid var(--border)', borderRadius: 'var(--r-md)', padding: '0 14px', font: '400 15px Outfit,sans-serif', color: area ? 'var(--text-1)' : 'var(--text-3)', background: '#fff', outline: 'none', cursor: 'pointer' }}
              >
                <option value="" disabled>Select your neighbourhood</option>
                {NAIROBI_AREAS.map(a => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
              <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: '5px 0 0' }}>
                Buyers prefer sellers nearby. This is shown on your listing.
              </p>
            </div>

            {/* Email (optional) */}
            <div>
              <label style={{ display: 'block', font: '600 13px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 6 }}>
                Email address
                <span style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', marginLeft: 8 }}>optional</span>
              </label>
              <input
                type="email"
                value={sellerEmail}
                onChange={e => setSellerEmail(e.target.value)}
                placeholder="e.g. grace@gmail.com"
                style={{ width: '100%', boxSizing: 'border-box', height: 48, border: '1.5px solid var(--border)', borderRadius: 'var(--r-md)', padding: '0 14px', font: '400 15px Outfit,sans-serif', color: 'var(--text-1)', background: '#fff', outline: 'none' }}
              />
            </div>

            {/* Divider */}
            <div style={{ borderTop: '1px solid var(--border)', margin: '4px 0' }} />

            {/* Listing summary card */}
            <div className="card" style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ font: '700 15px Outfit,sans-serif', color: 'var(--text-1)', borderBottom: '1px solid var(--border)', paddingBottom: 12, marginBottom: 4 }}>
                Listing summary
              </div>
              {[
                { label: 'Title',       value: title },
                { label: 'Category',    value: CATEGORIES.find(c => c.id === category)?.label || category },
                { label: 'Condition',   value: CONDITIONS.find(c => c.id === condition)?.label || condition },
                { label: 'Price',       value: priceNum === 0 ? 'FREE (donation)' : `KES ${priceNum.toLocaleString()}` },
                { label: 'Photos',      value: photos.length > 0 ? `${photos.length} photo${photos.length > 1 ? 's' : ''}` : 'None added' },
                { label: 'Listing fee', value: isFree ? 'Free' : feeWaived ? 'Free (shop plan)' : `KES ${fee}` },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <span style={{ font: '400 13px Outfit,sans-serif', color: 'var(--text-3)', flexShrink: 0 }}>{row.label}</span>
                  <span style={{ font: '500 13px Outfit,sans-serif', color: 'var(--text-1)', textAlign: 'right' }}>{row.value}</span>
                </div>
              ))}
            </div>

            {/* M-Pesa payment block — shown once seller info is complete */}
            {!noPayment && sellerValid && (
              <div style={{ border: '1.5px solid var(--border)', borderRadius: 'var(--r-lg)', overflow: 'hidden' }}>
                <div style={{ padding: '16px 20px', background: '#f9fafb', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 36, height: 36, background: '#00b050', borderRadius: 'var(--r-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>
                      </svg>
                    </div>
                    <div>
                      <div style={{ font: '700 14px Outfit,sans-serif', color: 'var(--text-1)' }}>Pay KES {fee} via M-Pesa</div>
                      <div style={{ font: '400 12px Outfit,sans-serif', color: 'var(--text-3)' }}>Secure mobile payment</div>
                    </div>
                  </div>
                </div>

                <div style={{ padding: '20px' }}>
                  {payState === 'paid' ? (
                    <div style={{ background: '#edf7e2', borderRadius: 'var(--r-md)', padding: '14px 16px', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                      <div>
                        <div style={{ font: '700 14px Outfit,sans-serif', color: 'var(--text-1)', marginBottom: 2 }}>
                          Payment received: KES {fee}
                        </div>
                        <div style={{ font: '400 12px Outfit,sans-serif', color: 'var(--text-2)' }}>
                          {paidReceipt ? `M-Pesa receipt ${paidReceipt}. ` : ''}You can publish your listing now.
                        </div>
                      </div>
                    </div>
                  ) : payState === 'waiting' ? (
                    <div style={{ background: '#fff8f0', border: '1px solid #fbd9b8', borderRadius: 'var(--r-md)', padding: '14px 16px', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                      <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2, flexShrink: 0, marginTop: 1 }} />
                      <div>
                        <div style={{ font: '700 14px Outfit,sans-serif', color: 'var(--text-1)', marginBottom: 2 }}>
                          Check your phone ({payPhone.trim() || sellerPhone.trim()})
                        </div>
                        <div style={{ font: '400 12px Outfit,sans-serif', color: 'var(--text-2)' }}>
                          Enter your M-Pesa PIN to pay KES {fee}. This page updates automatically once the payment is confirmed.
                        </div>
                      </div>
                    </div>
                  ) : !stkSent ? (
                    <>
                      {(payState === 'failed' || payState === 'timeout') && (
                        <div style={{ background: '#fff0ee', border: '1px solid #f9c5be', borderRadius: 'var(--r-md)', padding: '10px 14px', marginBottom: 14, font: '400 13px Outfit,sans-serif', color: '#c62828' }}>
                          {payState === 'timeout'
                            ? 'We did not receive a confirmation. If you were charged, enter your M-Pesa code below, otherwise send the prompt again.'
                            : payMsg}
                        </div>
                      )}
                      <label style={{ display: 'block', font: '600 13px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 6 }}>
                        M-Pesa phone number
                      </label>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          type="tel"
                          value={payPhone}
                          onChange={e => setPayPhone(e.target.value)}
                          placeholder={sellerPhone.trim() || 'e.g. 0712 345 678'}
                          style={{ flex: 1, height: 44, border: '1.5px solid var(--border)', borderRadius: 'var(--r-md)', padding: '0 14px', font: '400 15px Outfit,sans-serif', color: 'var(--text-1)', background: '#fff', outline: 'none' }}
                        />
                        <button
                          onClick={sendStkPush}
                          disabled={stkLoading || !(payPhone.trim() || sellerPhone.trim())}
                          className="btn btn-green"
                          style={{ height: 44, padding: '0 18px', font: '600 14px Outfit,sans-serif', cursor: (stkLoading || !(payPhone.trim() || sellerPhone.trim())) ? 'default' : 'pointer', opacity: (stkLoading || !(payPhone.trim() || sellerPhone.trim())) ? 0.6 : 1, flexShrink: 0 }}
                        >
                          {stkLoading ? 'Sending...' : 'Send prompt'}
                        </button>
                      </div>
                      {stkErr && (
                        <p style={{ font: '400 12px Outfit,sans-serif', color: '#c62828', margin: '8px 0 0' }}>{stkErr}</p>
                      )}
                      <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: '8px 0 0' }}>
                        We will send a payment prompt to this number. Check your phone and enter your M-Pesa PIN.
                      </p>
                    </>
                  ) : (
                    <div style={{ background: '#edf7e2', borderRadius: 'var(--r-md)', padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>
                        <circle cx="12" cy="12" r="10"/><polyline points="12 8 12 12 15 15"/>
                      </svg>
                      <div>
                        <div style={{ font: '600 13px Outfit,sans-serif', color: 'var(--text-1)', marginBottom: 2 }}>
                          Payment prompt sent to {payPhone || sellerPhone}
                        </div>
                        <div style={{ font: '400 12px Outfit,sans-serif', color: 'var(--text-2)' }}>
                          Check your phone, enter your M-Pesa PIN to pay KES {fee}, then enter the confirmation code below.
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Manual M-Pesa code: fallback when the prompt fails, cannot be tracked, or the seller already paid */}
                  {payState !== 'paid' && payState !== 'waiting' && (
                    (manualOpen || payState === 'failed' || payState === 'timeout') ? (
                      <div style={{ marginTop: 16 }}>
                        <label style={{ display: 'block', font: '600 13px Outfit,sans-serif', color: 'var(--text-2)', marginBottom: 6 }}>
                          M-Pesa confirmation code *
                        </label>
                        <input
                          type="text"
                          value={mpesaCode}
                          onChange={e => setMpesaCode(e.target.value.toUpperCase())}
                          placeholder="e.g. QKL1AB23CD"
                          maxLength={12}
                          style={{ width: '100%', boxSizing: 'border-box', height: 48, border: '1.5px solid var(--border)', borderRadius: 'var(--r-md)', padding: '0 14px', font: '500 16px Outfit,monospace', letterSpacing: '.05em', color: 'var(--text-1)', background: '#fff', outline: 'none' }}
                        />
                        <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', margin: '5px 0 0' }}>
                          Pay KES {fee} to Till 5002337, then enter the code from the M-Pesa SMS. Looks like QKL1AB23CD. We verify manual codes before your listing stays live.
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setManualOpen(true)}
                        style={{ marginTop: 14, background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: '500 12px Outfit,sans-serif', color: 'var(--text-3)', textDecoration: 'underline' }}
                      >
                        Already paid, or the prompt did not arrive? Enter an M-Pesa code instead
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            {/* Nudge: complete seller info to unlock payment */}
            {!noPayment && !sellerValid && (
              <div style={{ padding: '12px 16px', background: '#f9fafb', border: '1.5px dashed var(--border)', borderRadius: 'var(--r-md)' }}>
                <p style={{ font: '400 13px Outfit,sans-serif', color: 'var(--text-3)', margin: 0 }}>
                  Complete your details above to unlock M-Pesa payment.
                </p>
              </div>
            )}

            {submitErr && (
              <div style={{ padding: '12px 16px', background: '#fff0ee', border: '1px solid #f9c5be', borderRadius: 'var(--r-md)', font: '400 13px Outfit,sans-serif', color: '#c62828' }}>
                {submitErr}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="btn btn-secondary"
                onClick={() => setStep('photos')}
                style={{ height: 50, font: '600 15px Outfit,sans-serif' }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 6 }} aria-hidden="true">
                  <path d="M19 12H5M12 19l-7-7 7-7"/>
                </svg>
                Back
              </button>
              <button
                className="btn btn-primary"
                disabled={!sellerValid || !paymentValid}
                onClick={submitListing}
                style={{ flex: 1, height: 50, font: '600 15px Outfit,sans-serif', cursor: (sellerValid && paymentValid) ? 'pointer' : 'default', opacity: (sellerValid && paymentValid) ? 1 : 0.5 }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 8 }} aria-hidden="true">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
                {noPayment ? 'Publish my listing' : 'Confirm and publish listing'}
              </button>
            </div>

            <p style={{ font: '400 11px Outfit,sans-serif', color: 'var(--text-3)', textAlign: 'center', margin: 0 }}>
              Your listing will be reviewed and go live within minutes. We will notify you on WhatsApp.
            </p>
          </div>
        )}
      </div>

      <Footer/>
    </>
  );
}
