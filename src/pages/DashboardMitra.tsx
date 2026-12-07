import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, Boxes, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock, Images, MessageCircle,
  Package, Plus, Search, ShoppingBag, Wallet, X, XCircle,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { galleryOf, rupiah, type Product } from '../lib/types'
import { pricingOf, type PricedProduct } from '../lib/pricing'
import { errMsg, isSessionError, waDigits, withTimeout } from '../lib/errors'
import { ProductModal } from '../components/dash'
import ProductImage from '../components/ProductImage'
import { LoadError } from '../components/LoadError'
import { useToast } from '../components/Toast'
import DashNav from '../components/DashNav'
import { CARD_BG, productArt } from '../lib/art'
import './mitra-dashboard.css'
import './pricing.css'

type Filter = 'all' | 'pending' | 'approved' | 'rejected'
type Tone = 'y' | 'g' | 'r'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'pending', label: 'Menunggu' },
  { key: 'approved', label: 'Disetujui' },
  { key: 'rejected', label: 'Ditolak' },
]
const CUR = {
  pending: { label: 'Menunggu', tone: 'y' as Tone, Icon: Clock, title: 'Sedang dikurasi', note: 'Tim diTuju sedang mengecek produkmu dan menentukan harga final di toko. Hasilnya diumumkan lewat WhatsApp atau email.' },
  approved: { label: 'Disetujui', tone: 'g' as Tone, Icon: CheckCircle2, title: 'Sudah tayang', note: 'Produkmu sudah tampil di katalog diTuju dan bisa dilihat pembeli.' },
  rejected: { label: 'Ditolak', tone: 'r' as Tone, Icon: XCircle, title: 'Tidak ditayangkan', note: 'Produk ini belum bisa tayang. Hubungi admin diTuju untuk tahu alasannya.' },
}
const ACCOUNT = {
  pending: { pill: 'Akun menunggu verifikasi', tone: 'y' as Tone, Icon: Clock, lead: 'Akunmu sedang diverifikasi tim diTuju. Kamu bisa mengajukan produk setelah akun disetujui.' },
  approved: { pill: 'Akun aktif', tone: 'g' as Tone, Icon: CheckCircle2, lead: 'Ajukan produk baru kapan saja, lalu pantau status kurasi, stok, dan penjualannya di sini.' },
  rejected: { pill: 'Pendaftaran ditolak', tone: 'r' as Tone, Icon: XCircle, lead: 'Pendaftaran akunmu belum bisa disetujui. Hubungi admin diTuju untuk info lebih lanjut.' },
}
const fmtDate = (v?: string | null) => (v ? new Date(v).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
const createdOf = (p: Product) => (p as Product & { created_at?: string | null }).created_at
/** Harga yang DITERIMA mitra per pcs (cadangan: harga toko untuk data lama tanpa baris harga). */
const mineOf = (p: PricedProduct) => pricingOf(p)?.mitra_price ?? p.price

export default function DashboardMitra() {
  const { profile, signOut } = useAuth()
  const toast = useToast()
  const [items, setItems] = useState<PricedProduct[]>([])
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading')
  const [err, setErr] = useState('')
  const [modal, setModal] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [detail, setDetail] = useState<PricedProduct | null>(null)
  const [adminWa, setAdminWa] = useState('')
  const loaded = useRef(false)

  const load = useCallback(async () => {
    if (!profile) return
    try {
      const { data, error } = await withTimeout(
        supabase.from('products').select('*, product_pricing(mitra_price)').eq('mitra_id', profile.id).order('created_at', { ascending: false })
      )
      if (error) throw error
      setItems((data as PricedProduct[]) || []); setState('ok'); loaded.current = true
    } catch (e) {
      if (isSessionError(e)) { toast.error(errMsg(e)); signOut(); return }
      if (loaded.current) toast.error(errMsg(e)) // data lama tetap tampil
      else { setErr(errMsg(e)); setState('error') }
    }
  }, [profile, toast, signOut])
  useEffect(() => { load() }, [load])

  // nomor WhatsApp admin (opsional) untuk tombol "kabari admin"
  useEffect(() => {
    ;(async () => {
      try {
        const { data } = await withTimeout(supabase.from('store_settings').select('whatsapp_admin').limit(1).maybeSingle())
        const d = waDigits(String((data as { whatsapp_admin?: string } | null)?.whatsapp_admin || ''))
        if (d.length >= 10 && d.length <= 15) setAdminWa(d)
      } catch { /* tombol WA disembunyikan saja */ }
    })()
  }, [])

  const counts = useMemo(() => ({
    all: items.length,
    pending: items.filter(p => p.curation_status === 'pending').length,
    approved: items.filter(p => p.curation_status === 'approved').length,
    rejected: items.filter(p => p.curation_status === 'rejected').length,
  }), [items])
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return items.filter(p => (filter === 'all' || p.curation_status === filter) && (!s || `${p.name} ${p.category}`.toLowerCase().includes(s)))
  }, [items, filter, q])

  if (!profile) return null
  const st = profile.verification_status
  const acc = ACCOUNT[st]
  const name = profile.brand_name || profile.full_name
  const live = items.filter(p => p.curation_status === 'approved')
  const critical = live.filter(p => p.stock <= 3)
  const stock = live.reduce((a, p) => a + p.stock, 0)
  const sold = items.reduce((a, p) => a + p.sold_count, 0)
  const earned = items.reduce((a, p) => a + p.sold_count * mineOf(p), 0) // pendapatan MITRA (bukan harga toko)
  const waLink = (text: string) => (adminWa ? `https://wa.me/${adminWa}?text=${encodeURIComponent(text)}` : null)
  const restockLink = waLink(`Halo Admin diTuju, saya ${name}. Stok produk saya hampir habis: ${critical.map(p => `${p.name} (sisa ${p.stock})`).join(', ')}. Mohon info untuk restock.`)

  return (
    <div className="dash">
      <header className="mp-head">
        <Link to="/" className="mp-brand" aria-label="diTuju, ke beranda">
          <img src="/logo.png" alt="" />
          <span><b>Dashboard Mitra</b><small>{name}</small></span>
        </Link>
        <DashNav />
      </header>

      <main className="mp-main">
        <section className="mp-hero">
          <div>
            <span className="mp-eyebrow">Selamat datang kembali</span>
            <h1>Halo, {name} 👋</h1>
            <p>{acc.lead}</p>
            <span className={`mp-pill ${acc.tone}`}><acc.Icon aria-hidden="true" /> {acc.pill}</span>
          </div>
          <button className="mp-cta" disabled={st !== 'approved'} title={st !== 'approved' ? 'Tersedia setelah akunmu disetujui' : undefined} onClick={() => setModal(true)}>
            <Plus size={20} strokeWidth={2.8} aria-hidden="true" /> Ajukan Produk Baru
          </button>
        </section>

        {st === 'approved' && (
          <div className="mp-note info" role="note">
            <Wallet aria-hidden="true" />
            <div>
              <b>Cara kerja harga konsinyasi</b>
              <p>Isi kolom <b>Harga</b> dengan harga yang ingin kamu <b>terima per pcs</b> (contoh: 10000 atau 50000, tanpa titik). Saat kurasi, tim diTuju menambahkan margin toko sehingga harga di katalog sedikit lebih tinggi. Kamu bisa melihat keduanya di setiap produk, dan pendapatanmu dihitung dari harga yang kamu terima.</p>
            </div>
          </div>
        )}

        {st === 'pending' && (
          <div className="mp-note" role="status">
            <Clock aria-hidden="true" />
            <div>
              <b>Akunmu sedang diverifikasi</b>
              <p>Biasanya tim diTuju mengabari lewat WhatsApp atau email. Sambil menunggu, siapkan foto dan data produkmu.</p>
              <ol className="mp-steps" aria-label="Tahapan">
                <li className="done"><b><Check size={14} strokeWidth={3} /></b>Mendaftar</li>
                <li className="now"><b>2</b>Verifikasi akun</li>
                <li><b>3</b>Ajukan produk</li>
              </ol>
            </div>
          </div>
        )}
        {st === 'rejected' && (
          <div className="mp-note crit" role="alert">
            <XCircle aria-hidden="true" />
            <div><b>Pendaftaran akunmu ditolak</b><p>Kamu belum bisa mengajukan produk. Hubungi admin diTuju untuk tahu alasannya atau mendaftar ulang.</p></div>
          </div>
        )}

        <div className="mp-stats">
          <div className="mp-stat"><i><Package /></i><div><b>{items.length}</b><span>Produk diajukan</span></div></div>
          <div className="mp-stat"><i><Boxes /></i><div><b>{stock}</b><span>Stok aktif di toko/booth</span></div></div>
          <div className="mp-stat"><i><ShoppingBag /></i><div><b>{sold}</b><span>Total terjual</span>{sold > 0 && <small>pendapatanmu ≈ {rupiah(earned)}</small>}</div></div>
          <div className={`mp-stat${critical.length ? ' crit' : ''}`}><i><AlertTriangle /></i><div><b>{critical.length}</b><span>Stok kritis (≤ 3)</span></div></div>
        </div>

        {critical.length > 0 && (
          <div className="mp-note crit" role="alert">
            <AlertTriangle aria-hidden="true" />
            <div style={{ flex: 1 }}>
              <b>Stok Kritis – Segera Restock</b>
              <p>{critical.map(p => `${p.name} (sisa ${p.stock})`).join(', ')}</p>
              {restockLink && <a className="mp-btn wa" style={{ marginTop: 12 }} href={restockLink} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" /> Kabari admin via WhatsApp</a>}
            </div>
          </div>
        )}

        <section className="mp-panel" aria-labelledby="mp-prod">
          <div className="mp-ph">
            <h2 id="mp-prod">Produk saya<small>{items.length > 0 ? `${items.length} produk` : ''}</small></h2>
          </div>

          {state === 'ok' && items.length > 0 && (
            <div className="mp-bar">
              <div className="mp-chips" role="group" aria-label="Filter status kurasi">
                {FILTERS.map(f => (
                  <button key={f.key} className="mp-chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}<span>{counts[f.key]}</span></button>
                ))}
              </div>
              <label className="mp-search"><Search aria-hidden="true" /><input type="search" maxLength={80} placeholder="Cari produkmu…" value={q} onChange={e => setQ(e.target.value)} aria-label="Cari produk" /></label>
            </div>
          )}

          {state === 'error' && <LoadError message={err} onRetry={() => { setState('loading'); load() }} />}
          <div className="mp-grid">
            {state === 'loading' && Array.from({ length: 4 }).map((_, k) => (
              <div className="mp-card mp-skel" key={k} aria-hidden="true"><div className="mp-ph-img" /><div className="mp-body"><i /><i /><i /></div></div>
            ))}
            {state === 'ok' && items.length === 0 && (
              <div className="mp-empty">
                <div className="em" aria-hidden="true">🎨</div>
                <h3>Belum ada produk</h3>
                <p>{st === 'approved' ? 'Ajukan produk pertamamu. Tim diTuju akan mengurasinya sebelum tayang di katalog.' : 'Setelah akunmu disetujui, kamu bisa mengajukan produk di sini.'}</p>
                <button className="mp-btn" disabled={st !== 'approved'} onClick={() => setModal(true)}><Plus aria-hidden="true" /> Ajukan Produk Baru</button>
              </div>
            )}
            {state === 'ok' && items.length > 0 && shown.length === 0 && (
              <div className="mp-empty"><div className="em" aria-hidden="true">🔎</div><h3>Tidak ada yang cocok</h3><p>Coba ganti filter atau kata kunci pencarianmu.</p>
                <button className="mp-btn soft" onClick={() => { setFilter('all'); setQ('') }}>Reset filter</button></div>
            )}
            {state === 'ok' && shown.map(p => {
              const i = items.indexOf(p), c = CUR[p.curation_status], low = p.curation_status === 'approved' && p.stock <= 3
              const n = galleryOf(p).length
              return (
                <button className="mp-card" key={p.id} onClick={() => setDetail(p)} aria-label={`Lihat detail ${p.name}`}>
                  <div className="mp-ph-img" style={{ background: CARD_BG[i % 6] }}>
                    <ProductImage src={p.image_url} alt="" fallback={productArt(i)} lazy />
                    <span className={`mp-tag ${c.tone}`}><c.Icon aria-hidden="true" /> {c.label}</span>
                    {n > 1 && <span className="mp-count"><Images aria-hidden="true" /> {n}</span>}
                  </div>
                  <div className="mp-body">
                    <h3>{p.name}</h3>
                    <span className="cat">{p.category}</span>
                    <span className="price">{rupiah(mineOf(p))}<small className="pr-tag">harga kamu</small></span>
                    <span className="pr-sub">Harga di toko {p.curation_status === 'pending' ? '≈ ' : ''}{rupiah(p.price)}</span>
                    <div className="mp-meta"><span className={low ? 'low' : ''}>Stok {p.stock}{low ? ' ⚠' : ''}</span><span>Terjual {p.sold_count}</span></div>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      </main>

      {modal && <ProductModal mitraId={profile.id} pricePlaceholder="contoh: 20000" onClose={() => setModal(false)} onDone={load} />}
      {detail && <ProductDetail p={detail} index={items.indexOf(detail)} brand={name} onClose={() => setDetail(null)} waLink={waLink} />}
    </div>
  )
}

function ProductDetail({ p, index, brand, onClose, waLink }: { p: PricedProduct; index: number; brand: string; onClose: () => void; waLink: (t: string) => string | null }) {
  const gal = galleryOf(p)
  const [cur, setCur] = useState(0)
  const closeRef = useRef<HTMLButtonElement>(null)
  const touchX = useRef<number | null>(null)
  const c = CUR[p.curation_status]
  const low = p.curation_status === 'approved' && p.stock <= 3
  const mine = mineOf(p)
  const go = useCallback((d: number) => { if (gal.length > 1) setCur(x => (x + d + gal.length) % gal.length) }, [gal.length])

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose, go])

  const created = fmtDate(createdOf(p))
  const wa = low
    ? waLink(`Halo Admin diTuju, saya ${brand}. Stok "${p.name}" tinggal ${p.stock}. Mohon info untuk restock.`)
    : p.curation_status === 'rejected'
      ? waLink(`Halo Admin diTuju, saya ${brand}. Boleh tahu alasan produk "${p.name}" belum bisa tayang?`)
      : null

  return (
    <div className="mp-back" onClick={onClose}>
      <div className="mp-dlg" role="dialog" aria-modal="true" aria-label={p.name} onClick={e => e.stopPropagation()}>
        <button ref={closeRef} className="mp-x" onClick={onClose} aria-label="Tutup"><X /></button>

        <div className="mp-gal" style={{ background: CARD_BG[Math.max(index, 0) % 6] }}
          onTouchStart={e => { touchX.current = e.touches[0].clientX }}
          onTouchEnd={e => { if (touchX.current == null) return; const dx = e.changedTouches[0].clientX - touchX.current; touchX.current = null; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1) }}>
          <ProductImage key={cur} src={gal[cur] ?? null} alt={`${p.name} – foto ${cur + 1}`} fallback={productArt(Math.max(index, 0))} />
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

        <div className="mp-info">
          <h2>{p.name}</h2>
          <p className="price">{rupiah(mine)}<small className="pr-tag">harga kamu per pcs</small></p>
          <div className={`mp-state ${c.tone}`}><c.Icon aria-hidden="true" /><div><b>{c.title}</b>{c.note}</div></div>
          <dl className="mp-spec">
            <dt>Kamu terima</dt><dd>{rupiah(mine)} / pcs</dd>
            <dt>Harga di toko</dt><dd>{rupiah(p.price)}{p.curation_status === 'pending' ? ' (final saat kurasi)' : ''}</dd>
            <dt>Kategori</dt><dd>{p.category}</dd>
            <dt>Stok</dt><dd className={low || (p.curation_status === 'approved' && p.stock <= 0) ? 'low' : ''}>{p.stock <= 0 ? 'Habis' : low ? `${p.stock} (hampir habis)` : `${p.stock} pcs`}</dd>
            <dt>Terjual</dt><dd>{p.sold_count} pcs</dd>
            <dt>Pendapatanmu</dt><dd>{p.sold_count > 0 ? `≈ ${rupiah(p.sold_count * mine)}` : '—'}</dd>
            {(p.badges || []).length > 0 && (<><dt>Label</dt><dd>{(p.badges || []).join(', ')}</dd></>)}
            {created && (<><dt>Diajukan</dt><dd>{created}</dd></>)}
          </dl>
          <div className="mp-acts">
            {wa && <a className="mp-btn wa" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" /> {low ? 'Minta restock via WA' : 'Tanya admin via WA'}</a>}
            {p.curation_status === 'approved' && <a className="mp-btn soft" href="/#katalog">Lihat di toko</a>}
            <button className="mp-btn soft" onClick={onClose}>Tutup</button>
          </div>
        </div>
      </div>
    </div>
  )
}