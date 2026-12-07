import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, Boxes, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck,
  Clock, Images, LayoutDashboard, Link2, MapPin, Package, Phone, Plus, Search, Store, Trash2, Users, Wallet, X, XCircle,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { CARD_BG, productArt } from '../lib/art'
import { galleryOf, rupiah, type Product, type Schedule, type StoreSettings } from '../lib/types'
import { DEFAULT_CFG, pricingOf, sellPrice, validatePrice, type PriceInput, type PricedProduct, type PricingCfg } from '../lib/pricing'
import { Badge, Modal, ProductModal } from '../components/dash'
import ProductImage from '../components/ProductImage'
import MitraVerification, { type Mitra } from './MitraVerification'
import { LoadError } from '../components/LoadError'
import { useToast } from '../components/Toast'
import DashNav from '../components/DashNav'
import { useAuth } from '../lib/auth'
import { UserError, errMsg, isSessionError, isTime, safeUrl, toMinutes, waDigits, withTimeout } from '../lib/errors'
import './mitra-dashboard.css'
import './owner-dashboard.css'
import './pricing.css'

/** Ambil path file di bucket dari URL publik Supabase Storage. */
const storagePathOf = (url: string, bucket = 'product-images') => {
  const part = url.split(`/object/public/${bucket}/`)[1]
  return part ? decodeURIComponent(part.split('?')[0]) : null
}

type StoreWithMaps = StoreSettings & { google_maps_url?: string | null }
type ScheduleWithMaps = Schedule & { google_maps_url?: string | null }

const TABS = [
  { label: 'Ringkasan', Icon: LayoutDashboard },
  { label: 'Verifikasi Mitra', Icon: Users },
  { label: 'Kurasi Produk', Icon: ClipboardCheck },
  { label: 'Inventaris & Stok', Icon: Boxes },
  { label: 'Toko & Sosmed', Icon: Store },
  { label: 'Pop-Up Booth', Icon: CalendarDays },
]
type Res = { error: { message: string } | null; data?: unknown }
type Run = (q: PromiseLike<Res>, ok?: string) => Promise<boolean>
type Tone = 'y' | 'g' | 'r'
type Decision = 'approved' | 'rejected' | 'price'

const cleanTime = (t: string) => t.replace(/\s*wita/i, '').trim()
const CUR = {
  pending: { label: 'Menunggu', tone: 'y' as Tone, Icon: Clock, title: 'Menunggu keputusanmu', note: 'Cek harga dan margin, lalu setujui agar tayang di katalog, atau tolak jika belum layak.' },
  approved: { label: 'Disetujui', tone: 'g' as Tone, Icon: CheckCircle2, title: 'Sudah tayang', note: 'Produk ini tampil di katalog diTuju dan bisa dilihat pembeli.' },
  rejected: { label: 'Ditolak', tone: 'r' as Tone, Icon: XCircle, title: 'Tidak ditayangkan', note: 'Produk ini ditolak dan tidak tampil di katalog.' },
}
const fmtDate = (v?: string | null) => (v ? new Date(v).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
const createdOf = (p: Product) => (p as Product & { created_at?: string | null }).created_at
const dateParts = (d: string) => {
  const x = new Date(d + 'T00:00:00')
  if (Number.isNaN(x.getTime())) return { day: '–', mon: '' }
  return { day: String(x.getDate()), mon: x.toLocaleDateString('id-ID', { month: 'short' }) }
}
const defaultHoursByDay = (dayIndex: number) => {
  if (dayIndex === 5 || dayIndex === 6) {
    return { open: '09.00', close: '16.00' }
  }
  return { open: '10.30', close: '16.30' }
}

export default function DashboardOwner() {
  const [tab, setTab] = useState(0)
  const [mitras, setMitras] = useState<Mitra[]>([])
  const [products, setProducts] = useState<PricedProduct[]>([])
  const [store, setStore] = useState<StoreWithMaps | null>(null)
  const [schedules, setSchedules] = useState<ScheduleWithMaps[]>([])
  const [cfg, setCfg] = useState<PricingCfg>(DEFAULT_CFG)
  const toast = useToast()
  const { signOut, profile } = useAuth()
  const [ready, setReady] = useState(false)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(null)
  const acting = useRef(false)
  const loaded = useRef(false)
  const setMsg = (m: { t: 'ok' | 'crit'; m: string } | null) => {
    if (m) (m.t === 'ok' ? toast.success : toast.error)(m.m)
  }

  const load = useCallback(async () => {
    try {
      const [u, p, s, sc, ps] = await withTimeout(
        Promise.all([
          supabase.from('users').select('*').eq('role', 'mitra').order('created_at', { ascending: false }),
          supabase.from('products').select('*, users(brand_name), product_pricing(mitra_price, markup_type, markup_value)').order('created_at', { ascending: false }),
          supabase.from('store_settings').select('*').limit(1).maybeSingle(),
          supabase.from('popup_schedules').select('*, popup_items(allocated_qty, products(name))').order('event_date', { ascending: false }),
          supabase.from('pricing_settings').select('*').limit(1).maybeSingle(),
        ]),
        25000
      )
      const bad = [u, p, s, sc].find(r => r.error)
      if (bad?.error) throw bad.error
      setMitras((u.data as Mitra[]) || [])
      setProducts((p.data as PricedProduct[]) || [])
      setStore(s.data as StoreWithMaps | null)
      setSchedules((sc.data as ScheduleWithMaps[]) || [])
      const c = ps.data as { default_markup_percent: number; round_step: number } | null
      if (!ps.error && c) setCfg({ default_markup_percent: Number(c.default_markup_percent), round_step: Number(c.round_step) || 500 })
      setLoadErr(null)
      loaded.current = true
    } catch (e) {
      if (isSessionError(e)) { toast.error(errMsg(e)); signOut(); return }
      if (loaded.current) toast.error(errMsg(e))
      else setLoadErr(errMsg(e))
    } finally {
      setReady(true)
    }
  }, [toast, signOut])

  useEffect(() => {
    load()
  }, [load])

  const run: Run = async (q, okMsg) => {
    if (acting.current) return false
    acting.current = true
    try {
      const { error, data } = await withTimeout(q)
      if (error) throw error
      if (Array.isArray(data) && data.length === 0) {
        await load()
        throw new UserError('Perubahan tidak tersimpan. Data mungkin sudah berubah atau kamu tidak punya izin. Daftar sudah dimuat ulang, silakan coba lagi.')
      }
      if (okMsg) toast.success(okMsg)
      await load()
      return true
    } catch (e) {
      if (isSessionError(e)) { toast.error(errMsg(e)); signOut(); return false }
      toast.error(errMsg(e))
      return false
    } finally {
      acting.current = false
    }
  }
  const blocked = !!loadErr

  const live = products.filter(p => p.curation_status === 'approved')
  const pending = products.filter(p => p.curation_status === 'pending')
  const critical = live.filter(p => p.stock <= 5)
  const pendingMitra = mitras.filter(m => m.verification_status === 'pending')
  const brand = (p: Product) => (p.mitra_id ? p.users?.brand_name || 'Mitra' : 'Original diTuju')
  const detail = useMemo(() => products.find(p => p.id === detailId) || null, [products, detailId])
  const closeDetail = useCallback(() => setDetailId(null), [])
  const profit = products.reduce((a, p) => {
    const pr = pricingOf(p)
    return pr ? a + p.sold_count * (p.price - pr.mitra_price) : a
  }, 0)

  const decide = (p: Product, decision: Decision, pr?: PriceInput) =>
    run(
      supabase.rpc('dt_curate_product', {
        p_id: String(p.id),
        p_decision: decision,
        p_markup_type: pr?.type ?? null,
        p_markup_value: pr?.value ?? null,
        p_mitra_price: pr?.mitra ?? null,
      }),
      decision === 'approved' ? 'Produk disetujui.' : decision === 'rejected' ? 'Produk ditolak.' : 'Harga produk diperbarui.'
    )
  const reject = (p: Product) => (window.confirm(`Tolak produk "${p.name}"?`) ? decide(p, 'rejected') : Promise.resolve(false))

  const first = (profile?.full_name || '').split(' ')[0] || 'Owner'
  const todo = pendingMitra.length + pending.length
  const summary = todo > 0
    ? `Ada ${pendingMitra.length} mitra menunggu verifikasi dan ${pending.length} produk menunggu kurasi.`
    : 'Semua beres. Tidak ada mitra atau produk yang perlu ditinjau saat ini.'

  return (
    <div className="dash">
      <header className="mp-head">
        <Link to="/" className="mp-brand" aria-label="diTuju, ke beranda">
          <img src="/logo.png" alt="" />
          <span><b>Dashboard Owner</b><small>Kelola mitra, produk, toko, dan pop-up</small></span>
        </Link>
        <DashNav />
      </header>

      <main className="mp-main">
        <section className="mp-hero">
          <div>
            <span className="mp-eyebrow">Panel pengelola</span>
            <h1>Halo, {first} 👋</h1>
            <p>{summary}</p>
          </div>
          <button className="mp-cta" onClick={() => setAddOpen(true)} disabled={blocked}>
            <Plus size={20} strokeWidth={2.8} aria-hidden="true" /> Produk Original diTuju
          </button>
        </section>

        <div className="od-tabs" role="tablist" aria-label="Menu dashboard">
          {TABS.map(({ label, Icon }, i) => {
            const n = i === 1 ? pendingMitra.length : i === 2 ? pending.length : 0
            return (
              <button key={label} role="tab" className="od-tab" aria-selected={!blocked && tab === i} onClick={() => setTab(i)}>
                <Icon aria-hidden="true" />
                {label}
                {n > 0 && <span className="od-n">{n}</span>}
              </button>
            )
          })}
        </div>

        {loadErr && (
          <LoadError
            message={loadErr}
            onRetry={() => {
              setReady(false)
              setLoadErr(null)
              load()
            }}
          />
        )}
        {!ready && !loadErr && (
          <div className="mp-grid" aria-busy="true">
            {Array.from({ length: 4 }).map((_, k) => (
              <div className="mp-card mp-skel" key={k} aria-hidden="true"><div className="mp-ph-img" /><div className="mp-body"><i /><i /><i /></div></div>
            ))}
          </div>
        )}

        {ready && !blocked && tab === 0 && (
          <>
            <div className="mp-stats">
              <div className="mp-stat">
                <i><Users /></i>
                <div className="od-stat-col">
                  <b>{mitras.filter(m => m.verification_status === 'approved').length}</b>
                  <span>Mitra aktif</span>
                </div>
              </div>
              <div className="mp-stat">
                <i><Package /></i>
                <div className="od-stat-col">
                  <b>{live.length}</b>
                  <span>Produk tayang</span>
                </div>
              </div>
              <div className="mp-stat">
                <i><ClipboardCheck /></i>
                <div className="od-stat-col">
                  <b>{pending.length}</b>
                  <span>Kurasi pending</span>
                </div>
              </div>
              <div className="mp-stat">
                <i><Wallet /></i>
                <div className="od-stat-col">
                  <b className="od-profit-val" style={{ fontSize: profit >= 1_000_000 ? 16 : 18 }}>{rupiah(profit)}</b>
                  <span>Laba konsinyasi (≈)</span>
                  <small>dari produk mitra</small>
                </div>
              </div>
            </div>

            <div className="od-todo">
              <Todo tone="r" Icon={AlertTriangle} n={critical.length} title="Produk stok kritis (≤ 5)" cta="Cek stok" onClick={() => setTab(3)} />
              <Todo tone="y" Icon={Users} n={pendingMitra.length} title="Mitra menunggu verifikasi" cta="Tinjau" onClick={() => setTab(1)} />
              <Todo tone="y" Icon={ClipboardCheck} n={pending.length} title="Produk menunggu kurasi" cta="Kurasi" onClick={() => setTab(2)} />
            </div>

            <section className="mp-panel">
              <div className="mp-ph">
                <h2>Stok kritis<small>{critical.length > 0 ? `${critical.length} produk` : ''}</small></h2>
                <button className="mp-btn soft" onClick={() => setTab(3)}>Ke Inventaris <ArrowRight aria-hidden="true" /></button>
              </div>
              {critical.length === 0 ? (
                <p className="od-empty-sm">Semua stok aman, tidak ada produk dengan stok ≤ 5.</p>
              ) : (
                critical.slice(0, 3).map(p => (
                  <div className="od-mini" key={p.id}>
                    <button className="od-thumb" onClick={() => setDetailId(p.id)} aria-label={`Lihat detail ${p.name}`}>
                      <ProductImage src={p.image_url} alt="" className="thumb" />
                    </button>
                    <div className="od-info">
                      <button className="od-name" onClick={() => setDetailId(p.id)}>{p.name}</button>
                      <span className="muted od-brand">{brand(p)}</span>
                    </div>
                    <div className="od-mini-end">
                      <span className="od-stock low">Sisa {p.stock}</span>
                      <button className="mp-btn soft od-mini-btn" onClick={() => setTab(3)}>Ke Inventaris <ArrowRight aria-hidden="true" /></button>
                    </div>
                  </div>
                ))
              )}
            </section>

            <section className="mp-panel">
              <div className="mp-ph">
                <h2>Verifikasi mitra<small>{pendingMitra.length > 0 ? `${pendingMitra.length} menunggu` : ''}</small></h2>
                <button className="mp-btn soft" onClick={() => setTab(1)}>Lihat semua <ArrowRight aria-hidden="true" /></button>
              </div>
              {pendingMitra.length === 0 ? (
                <p className="od-empty-sm">Tidak ada antrean verifikasi mitra saat ini.</p>
              ) : (
                pendingMitra.slice(0, 3).map(m => (
                  <div className="od-mini" key={m.id}>
                    <div className="od-info">
                      <b className="od-name">{m.brand_name || m.full_name}</b>
                      <span className="muted od-brand">{m.full_name}</span>
                    </div>
                    <div className="od-mini-end">
                      <button className="mp-btn soft od-mini-btn" onClick={() => setTab(1)}>Verifikasi <ArrowRight aria-hidden="true" /></button>
                    </div>
                  </div>
                ))
              )}
            </section>

            <section className="mp-panel">
              <div className="mp-ph">
                <h2>Kurasi produk<small>{pending.length > 0 ? `${pending.length} menunggu` : ''}</small></h2>
                <button className="mp-btn soft" onClick={() => setTab(2)}>Lihat semua <ArrowRight aria-hidden="true" /></button>
              </div>
              {pending.length === 0 ? (
                <p className="od-empty-sm">Tidak ada antrean kurasi produk saat ini.</p>
              ) : (
                pending.slice(0, 3).map(p => (
                  <div className="od-mini" key={p.id}>
                    <button className="od-thumb" onClick={() => setDetailId(p.id)} aria-label={`Lihat detail ${p.name}`}>
                      <ProductImage src={p.image_url} alt="" className="thumb" />
                    </button>
                    <div className="od-info">
                      <button className="od-name" onClick={() => setDetailId(p.id)}>{p.name}</button>
                      <span className="muted od-brand">{brand(p)} · {rupiah(p.price)}</span>
                    </div>
                    <div className="od-mini-end">
                      <button className="mp-btn soft od-mini-btn" onClick={() => setTab(2)}>Kurasi <ArrowRight aria-hidden="true" /></button>
                    </div>
                  </div>
                ))
              )}
            </section>
          </>
        )}

        {ready && !blocked && tab === 1 && <MitraVerification mitras={mitras} run={run} />}

        {ready && !blocked && tab === 2 && (
          <section className="mp-panel">
            <div className="mp-ph"><h2>Kurasi Produk<small>{pending.length > 0 ? `${pending.length} menunggu` : ''}</small></h2></div>
            <MarginCard key={cfg.default_markup_percent} cfg={cfg} run={run} />
            <p className="od-sub">Klik produk untuk melihat foto dan mengatur harga sebelum memutuskan.</p>
            <div className="mp-grid">
              {pending.length === 0 && (
                <div className="mp-empty"><div className="em" aria-hidden="true">✅</div><h3>Tidak ada antrean kurasi</h3><p>Semua produk yang diajukan sudah diputuskan.</p></div>
              )}
              {pending.map(p => {
                const i = products.indexOf(p)
                const n = galleryOf(p).length
                const pr = pricingOf(p)
                return (
                  <article className="mp-card od-card" key={p.id}>
                    <button className="od-open" onClick={() => setDetailId(p.id)} aria-label={`Lihat detail ${p.name}`}>
                      <div className="mp-ph-img" style={{ background: CARD_BG[i % 6] }}>
                        <ProductImage src={p.image_url} alt="" fallback={productArt(i)} lazy />
                        <span className="mp-tag y"><Clock aria-hidden="true" /> Menunggu</span>
                        {n > 1 && <span className="mp-count"><Images aria-hidden="true" /> {n}</span>}
                      </div>
                      <div className="mp-body">
                        <h3>{p.name}</h3>
                        <span className="cat">{brand(p)} · {p.category}</span>
                        <span className="price">{rupiah(p.price)}<small className="pr-tag">harga toko</small></span>
                        {pr && <span className="pr-sub">Mitra terima {rupiah(pr.mitra_price)} · untung +{rupiah(p.price - pr.mitra_price)}</span>}
                        <div className="mp-meta"><span>Stok {p.stock}</span></div>
                      </div>
                    </button>
                    <div className="od-acts">
                      <button className="mp-btn wa" onClick={() => decide(p, 'approved')}><Check aria-hidden="true" /> Setujui</button>
                      <button className="mp-btn" onClick={() => reject(p)}><X aria-hidden="true" /> Tolak</button>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        )}

        {ready && !blocked && tab === 3 && <Inventory live={live} brand={brand} run={run} onAdd={() => setAddOpen(true)} onOpen={p => setDetailId(p.id)} />}
        {ready && !blocked && tab === 4 && <StoreTab key={store?.id || 'new'} store={store} run={run} />}
        {ready && !blocked && tab === 5 && <PopupTab key={schedules.length} live={live} schedules={schedules} run={run} setMsg={setMsg} />}
      </main>

      {addOpen && <ProductModal mitraId={null} onClose={() => setAddOpen(false)} onDone={load} />}
      {detail && (
        <OwnerProductDetail
          p={detail}
          index={products.indexOf(detail)}
          brand={brand(detail)}
          step={cfg.round_step}
          onClose={closeDetail}
          onDecide={(d, pr) => decide(detail, d, pr)}
          onReject={() => reject(detail)}
        />
      )}
    </div>
  )
}

function Todo({ tone, Icon, n, title, cta, onClick }: { tone: 'y' | 'r'; Icon: typeof Users; n: number; title: string; cta: string; onClick: () => void }) {
  return (
    <div className={`od-ti ${n > 0 ? tone : ''}`}>
      <i><Icon aria-hidden="true" /></i>
      <div><b>{n}</b><span>{title}</span></div>
      {n > 0
        ? <button className="mp-btn" onClick={onClick}>{cta} <ArrowRight aria-hidden="true" /></button>
        : <span className="od-ok"><Check aria-hidden="true" /> Aman</span>}
    </div>
  )
}

/** Margin default untuk produk baru yang diajukan mitra. */
function MarginCard({ cfg, run }: { cfg: PricingCfg; run: Run }) {
  const [v, setV] = useState(String(cfg.default_markup_percent))
  const n = Number(v)
  const bad = v === '' || !Number.isFinite(n) || n < 0 || n > 200
  const same = !bad && n === cfg.default_markup_percent
  return (
    <div className="pr-cfg">
      <div>
        <b>Margin default konsinyasi</b>
        <span className="d">Otomatis ditambahkan ke harga mitra saat produk baru diajukan. Kamu tetap bisa mengubahnya per produk.</span>
      </div>
      <div className="pr-cfg-in">
        <input className={`in sm${bad ? ' bad' : ''}`} type="number" min={0} max={200} step={0.5} value={v} onChange={e => setV(e.target.value)} aria-label="Margin default dalam persen" aria-invalid={bad} />
        <em>%</em>
        <button className="mp-btn" disabled={bad || same} onClick={() => run(supabase.rpc('dt_set_default_markup', { p_percent: n }), 'Margin default disimpan.')}>Simpan</button>
      </div>
      <p className="pr-eg">
        {bad ? 'Isi angka 0 – 200.' : `Contoh: mitra Rp 20.000 → harga di toko ${rupiah(sellPrice(20000, 'percent', n, cfg.round_step))} (dibulatkan ke atas ke kelipatan ${rupiah(cfg.round_step)}).`}
      </p>
    </div>
  )
}

function OwnerProductDetail({ p, index, brand, step, onClose, onDecide, onReject }: {
  p: PricedProduct; index: number; brand: string; step: number; onClose: () => void
  onDecide: (d: Decision, pr?: PriceInput) => Promise<boolean>; onReject: () => Promise<boolean>
}) {
  const gal = galleryOf(p)
  const pr = pricingOf(p)
  const [cur, setCur] = useState(0)
  const [busy, setBusy] = useState(false)
  const [mitra, setMitra] = useState(String(pr?.mitra_price ?? ''))
  const [type, setType] = useState<'percent' | 'fixed'>(pr?.markup_type ?? 'percent')
  const [val, setVal] = useState(String(pr?.markup_value ?? 0))
  const closeRef = useRef<HTMLButtonElement>(null)
  const touchX = useRef<number | null>(null)
  const c = CUR[p.curation_status]
  const low = p.curation_status === 'approved' && p.stock <= 5
  const go = useCallback((d: number) => { if (gal.length > 1) setCur(x => (x + d + gal.length) % gal.length) }, [gal.length])

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.target instanceof HTMLInputElement) return
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose, go])

  const mpN = Number(mitra), valN = Number(val)
  const err = pr ? validatePrice(mpN, type, valN) : ''
  const sell = pr && !err ? sellPrice(mpN, type, valN, step) : p.price
  const gain = sell - (pr ? mpN : 0)
  const gainPct = pr && mpN > 0 ? Math.round((gain / mpN) * 1000) / 10 : 0
  const changed = !!pr && (mpN !== pr.mitra_price || type !== pr.markup_type || valN !== pr.markup_value)
  const input: PriceInput | undefined = pr && !err ? { type, value: valN, mitra: mpN } : undefined

  const created = fmtDate(createdOf(p))
  const act = async (fn: () => Promise<boolean>, closeAfter: boolean) => {
    setBusy(true)
    const ok = await fn()
    setBusy(false)
    if (ok && closeAfter) onClose()
  }
  const ix = Math.max(index, 0)

  return (
    <div className="mp-back" onClick={onClose}>
      <div
        className="mp-dlg"
        role="dialog"
        aria-modal="true"
        aria-label={p.name}
        onClick={e => e.stopPropagation()}
        style={{ maxHeight: '94vh', overflowY: 'visible' }}
      >
        <button ref={closeRef} className="mp-x" onClick={onClose} aria-label="Tutup"><X /></button>

        <div className="mp-gal" style={{ background: CARD_BG[ix % 6] }}
          onTouchStart={e => { touchX.current = e.touches[0].clientX }}
          onTouchEnd={e => { if (touchX.current == null) return; const dx = e.changedTouches[0].clientX - touchX.current; touchX.current = null; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1) }}>
          <ProductImage key={cur} src={gal[cur] ?? null} alt={`${p.name} – foto ${cur + 1}`} fallback={productArt(ix)} />
          <span className={`mp-tag ${c.tone}`}><c.Icon aria-hidden="true" /> {c.label}</span>
          {gal.length > 1 && (
            <>
              <button className="mp-nav prev" onClick={() => go(-1)} aria-label="Foto sebelumnya"><ChevronLeft /></button>
              <button className="mp-nav next" onClick={() => go(1)} aria-label="Foto berikutnya"><ChevronRight /></button>
              <span className="mp-pc">{cur + 1}/{gal.length}</span>
              <div className="mp-th">
                {gal.map((g, k) => (
                  <button key={k} className={k === cur ? 'on' : ''} onClick={() => setCur(k)} aria-label={`Lihat foto ${k + 1}`} aria-current={k === cur}><ProductImage src={g} alt="" /></button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="mp-info" style={{ overflowY: 'visible', maxHeight: 'none', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: 20 }}>{p.name}</h2>
            <p className="price" style={{ margin: 0 }}>{rupiah(p.price)}<small className="pr-tag">harga di toko</small></p>
          </div>
          <div className={`mp-state ${c.tone}`} style={{ margin: 0, padding: '8px 12px', fontSize: 12 }}>
            <c.Icon aria-hidden="true" />
            <div><b>{c.title}</b> — {c.note}</div>
          </div>

          {pr && (
            <div className="pr-box" style={{ margin: 0, padding: '10px 12px' }}>
              <h4 style={{ margin: '0 0 8px', fontSize: 13 }}>Harga konsinyasi</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 0.85fr) minmax(0, 1.35fr)', gap: 10, alignItems: 'end' }}>
                <div className="pr-f" style={{ margin: 0, minWidth: 0 }}>
                  <span>Harga mitra (Rp)</span>
                  <div className="in" aria-readonly="true" style={{ display: 'flex', alignItems: 'center', background: '#F6F2EC', color: 'var(--muted)', cursor: 'default' }}>
                    {rupiah(pr.mitra_price)}
                  </div>
                </div>
                <div className="pr-f" style={{ margin: 0, minWidth: 0 }}>
                  <span>Margin diTuju</span>
                  <div className="pr-row" style={{ display: 'flex', gap: 6, minWidth: 0 }}>
                    <div className="pr-seg" role="group" aria-label="Jenis margin" style={{ flex: 'none' }}>
                      <button type="button" aria-pressed={type === 'percent'} onClick={() => setType('percent')}>%</button>
                      <button type="button" aria-pressed={type === 'fixed'} onClick={() => setType('fixed')}>Rp</button>
                    </div>
                    <input className="in" style={{ flex: 1, minWidth: 0, width: '100%' }} type="number" inputMode="decimal" min={0} step={type === 'percent' ? 0.5 : 500} value={val} onChange={e => setVal(e.target.value)} aria-label="Nilai margin" />
                  </div>
                </div>
              </div>
              <dl className="pr-sum" style={{ margin: '8px 0 0' }}>
                <div><dt>Mitra terima</dt><dd>{rupiah(pr.mitra_price)}</dd></div>
                <div className="gain"><dt>Untung diTuju</dt><dd>{err ? '—' : <>+{rupiah(gain)} <small>({gainPct}%)</small></>}</dd></div>
                <div className="big"><dt>Harga di toko</dt><dd>{err ? '—' : rupiah(sell)}</dd></div>
              </dl>
              {err && <span className="ferr" role="alert">{err}</span>}
              {!err && <p className="muted" style={{ margin: '6px 0 0', fontSize: 11 }}>Kelipatan {rupiah(step)} · dihitung ulang oleh server saat disimpan.</p>}
            </div>
          )}

          <dl className="mp-spec" style={{ margin: 0, fontSize: 12.5 }}>
            <dt>Dibuat oleh</dt><dd>{brand}</dd>
            <dt>Kategori</dt><dd>{p.category}</dd>
            <dt>Stok</dt><dd className={low || (p.curation_status === 'approved' && p.stock <= 0) ? 'low' : ''}>{p.stock <= 0 ? 'Habis' : low ? `${p.stock} (hampir habis)` : `${p.stock} pcs`}</dd>
            <dt>Terjual</dt><dd>{p.sold_count} pcs{p.sold_count > 0 ? ` · ≈ ${rupiah(p.sold_count * p.price)}` : ''}</dd>
            {(p.badges || []).length > 0 && (<><dt>Label</dt><dd>{(p.badges || []).join(', ')}</dd></>)}
            {created && (<><dt>Diajukan</dt><dd>{created}</dd></>)}
          </dl>
          <div className="mp-acts" style={{ marginTop: 2 }}>
            {p.curation_status === 'pending' && (
              <>
                <button className="mp-btn wa" disabled={busy || (!!pr && !!err)} onClick={() => act(() => onDecide('approved', input), true)}><Check aria-hidden="true" /> Setujui{changed ? ' dengan harga ini' : ''}</button>
                <button className="mp-btn" disabled={busy} onClick={() => act(onReject, true)}><X aria-hidden="true" /> Tolak</button>
              </>
            )}
            {p.curation_status !== 'pending' && pr && (
              <button className="mp-btn" disabled={busy || !changed || !!err} onClick={() => act(() => onDecide('price', input), false)}>Simpan harga</button>
            )}
            {p.curation_status === 'approved' && <a className="mp-btn soft" href="/#katalog">Lihat di toko</a>}
            <button className="mp-btn soft" onClick={onClose}>Tutup</button>
          </div>
        </div>
      </div>
    </div>
  )
}

const ORIGINS = [
  { key: 'all', label: 'Semua asal' },
  { key: 'original', label: 'Original diTuju' },
  { key: 'mitra', label: 'Mitra' },
] as const
const STOCKS = [
  { key: 'all', label: 'Semua stok' },
  { key: 'low', label: 'Kritis (1–5)' },
  { key: 'empty', label: 'Habis (0)' },
] as const

function Inventory({ live, brand, run, onAdd, onOpen }: { live: PricedProduct[]; brand: (p: Product) => string; run: Run; onAdd: () => void; onOpen: (p: Product) => void }) {
  const [search, setSearch] = useState('')
  const [origin, setOrigin] = useState<'all' | 'original' | 'mitra'>('all')
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'empty'>('all')
  const [soldQty, setSoldQty] = useState<Record<string, string>>({})
  const [restockQty, setRestockQty] = useState<Record<string, string>>({})
  const [del, setDel] = useState<Product | null>(null)
  const [deleting, setDeleting] = useState(false)

  const confirmDelete = async () => {
    if (!del || deleting) return
    setDeleting(true)
    const ok = await run(supabase.from('products').delete().eq('id', del.id).select('id'), `Produk "${del.name}" dihapus.`)
    if (ok) {
      const paths = [...new Set(galleryOf(del).map(u => storagePathOf(u)).filter((x): x is string => !!x))]
      if (paths.length) supabase.storage.from('product-images').remove(paths).then(() => {}, () => {})
      setDel(null)
    }
    setDeleting(false)
  }

  const filtered = live
    .filter(p => {
      if (origin === 'original' && p.mitra_id) return false
      if (origin === 'mitra' && !p.mitra_id) return false
      if (stockFilter === 'low' && (p.stock <= 0 || p.stock > 5)) return false
      if (stockFilter === 'empty' && p.stock > 0) return false
      const q = search.trim().toLowerCase()
      if (!q) return true
      return p.name.toLowerCase().includes(q) || brand(p).toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'id'))

  return (
    <section className="mp-panel">
      <div className="mp-ph">
        <h2>Inventaris &amp; Stok<small>{live.length > 0 ? `${live.length} produk tayang` : ''}</small></h2>
        <button className="mp-btn" onClick={onAdd}><Plus aria-hidden="true" /> Produk Original diTuju</button>
      </div>

      <div className="mp-bar">
        <div className="od-seg" role="group" aria-label="Filter asal produk">
          {ORIGINS.map(o => <button key={o.key} className="mp-chip" aria-pressed={origin === o.key} onClick={() => setOrigin(o.key)}>{o.label}</button>)}
        </div>
        <div className="od-seg" role="group" aria-label="Filter kondisi stok">
          {STOCKS.map(o => <button key={o.key} className="mp-chip" aria-pressed={stockFilter === o.key} onClick={() => setStockFilter(o.key)}>{o.label}</button>)}
        </div>
        <label className="mp-search"><Search aria-hidden="true" /><input type="search" maxLength={80} placeholder="Cari produk, mitra, kategori…" value={search} onChange={e => setSearch(e.target.value)} aria-label="Cari produk" /></label>
      </div>

      {filtered.length === 0 && (
        <div className="mp-empty"><div className="em" aria-hidden="true">🔎</div><h3>Tidak ada produk yang cocok</h3><p>Coba ganti filter atau kata kunci pencarianmu.</p></div>
      )}

      <div className="od-list">
        {filtered.map(p => {
          const soldRaw = soldQty[p.id] ?? ''
          const qtySold = soldRaw === '' ? 1 : Number(soldRaw)
          const validSold = p.stock > 0 && Number.isInteger(qtySold) && qtySold >= 1 && qtySold <= p.stock
          const soldBad = soldRaw !== '' && !validSold

          const restockRaw = restockQty[p.id] ?? ''
          const qtyRestock = restockRaw === '' ? 0 : Number(restockRaw)
          const validRestock = Number.isInteger(qtyRestock) && qtyRestock >= 1 && p.stock + qtyRestock <= 100000
          const restockBad = restockRaw !== '' && !validRestock
          const hasNew = (p.badges || []).includes('New')
          const pr = pricingOf(p)

          return (
            <article className="od-item" key={p.id}>
              <button className="od-thumb" onClick={() => onOpen(p)} aria-label={`Lihat detail ${p.name}`}>
                <ProductImage src={p.image_url} alt="" className="thumb" />
              </button>
              <div className="od-info">
                <button className="od-name" onClick={() => onOpen(p)}>{p.name}</button>
                <span className="muted">
                  {brand(p)} · toko {rupiah(p.price)}{pr ? ` · mitra ${rupiah(pr.mitra_price)}` : ''} · terjual {p.sold_count}
                </span>
              </div>
              <span className={`od-stock${p.stock <= 5 ? ' low' : ''}`}>Stok {p.stock}{p.stock <= 5 ? ' ⚠' : ''}</span>

              <div className="od-ctl">
                <span className="od-grp">
                  <input
                    className={`in sm${soldBad ? ' bad' : ''}`}
                    aria-invalid={soldBad}
                    step={1}
                    type="number"
                    min={1}
                    max={Math.max(1, p.stock)}
                    disabled={p.stock <= 0}
                    placeholder="1"
                    value={soldRaw}
                    onChange={e => setSoldQty({ ...soldQty, [p.id]: e.target.value })}
                    aria-label={`Jumlah terjual ${p.name}`}
                  />
                  <button
                    className="b o"
                    disabled={!validSold}
                    onClick={async () => {
                      const ok = await run(
                        supabase
                          .from('products')
                          .update({ stock: p.stock - qtySold, sold_count: p.sold_count + qtySold })
                          .eq('id', p.id)
                          .eq('stock', p.stock)
                          .select('id'),
                        `Tercatat ${qtySold} pcs terjual untuk "${p.name}".`
                      )
                      if (ok) setSoldQty({ ...soldQty, [p.id]: '' })
                    }}
                  >
                    − Terjual
                  </button>
                </span>

                <span className="od-grp">
                  <input
                    className={`in sm${restockBad ? ' bad' : ''}`}
                    aria-invalid={restockBad}
                    step={1}
                    type="number"
                    min="1"
                    placeholder="0"
                    value={restockRaw}
                    onChange={e => setRestockQty({ ...restockQty, [p.id]: e.target.value })}
                    aria-label={`Jumlah restock ${p.name}`}
                  />
                  <button
                    className="b"
                    disabled={!validRestock}
                    onClick={async () => {
                      const ok = await run(
                        supabase.from('products').update({ stock: p.stock + qtyRestock }).eq('id', p.id).eq('stock', p.stock).select('id'),
                        `Stok "${p.name}" ditambah +${qtyRestock}.`
                      )
                      if (ok) setRestockQty({ ...restockQty, [p.id]: '' })
                    }}
                  >
                    + Restock
                  </button>
                </span>

                <button
                  className={`od-new${hasNew ? ' on' : ''}`}
                  aria-pressed={hasNew}
                  onClick={() =>
                    run(
                      supabase
                        .from('products')
                        .update({ badges: hasNew ? (p.badges || []).filter(b => b !== 'New') : [...(p.badges || []), 'New'] })
                        .eq('id', p.id)
                        .select('id')
                    )
                  }
                >
                  {hasNew ? '✓ Badge New' : 'Badge New'}
                </button>
                <button className="od-del" onClick={() => setDel(p)} aria-label={`Hapus produk ${p.name}`}>
                  <Trash2 aria-hidden="true" /> Hapus
                </button>
              </div>
              {(soldBad || restockBad) && (
                <span className="ferr" role="alert">
                  {soldBad ? `Jumlah terjual harus bilangan bulat 1–${p.stock}.` : 'Jumlah restock harus bilangan bulat ≥ 1 (total stok maksimal 100.000).'}
                </span>
              )}
            </article>
          )
        })}
      </div>

      {del && (
        <Modal title="Hapus produk ini?" onClose={() => setDel(null)} locked={deleting}>
          <p style={{ margin: '0 0 8px' }}>
            <b>{del.name}</b> milik <b>{brand(del)}</b> akan dihapus permanen dari katalog dan inventaris. Foto produk dan alokasinya di jadwal pop-up
            juga ikut hilang. Tindakan ini tidak bisa dibatalkan.
          </p>
          <p className="muted" style={{ margin: 0 }}>Stok saat ini {del.stock} pcs · terjual {del.sold_count} pcs.</p>
          <div className="od-del-actions">
            <button className="b o" onClick={() => setDel(null)} disabled={deleting}>Batal</button>
            <button className="b red" onClick={confirmDelete} disabled={deleting}>{deleting ? 'Menghapus…' : 'Ya, hapus produk'}</button>
          </div>
        </Modal>
      )}
    </section>
  )
}

function StoreTab({ store, run }: { store: StoreWithMaps | null; run: Run }) {
  const toast = useToast()
  const witaDay = useMemo(() => {
    const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Makassar', weekday: 'short' }).format(new Date())
    const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
    return map[wd] ?? new Date().getDay()
  }, [])
  const defHours = defaultHoursByDay(witaDay)

  const [f, setF] = useState({
    is_open_today: store?.is_open_today ?? true,
    open_time: store?.open_time ? cleanTime(store.open_time) : defHours.open,
    close_time: store?.close_time ? cleanTime(store.close_time) : defHours.close,
    operational_note: store?.operational_note || '',
    google_maps_url: store?.google_maps_url || '',
    whatsapp_admin: store?.whatsapp_admin || '',
    instagram_url: store?.instagram_url || '',
    tiktok_url: store?.tiktok_url || '',
    threads_url: store?.threads_url || '',
  })
  const [links, setLinks] = useState<{ name: string; url: string }[]>(store?.other_links || [])
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const clear = (k: string) => setErrs(p => { if (!(k in p)) return p; const n = { ...p }; delete n[k]; return n })

  const t = (k: Exclude<keyof typeof f, 'is_open_today'>, label: string, ph = '', max = 200) => (
    <label className="f">
      {label}
      <input
        className={`in${errs[k] ? ' bad' : ''}`}
        value={f[k]}
        placeholder={ph}
        maxLength={max}
        aria-invalid={!!errs[k]}
        onChange={e => { setF({ ...f, [k]: e.target.value }); clear(k) }}
      />
      {errs[k] && <span className="ferr" role="alert">{errs[k]}</span>}
    </label>
  )

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    const er: Record<string, string> = {}
    const open = f.open_time.trim()
    const close = f.close_time.trim()
    if (!isTime(open)) er.open_time = 'Format jam: 10.30 atau 10:30.'
    if (!isTime(close)) er.close_time = 'Format jam: 16.30 atau 16:30.'
    if (!er.open_time && !er.close_time && toMinutes(close) <= toMinutes(open)) {
      er.close_time = 'Jam tutup harus setelah jam buka.'
    }
    const mapsRaw = f.google_maps_url.trim()
    if (mapsRaw && !safeUrl(mapsRaw)) {
      er.google_maps_url = 'Harus berupa URL lengkap, mis. https://maps.app.goo.gl/…'
    }
    const wa = waDigits(f.whatsapp_admin)
    if (!/^\d{10,15}$/.test(wa)) er.whatsapp_admin = 'Nomor WhatsApp tidak valid (contoh: 6281234567890).'
    ;(['instagram_url', 'tiktok_url', 'threads_url'] as const).forEach(k => {
      const v = f[k].trim()
      if (v && !safeUrl(v)) er[k] = 'Harus berupa URL lengkap, mis. https://instagram.com/dituju'
    })
    const cleaned = links.map(l => ({ name: l.name.trim(), url: l.url.trim() })).filter(l => l.name || l.url)
    for (const l of cleaned) {
      if (!l.name || !l.url) { er.links = 'Lengkapi nama dan URL pada semua link lainnya (atau hapus barisnya).'; break }
      if (!safeUrl(l.url)) { er.links = `Link "${l.name}" bukan URL yang valid (harus diawali https://).`; break }
    }
    const names = cleaned.map(l => l.name.toLowerCase())
    if (!er.links && new Set(names).size !== names.length) er.links = 'Nama link tidak boleh kembar.'
    if (!er.links && cleaned.length > 10) er.links = 'Maksimal 10 link lainnya.'
    setErrs(er)
    if (Object.keys(er).length) return toast.error('Periksa kembali isian yang ditandai merah.')

    const row = {
      is_open_today: f.is_open_today,
      open_time: open,
      close_time: close,
      whatsapp_admin: wa,
      operational_note: f.operational_note.trim() || null,
      google_maps_url: mapsRaw ? safeUrl(mapsRaw) : null,
      instagram_url: f.instagram_url.trim() || null,
      tiktok_url: f.tiktok_url.trim() || null,
      threads_url: f.threads_url.trim() || null,
      other_links: cleaned.map(l => ({ name: l.name, url: safeUrl(l.url)! })),
      updated_at: new Date().toISOString(),
    }
    setBusy(true)
    await run(
      store
        ? supabase.from('store_settings').update(row).eq('id', store.id).select('id')
        : supabase.from('store_settings').insert(row),
      'Pengaturan toko disimpan.'
    )
    setBusy(false)
  }

  return (
    <form className="mp-panel od-form" onSubmit={save} noValidate>
      <div className="mp-ph"><h2>Toko &amp; Sosmed</h2></div>
      <p className="od-sub">Informasi ini tampil di beranda: status buka, jam operasional, link Google Maps, nomor WhatsApp, dan tautan sosial media.</p>

      <div className="od-sec">
        <h3><i><Store aria-hidden="true" /></i> Status &amp; jam operasional</h3>
        <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
          Jadwal reguler: Senin–Kamis 10.30 – 16.30 WITA · Jumat–Sabtu 09.00 – 16.00 WITA.
        </p>
        <label className="od-switch">
          <input type="checkbox" checked={f.is_open_today} onChange={e => setF({ ...f, is_open_today: e.target.checked })} />
          <span className="od-sw" aria-hidden="true" />
          <span>Toko buka hari ini<small>{f.is_open_today ? 'Beranda menampilkan “Buka Hari Ini”.' : 'Beranda menampilkan “Tutup Hari Ini”.'}</small></span>
        </label>
        <div className="g2">
          {t('open_time', 'Jam buka (WITA)', 'mis. 10.30', 5)}
          {t('close_time', 'Jam tutup (WITA)', 'mis. 16.30', 5)}
        </div>
        <div className="g2">
          {t('operational_note', 'Catatan operasional', 'Libur tanggal merah', 200)}
          {t('google_maps_url', 'Link Google Maps toko', 'https://maps.app.goo.gl/…', 300)}
        </div>
      </div>

      <div className="od-sec s2">
        <h3><i><Phone aria-hidden="true" /></i> Kontak admin</h3>
        {t('whatsapp_admin', 'WhatsApp admin (format 628…)', '6281234567890', 20)}
      </div>

      <div className="od-sec s3">
        <h3><i><Link2 aria-hidden="true" /></i> Sosial media &amp; link</h3>
        <div className="g2">
          {t('instagram_url', 'Instagram (URL)', 'https://instagram.com/…', 300)}
          {t('tiktok_url', 'TikTok (URL)', 'https://tiktok.com/@…', 300)}
        </div>
        {t('threads_url', 'Threads (URL)', 'https://threads.net/@…', 300)}
        <p style={{ fontWeight: 700, fontSize: 13, margin: '4px 0 8px' }}>Link lainnya</p>
        {links.map((l, i) => (
          <div key={i} className="od-link">
            <input className="in" placeholder="Nama" maxLength={40} value={l.name} aria-label={`Nama link ${i + 1}`}
              onChange={e => { setLinks(links.map((x, j) => (j === i ? { ...x, name: e.target.value } : x))); clear('links') }} />
            <input className="in" placeholder="https://…" maxLength={300} value={l.url} aria-label={`URL link ${i + 1}`}
              onChange={e => { setLinks(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x))); clear('links') }} />
            <button type="button" className="b o" aria-label={`Hapus link ${i + 1}`} onClick={() => { setLinks(links.filter((_, j) => j !== i)); clear('links') }}><Trash2 size={15} aria-hidden="true" /></button>
          </div>
        ))}
        {errs.links && <span className="ferr" role="alert" style={{ marginBottom: 8 }}>{errs.links}</span>}
        <button type="button" className="b o" disabled={links.length >= 10} onClick={() => setLinks([...links, { name: '', url: '' }])}>+ Tambah link</button>
      </div>

      <div className="od-save">
        <span>Perubahan tampil di beranda setelah disimpan.</span>
        <button className="mp-btn" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan pengaturan'}</button>
      </div>
    </form>
  )
}

function PopupTab({ live, schedules, run, setMsg }: { live: Product[]; schedules: ScheduleWithMaps[]; run: Run; setMsg: (m: { t: 'ok' | 'crit'; m: string } | null) => void }) {
  const empty = { event_name: '', location: '', google_maps_url: '', event_date: '', gdrive_gallery_url: '' }
  const [f, setF] = useState(empty)
  const [pick, setPick] = useState<Record<string, number>>({})
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const avail = live.filter(p => p.stock > 0)
  const clear = (k: string) => setErrs(p => { if (!(k in p)) return p; const n = { ...p }; delete n[k]; return n })
  const inp = (k: keyof typeof empty, type = 'text', max = 200, ph = '') => (
    <input className={`in${errs[k] ? ' bad' : ''}`} type={type} maxLength={max} placeholder={ph} value={f[k]} aria-invalid={!!errs[k]}
      onChange={e => { setF({ ...f, [k]: e.target.value }); clear(k) }} />
  )

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    if (lock.current) return
    const er: Record<string, string> = {}
    const name = f.event_name.replace(/\s+/g, ' ').trim()
    const loc = f.location.replace(/\s+/g, ' ').trim()
    const mapsRaw = f.google_maps_url.trim()
    const gd = f.gdrive_gallery_url.trim()
    if (name.length < 3) er.event_name = 'Nama event minimal 3 karakter.'
    if (loc.length < 3) er.location = 'Lokasi minimal 3 karakter.'
    if (mapsRaw && !safeUrl(mapsRaw)) er.google_maps_url = 'Harus berupa URL lengkap (https://…).'
    if (!f.event_date || Number.isNaN(Date.parse(f.event_date))) er.event_date = 'Pilih tanggal yang valid.'
    if (gd && !safeUrl(gd)) er.gdrive_gallery_url = 'Harus berupa URL lengkap (https://…).'
    if (!er.event_name && !er.event_date && schedules.some(s => s.event_name.trim().toLowerCase() === name.toLowerCase() && String(s.event_date) === f.event_date))
      er.event_name = 'Jadwal dengan nama dan tanggal yang sama sudah ada.'
    setErrs(er)
    if (Object.keys(er).length) return setMsg({ t: 'crit', m: 'Periksa kembali isian yang ditandai merah.' })

    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (f.event_date < today && !confirm('Tanggal event sudah lewat. Tetap simpan jadwal ini?')) return
    const entries = Object.entries(pick)
    if (!entries.length && !confirm('Belum ada barang bawaan yang dipilih. Simpan jadwal tanpa barang?')) return

    lock.current = true
    setBusy(true)
    try {
      if (entries.length) {
        const { data, error } = await withTimeout(supabase.from('products').select('id,name,stock').in('id', entries.map(([id]) => id)))
        if (error) throw error
        for (const [id, qty] of entries) {
          const row = (data || []).find((r: { id: string }) => r.id === id) as { name: string; stock: number } | undefined
          if (!row) throw new UserError('Ada produk yang sudah tidak tersedia. Muat ulang halaman lalu coba lagi.')
          if (qty > row.stock) throw new UserError(`Stok "${row.name}" sekarang hanya ${row.stock}, kurang dari ${qty} yang dipilih.`)
        }
      }
      const { data, error } = await withTimeout(
        supabase.from('popup_schedules').insert({
          event_name: name,
          location: loc,
          google_maps_url: mapsRaw ? safeUrl(mapsRaw) : null,
          event_date: f.event_date,
          gdrive_gallery_url: gd || null,
          is_active: true,
        }).select('id').single()
      )
      if (error || !data) throw error ?? new UserError('Gagal membuat jadwal.')
      if (entries.length) {
        const { error: ie } = await withTimeout(
          supabase.from('popup_items').insert(entries.map(([product_id, allocated_qty]) => ({ schedule_id: data.id, product_id, allocated_qty })))
        )
        if (ie) {
          const { error: de } = await supabase.from('popup_schedules').delete().eq('id', data.id)
          throw de ? new UserError(`Barang bawaan gagal disimpan (${errMsg(ie)}) dan jadwal gagal dibatalkan otomatis. Hapus jadwal "${name}" secara manual.`) : ie
        }
      }
      setF(empty); setPick({}); setErrs({})
      await run(Promise.resolve({ error: null }), 'Jadwal pop-up dibuat. Stok barang bawaan otomatis dikurangi.')
    } catch (err) {
      setMsg({ t: 'crit', m: errMsg(err, 'Jadwal gagal disimpan.') })
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <>
      <form className="mp-panel od-form" onSubmit={create} noValidate>
        <div className="mp-ph"><h2>Buat Jadwal Pop-Up</h2></div>
        <div className="od-sec">
          <h3><i><CalendarDays aria-hidden="true" /></i> Detail event</h3>
          <div className="g2">
            <label className="f">Nama event{inp('event_name', 'text', 100)}{errs.event_name && <span className="ferr" role="alert">{errs.event_name}</span>}</label>
            <label className="f">Lokasi{inp('location', 'text', 150)}{errs.location && <span className="ferr" role="alert">{errs.location}</span>}</label>
            <label className="f">Link Google Maps (opsional){inp('google_maps_url', 'text', 300, 'https://maps.app.goo.gl/…')}{errs.google_maps_url && <span className="ferr" role="alert">{errs.google_maps_url}</span>}</label>
            <label className="f">Tanggal{inp('event_date', 'date', 10)}{errs.event_date && <span className="ferr" role="alert">{errs.event_date}</span>}</label>
            <label className="f" style={{ gridColumn: '1 / -1' }}>Link galeri Google Drive (opsional){inp('gdrive_gallery_url', 'text', 300)}{errs.gdrive_gallery_url && <span className="ferr" role="alert">{errs.gdrive_gallery_url}</span>}</label>
          </div>
        </div>

        <div className="od-sec s2">
          <h3><i><Package aria-hidden="true" /></i> Barang bawaan{Object.keys(pick).length > 0 && <small className="muted">· {Object.keys(pick).length} dipilih</small>}</h3>
          {avail.length === 0 && <p className="muted">Belum ada produk dengan stok tersedia.</p>}
          <div className="od-picks">
            {avail.map(p => {
              const on = p.id in pick
              return (
                <div className={`od-pick${on ? ' on' : ''}`} key={p.id}>
                  <label>
                    <input type="checkbox" checked={on} onChange={ev => { const n = { ...pick }; if (ev.target.checked) n[p.id] = 1; else delete n[p.id]; setPick(n) }} />
                    <span><b>{p.name}</b><small>stok {p.stock}</small></span>
                  </label>
                  {on && (
                    <input className="in sm" type="number" min="1" max={p.stock} step={1} value={pick[p.id]} aria-label={`Jumlah ${p.name}`}
                      onChange={ev => {
                        const n = Math.floor(Number(ev.target.value)) || 1
                        if (n > p.stock) setMsg({ t: 'crit', m: `Maksimal ${p.stock} untuk "${p.name}" (sesuai stok).` })
                        setPick({ ...pick, [p.id]: Math.max(1, Math.min(p.stock, n)) })
                      }} />
                  )}
                </div>
              )
            })}
          </div>
        </div>

        <div className="od-save">
          <span>Stok barang bawaan otomatis dikurangi saat jadwal dibuat.</span>
          <button className="mp-btn" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan jadwal'}</button>
        </div>
      </form>

      <section className="mp-panel">
        <div className="mp-ph"><h2>Jadwal Tersimpan<small>{schedules.length > 0 ? `${schedules.length} jadwal` : ''}</small></h2></div>
        {schedules.length === 0 && <div className="mp-empty"><div className="em" aria-hidden="true">📅</div><h3>Belum ada jadwal</h3><p>Buat jadwal pop-up pertamamu lewat formulir di atas.</p></div>}
        {schedules.map(s => {
          const d = dateParts(String(s.event_date))
          return (
            <div className="od-sch" key={s.id}>
              <div className="od-date"><b>{d.day}</b><span>{d.mon}</span></div>
              <div className="od-sch-info">
                <div className="t"><b>{s.event_name}</b><Badge tone={s.is_active ? 'g' : 'y'}>{s.is_active ? 'Aktif' : 'Nonaktif'}</Badge></div>
                <span className="muted"><MapPin size={13} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> {s.location}{s.google_maps_url ? ' · Link Maps tersimpan' : ''}</span>
                <span className="muted">Dibawa: {(s.popup_items || []).map(i => `${i.products?.name ?? '(produk dihapus)'} ×${i.allocated_qty}`).join(', ') || '—'}</span>
              </div>
              <div className="od-sch-acts">
                <button className="b o" onClick={() => run(supabase.from('popup_schedules').update({ is_active: !s.is_active }).eq('id', s.id).select('id'))}>{s.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
                <button className="b red" onClick={() => { if (confirm(`Hapus jadwal "${s.event_name}"? Stok barang bawaan akan dikembalikan.`)) run(supabase.from('popup_schedules').delete().eq('id', s.id).select('id'), 'Jadwal dihapus.') }}>Hapus</button>
              </div>
            </div>
          )
        })}
      </section>
    </>
  )
}