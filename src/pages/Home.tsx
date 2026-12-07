import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Images, User } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { CATEGORIES, galleryOf, rupiah, type Product, type Schedule, type StoreSettings } from '../lib/types'
import { CARD_BG, HERO_SVG, productArt } from '../lib/art'
import LoginModal from '../components/LoginModal'
import ProductImage from '../components/ProductImage'
import { LoadError } from '../components/LoadError'
import { useToast } from '../components/Toast'
import { errMsg, isTime, safeUrl, toMinutes, waDigits, withTimeout } from '../lib/errors'
import './home.css'

type StoreWithMaps = StoreSettings & { google_maps_url?: string | null }
type ScheduleWithMaps = Schedule & { google_maps_url?: string | null }

const fmtDate = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

const mapsUrl = (q: string) =>
  'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q)

const witaMinutesNow = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Makassar',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const hh = Number(parts.find(p => p.type === 'hour')?.value ?? '0')
  const mm = Number(parts.find(p => p.type === 'minute')?.value ?? '0')
  return hh * 60 + mm
}

const isStoreOpenNow = (store: StoreWithMaps | null, nowMin: number) => {
  if (!store || !store.is_open_today) return false
  const closeClean = store.close_time.replace(/\s*wita/i, '').trim()
  if (!isTime(closeClean)) return true
  const closeMin = toMinutes(closeClean)
  return nowMin < closeMin
}

const MARQ = [
  'Karya lokal Samarinda',
  'Handmade & original',
  'Keep via WhatsApp',
  'Pop-up booth',
  '#menujudiTuju',
]

const svg = (children: React.ReactNode, fill = false) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    fill={fill ? 'currentColor' : 'none'}
    stroke={fill ? 'none' : 'currentColor'}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
)

const ICONS: Record<string, React.ReactNode> = {
  ig: svg(
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  tt: svg(
    <path d="M16.6 3h-3.1v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .6 0 .8.1V9.7a5.7 5.7 0 1 0 4.9 5.6V9.1c1.1.8 2.4 1.2 3.8 1.2V7.2c-2 0-3.7-1.6-3.8-4.2z" />,
    true
  ),
  th: (
    <span className="soc-at" aria-hidden="true">
      @
    </span>
  ),
  ot: svg(
    <>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </>
  ),
  palette: svg(
    <>
      <path d="M12 3a9 9 0 0 0 0 18h1.5a2.5 2.5 0 0 0 0-5H13a2 2 0 0 1-2-2 2 2 0 0 1 2-2h4a4 4 0 0 0 4-4 6 6 0 0 0-9-5Z" />
      <circle cx="7.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="10.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  msg: svg(<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />),
  pin: svg(
    <>
      <path d="M12 21s7-5.7 7-11.5a7 7 0 1 0-14 0C5 15.3 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  cam: svg(
    <>
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </>
  ),
}

const socialKind = (name: string) => {
  const n = name.toLowerCase()
  return n.includes('instagram')
    ? 'ig'
    : n.includes('tiktok')
      ? 'tt'
      : n.includes('threads')
        ? 'th'
        : 'ot'
}

const socialHandle = (url: string, kind: string) => {
  try {
    const u = new URL(url)
    if (kind !== 'ot') {
      const seg = u.pathname.split('/').filter(Boolean)[0]
      if (seg) return seg.startsWith('@') ? seg : '@' + seg
    }
    return u.hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export default function Home() {
  const { profile } = useAuth()
  const hideJoin = profile?.role === 'mitra' || profile?.role === 'owner'
  const [store, setStore] = useState<StoreWithMaps | null>(null)
  const [loadedStore, setLoadedStore] = useState(false)
  const [nowMin, setNowMin] = useState<number>(() => witaMinutesNow())
  const [schedules, setSchedules] = useState<ScheduleWithMaps[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('Semua')
  const [login, setLogin] = useState(false)
  const [detail, setDetail] = useState<Product | null>(null)
  const [photo, setPhoto] = useState(0)
  const touchX = useRef<number | null>(null)
  useEffect(() => setPhoto(0), [detail?.id])

  useEffect(() => {
    const id = window.setInterval(() => setNowMin(witaMinutesNow()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  const toast = useToast()
  const [ready, setReady] = useState(false)
  const [errs, setErrs] = useState<{ store?: string; schedules?: string; products?: string }>({})
  type K = 'store' | 'schedules' | 'products'
  const fail = (k: K, e: unknown) => setErrs(p => ({ ...p, [k]: errMsg(e) }))
  const ok = (k: K) =>
    setErrs(p => {
      if (!p[k]) return p
      const n = { ...p }
      delete n[k]
      return n
    })

  const loadStore = useCallback(async () => {
    try {
      const { data, error } = await withTimeout(
        supabase.from('store_settings').select('*').limit(1).maybeSingle()
      )
      if (error) throw error
      setStore(data as StoreWithMaps | null)
      setNowMin(witaMinutesNow())
      ok('store')
    } catch (e) {
      fail('store', e)
    } finally {
      setLoadedStore(true)
    }
  }, [])

  const loadSchedules = useCallback(async () => {
    try {
      const { data, error } = await withTimeout(
        supabase
          .from('popup_schedules')
          .select('*, popup_items(allocated_qty, products(name))')
          .order('event_date')
      )
      if (error) throw error
      setSchedules((data as ScheduleWithMaps[]) || [])
      ok('schedules')
    } catch (e) {
      fail('schedules', e)
    }
  }, [])

  const loadProducts = useCallback(async () => {
    try {
      const { data, error } = await withTimeout(
        supabase
          .from('products')
          .select('*, users(brand_name)')
          .eq('curation_status', 'approved')
          .order('id')
      )
      if (error) throw error
      setProducts((data as Product[]) || [])
      ok('products')
    } catch (e) {
      fail('products', e)
    }
  }, [])

  const loadAll = useCallback(() => {
    setReady(false)
    Promise.all([loadStore(), loadSchedules(), loadProducts()]).finally(() => setReady(true))
  }, [loadStore, loadSchedules, loadProducts])

  useEffect(() => {
    loadAll()
    const ch = supabase
      .channel('home-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_settings' }, loadStore)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, loadProducts)
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [loadAll, loadStore, loadProducts])

  useEffect(() => {
    if (!detail) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetail(null)
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const n = galleryOf(detail).length
        if (n > 1) setPhoto(c => (c + (e.key === 'ArrowRight' ? 1 : -1) + n) % n)
      }
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [detail])

  const waNum = waDigits(store?.whatsapp_admin || '')
  const wa = waNum.length >= 10 && waNum.length <= 15 ? waNum : '6285705023552'
  const waUrl = (text: string) =>
    wa ? `https://wa.me/${wa}?text=${encodeURIComponent(text)}` : '#nowa'
  const guardWa = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest?.('a')
    if (a && a.getAttribute('href') === '#nowa') {
      e.preventDefault()
      toast.error('Nomor WhatsApp admin belum diatur. Hubungi lewat media sosial dulu ya.')
    }
  }
  const dash = profile?.role === 'owner' ? '/dashboard/owner' : '/dashboard/mitra'
  const dashLabel = profile?.role === 'owner' ? 'Dashboard Owner' : 'Dashboard Mitra'
  const active = schedules.filter(s => s.is_active)
  const todayStr = new Date().toLocaleDateString('en-CA')
  const nextPopup = active.find(s => s.event_date >= todayStr)
  const gallery = safeUrl('https://drive.google.com/drive/folders/1--ljmCjNsbZ1V3-s3Fo8fHqAo_wed_Xy?usp=sharing')
  const idx = useMemo(() => new Map(products.map((p, i) => [p.id, i])), [products])
  const shown = useMemo(
    () =>
      products.filter(
        p =>
          (cat === 'Semua' || p.category === cat) &&
          `${p.name} ${p.users?.brand_name || ''} ${p.category}`
            .toLowerCase()
            .includes(q.trim().toLowerCase())
      ),
    [products, q, cat]
  )
  const open = isStoreOpenNow(store, nowMin)
  const passedClose = !!store?.is_open_today && !open
  const statusText = !loadedStore
    ? 'Memuat…'
    : errs.store && !store
      ? 'Status tidak tersedia'
      : open
        ? 'Buka Hari Ini'
        : 'Tutup Hari Ini'
  const noteText =
    store?.operational_note || (passedClose ? 'Sudah melewati jam tutup operasional.' : null)
  const hours = store
    ? `${store.open_time.replace(/\s*wita/i, '')} – ${store.close_time.replace(/\s*wita/i, '')} WITA`
    : '—'
  const MAPS_URL = safeUrl(store?.google_maps_url) || 'https://maps.google.com'
  const socials = (
    [
      ['Instagram', store?.instagram_url],
      ['TikTok', store?.tiktok_url],
      ['Threads', store?.threads_url],
      ...(store?.other_links || []).map(l => [l.name, l.url]),
    ] as [string, string | null | undefined][]
  )
    .map(([n, u]) => [n, safeUrl(u)] as [string, string | null])
    .filter(([, u]) => u)

  return (
    <>
      <div className="home" onClick={guardWa}>
        <div className="strip" aria-label="Pengumuman">
          <div className="strip-track">
            {[0, 1].map(k => (
              <span key={k} aria-hidden={k === 1}>
                <span>✦ Selamat datang di ruang kecil penuh karya tangan, cerita lokal, dan kejutan manis.</span>
                <span>✦ Selamat datang di ruang kecil penuh karya tangan, cerita lokal, dan kejutan manis.</span>
              </span>
            ))}
          </div>
        </div>
        <header>
          <div className="wrap">
            <a href="#">
              <img src="/logo.png" alt="Logo diTuju" />
            </a>
            <nav aria-label="Menu utama">
              <a href="#katalog">Katalog</a>
              <a href="#popup">Pop-Up</a>
              <a href="#sosmed">Sosmed</a>
              {!hideJoin && <Link to="/daftar-mitra">Jadi Mitra</Link>}
              {profile ? (
                <Link
                  className="navbtn navbtn-ic"
                  to={dash}
                  aria-label={dashLabel}
                  title={dashLabel}
                >
                  <User size={18} strokeWidth={2.2} aria-hidden="true" />
                </Link>
              ) : (
                <button
                  type="button"
                  className="navbtn navbtn-ic"
                  onClick={() => setLogin(true)}
                  aria-label="Login"
                  title="Login"
                >
                  <User size={18} strokeWidth={2.2} aria-hidden="true" />
                </button>
              )}
            </nav>
          </div>
        </header>

        <div className="hero">
          <div className="wrap">
            <div>
              <h1>Tinkerwork by East Borneo Artist, Crafter, Designer!</h1>
              <p>Arahkan langkahmu #menujudiTuju. Your local gift shop &amp; creative space di Samarinda.</p>
              <a className="btn" href="#katalog">
                Lihat Katalog
              </a>{' '}
              <a className="btn w" href="#popup">
                Jadwal Pop-Up
              </a>
            </div>
            <a className="scene" href="#katalog" aria-label="Lihat katalog">
              <svg viewBox="0 0 400 360" aria-hidden="true" dangerouslySetInnerHTML={{ __html: HERO_SVG }} />
            </a>
          </div>
        </div>

        <div className="band" aria-hidden="true">
          <div className="marq">
            {[0, 1, 2, 3].map(k => (
              <span key={k}>
                {MARQ.map(t => (
                  <b key={t}>✦ {t}</b>
                ))}
              </span>
            ))}
          </div>
        </div>

        <main className="wrap">
          <div className="status" aria-label="Status operasional toko">
            <div className="status-main">
              <span className={`pill${open && store ? '' : ' closed'}`}>
                <span className="dot" />
                <span>{statusText}</span>
              </span>
              <div className="status-copy">
                <strong>{hours}</strong>
                {noteText && <div className="by">{noteText}</div>}
              </div>
            </div>
            <a className="status-map" href={MAPS_URL} target="_blank" rel="noopener noreferrer">
              <span className="ic-inline" aria-hidden="true">
                {ICONS.pin}
              </span>
              Buka di Google Maps
            </a>
          </div>

          <div className="perks">
            <article>
              <i aria-hidden="true">{ICONS.palette}</i>
              <div>
                <b>Karya lokal terkurasi</b>
                <span>Setiap produk dipilih langsung oleh tim diTuju.</span>
              </div>
            </article>
            <article>
              <i aria-hidden="true">{ICONS.msg}</i>
              <div>
                <b>Keep lewat WhatsApp</b>
                <span>Tanya stok atau keep produk favoritmu dengan satu klik.</span>
              </div>
            </article>
            <article>
              <i aria-hidden="true">{ICONS.pin}</i>
              <div>
                <b>Ambil di toko atau booth</b>
                <span>Datang langsung ke toko atau temui kami di pop-up.</span>
              </div>
            </article>
          </div>

          <section id="katalog">
            <div className="title">
              <h2>Katalog Produk diTuju</h2>
            </div>
            <input
              className="search"
              type="search"
              maxLength={80}
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Cari produk, brand, atau kategori…"
              aria-label="Cari produk"
            />
            <div className="chips" role="group" aria-label="Filter kategori">
              {['Semua', ...CATEGORIES].map(c => (
                <button
                  key={c}
                  className="chip"
                  aria-pressed={c === cat}
                  onClick={() => setCat(c)}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="grid">
              {!ready ? (
                Array.from({ length: 8 }).map((_, k) => (
                  <div className="card skel" key={k} aria-hidden="true">
                    <div className="ph" />
                    <div className="info">
                      <i />
                      <i />
                      <i />
                    </div>
                  </div>
                ))
              ) : errs.products && products.length === 0 ? (
                <div style={{ gridColumn: '1/-1' }}>
                  <LoadError message={errs.products} onRetry={loadProducts} />
                </div>
              ) : shown.length === 0 ? (
                <p className="empty">
                  {products.length === 0
                    ? 'Belum ada produk yang tayang.'
                    : q.trim()
                      ? 'Tidak ada produk yang cocok dengan pencarianmu.'
                      : 'Belum ada produk di kategori ini.'}
                </p>
              ) : (
                shown.map(p => {
                  const i = idx.get(p.id) || 0
                  const habis = p.stock <= 0
                  const original = !p.mitra_id
                  const msg = `Halo Admin diTuju, saya mau tanya stok / keep produk ${p.name}.`
                  return (
                    <article
                      className="card"
                      key={p.id}
                      role="button"
                      tabIndex={0}
                      style={{ cursor: 'pointer' }}
                      aria-label={`Lihat detail ${p.name}`}
                      onClick={() => setDetail(p)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setDetail(p)
                        }
                      }}
                    >
                      <div className="ph" style={{ background: CARD_BG[i % 6] }}>
                        <ProductImage src={p.image_url} alt={p.name} fallback={productArt(i)} lazy />
                        {galleryOf(p).length > 1 && (
                          <span className="ph-count" aria-label={`${galleryOf(p).length} foto`}>
                            <Images /> {galleryOf(p).length}
                          </span>
                        )}
                        <div className="tags">
                          {habis ? (
                            <span className="tag h">Habis</span>
                          ) : (
                            <span className="tag r">Ready</span>
                          )}
                          {original && <span className="tag o">Original by diTuju</span>}
                          {(p.badges || []).map(b => (
                            <span className="tag" key={b}>
                              {b}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="info">
                        <h3>{p.name}</h3>
                        <span className="by">
                          {original ? 'diTuju' : 'oleh ' + (p.users?.brand_name || 'mitra')} · {p.category}
                        </span>
                        <span className="price">{rupiah(p.price)}</span>
                        {!habis &&
                          (p.stock <= 5 ? (
                            <span className="low">Sisa {p.stock}, hampir habis</span>
                          ) : (
                            <span className="low ok">Sisa stok: {p.stock}</span>
                          ))}
                        <div className="ask">
                          <a
                            className={habis ? 'off' : ''}
                            onClick={e => {
                              e.stopPropagation()
                              guardWa(e)
                            }}
                            target="_blank"
                            rel="noopener noreferrer"
                            href={waUrl(msg)}
                          >
                            {habis ? 'Stok habis' : 'Tanya Stok / Keep via WA'}
                          </a>
                        </div>
                      </div>
                    </article>
                  )
                })
              )}
            </div>
          </section>

          <section id="popup">
            <div className="title">
              <h2>Jadwal Pop-Up Booth</h2>
            </div>
            <div className="two">
              {active.length === 0 ? (
                errs.schedules ? (
                  <div className="box" style={{ gridColumn: '1/-1' }}>
                    <LoadError message={errs.schedules} onRetry={loadSchedules} />
                  </div>
                ) : (
                  <div className="box" style={{ gridColumn: '1/-1' }}>
                    Saat ini belum ada jadwal pop up
                  </div>
                )
              ) : (
                active.map((s, i) => (
                  <div
                    className="box"
                    key={s.id}
                    style={{ textAlign: 'left', background: i ? '#fff' : '#FFF3D0' }}
                  >
                    <h3>{s.event_name}</h3>
                    <p style={{ margin: 0 }}>
                      {fmtDate(s.event_date)}
                      <br />
                      {s.location}
                    </p>
                    <p className="by" style={{ marginTop: 10, color: 'inherit' }}>
                      Dibawa:{' '}
                      {(s.popup_items || [])
                        .map(it => `${it.products?.name} ×${it.allocated_qty}`)
                        .join(', ') || '—'}
                    </p>
                    <a
                      className="map-link"
                      href={safeUrl(s.google_maps_url) || mapsUrl(s.location)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="ic-inline" aria-hidden="true">
                        {ICONS.pin}
                      </span>
                      Lihat lokasi di Google Maps
                    </a>
                  </div>
                ))
              )}
            </div>
          </section>

          <section id="sosmed">
            <div className="title">
              <h2>Explore &amp; Intip Photobooth diTuju!</h2>
            </div>
            <p className="soc-lead">
              Kenalan lebih dekat sama karya-karya lokal, intip proses kreatif, dan keseruan
              lainnya. Pilih tempat ngobrol favoritmu!
            </p>
            <div className="soc-grid">
              {socials.map(([n, u]) => {
                const k = socialKind(n)
                return (
                  <a
                    key={n}
                    className={`soc ${k}`}
                    href={u!}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span className="soc-ic">{ICONS[k]}</span>
                    <span className="soc-tx">
                      <b>{n}</b>
                      <small>{socialHandle(u!, k)}</small>
                    </span>
                    <span className="soc-go" aria-hidden="true">
                      →
                    </span>
                  </a>
                )
              })}
            </div>
            <div className="gal">
              <div className="gal-tx">
                <h3>Galeri Photobooth</h3>
                <p>Semua foto photobooth sudah masuk Google Drive. Yuk intip dan ambil fotomu!</p>
                {gallery && (
                  <a className="btn" href={gallery} target="_blank" rel="noopener noreferrer">
                    Buka Google Drive
                  </a>
                )}
              </div>
              <div className="gal-strip" aria-hidden="true">
                <i>{ICONS.cam}</i>
                <i>{ICONS.pin}</i>
                <i>{ICONS.palette}</i>
                <i>{ICONS.msg}</i>
              </div>
            </div>
          </section>

          {!hideJoin && (
            <section id="mitra">
              <div className="box" style={{ background: '#FFF3D0' }}>
                <h3>Punya karya handmade?</h3>
                <p>
                  Daftar jadi mitra konsinyasi diTuju. Karyamu dikurasi, dipajang, dan stoknya bisa kamu
                  pantau sendiri.
                </p>
                <Link className="btn w" to="/daftar-mitra">
                  Daftar Mitra
                </Link>
              </div>
            </section>
          )}
        </main>

        <footer>
          <div className="wrap">
            <div className="ft-how">
              <h3>Belanja tanpa ribet, tanpa perlu akun</h3>
              <div className="ft-steps">
                <article>
                  <b>1</b>
                  <div>
                    <strong>Pilih produk</strong>
                    <span>Jelajahi katalog dan klik produk untuk lihat detailnya.</span>
                  </div>
                </article>
                <article>
                  <b>2</b>
                  <div>
                    <strong>Tanya atau keep</strong>
                    <span>Chat admin lewat WhatsApp untuk cek stok dan keep.</span>
                  </div>
                </article>
                <article>
                  <b>3</b>
                  <div>
                    <strong>Ambil langsung</strong>
                    <span>Ambil di toko atau di booth pop-up terdekat.</span>
                  </div>
                </article>
              </div>
            </div>

            <div className="ft-main">
              <div className="ft-brand">
                <img src="/logo.png" alt="" />
                <p>
                  diTuju by diGarasi
                  <br />
                  Local art shop, Samarinda.
                </p>
                {socials.length > 0 && (
                  <div className="ft-soc">
                    {socials.map(([n, u]) => (
                      <a
                        key={n}
                        href={u!}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={n}
                        title={n}
                      >
                        {ICONS[socialKind(n)]}
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h3>Jelajahi</h3>
                <a href="#katalog">Katalog</a>
                <a href="#popup">Pop-Up Booth</a>
                <a href="#sosmed">Sosial Media</a>
                {!hideJoin && <Link to="/daftar-mitra">Open Call Maker</Link>}
              </div>
              <div className="ft-visit">
                <h3>Mampir ke toko</h3>
                <span className={`pill${open && store ? '' : ' closed'}`}>
                  <span className="dot" />
                  <span>{statusText}</span>
                </span>
                {store && <p className="ft-hours">{hours}</p>}
                {nextPopup && (
                  <p className="ft-next">
                    <b>Pop-up berikutnya</b>
                    <br />
                    {nextPopup.event_name} · {fmtDate(nextPopup.event_date)}
                  </p>
                )}
                <div className="ft-actions">
                  <a className="ft-btn" href={MAPS_URL} target="_blank" rel="noopener noreferrer">
                    <span className="ic-inline" aria-hidden="true">
                      {ICONS.pin}
                    </span>
                    Buka Google Maps
                  </a>
                </div>
              </div>
            </div>

            <div className="ft-bottom">
              <span>© {new Date().getFullYear()} diTuju by diGarasi.</span>
              <button
                type="button"
                className="ft-top"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              >
                Kembali ke atas ↑
              </button>
            </div>
          </div>
        </footer>

        {detail && (() => {
          const p = detail
          const i = idx.get(p.id) || 0
          const habis = p.stock <= 0
          const original = !p.mitra_id
          const brandName = original ? 'diTuju' : p.users?.brand_name || 'Mitra'
          const gal = galleryOf(p)
          const cur = Math.min(photo, Math.max(gal.length - 1, 0))
          const go = (d: number) => setPhoto((cur + d + gal.length) % gal.length)
          const similar = products.filter(x => x.id !== p.id && x.category === p.category).slice(0, 4)
          return (
            <div className="pd-back" onClick={() => setDetail(null)}>
              <div
                className="pd-box"
                role="dialog"
                aria-modal="true"
                aria-label={p.name}
                onClick={e => e.stopPropagation()}
              >
                <button className="pd-x" onClick={() => setDetail(null)} aria-label="Tutup">
                  ✕
                </button>
                <div
                  className="pd-img"
                  style={{ background: CARD_BG[i % 6] }}
                  onTouchStart={e => { touchX.current = e.touches[0].clientX }}
                  onTouchEnd={e => {
                    if (touchX.current == null || gal.length < 2) return
                    const dx = e.changedTouches[0].clientX - touchX.current
                    touchX.current = null
                    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
                  }}
                >
                  <ProductImage key={cur} src={gal[cur] ?? null} alt={`${p.name} – foto ${cur + 1}`} fallback={productArt(i)} />
                  {gal.length > 1 && (
                    <>
                      <button className="pd-nav prev" onClick={() => go(-1)} aria-label="Foto sebelumnya"><ChevronLeft /></button>
                      <button className="pd-nav next" onClick={() => go(1)} aria-label="Foto berikutnya"><ChevronRight /></button>
                      <span className="pd-count">{cur + 1}/{gal.length}</span>
                      <div className="pd-thumbs">
                        {gal.map((g, k) => (
                          <button key={k} className={k === cur ? 'on' : ''} onClick={() => setPhoto(k)} aria-label={`Lihat foto ${k + 1}`} aria-current={k === cur}>
                            <ProductImage src={g} alt="" />
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <div className="pd-info">
                  <div className="pd-meta">
                    <span className="pd-cat">{p.category}</span>
                    {habis ? (
                      <span className="pd-badge h">Habis</span>
                    ) : (
                      <span className="pd-badge r">Ready</span>
                    )}
                    {original && <span className="pd-badge o">Original by diTuju</span>}
                    {(p.badges || []).map(b => (
                      <span className="pd-badge" key={b}>
                        {b}
                      </span>
                    ))}
                  </div>
                  <h2>{p.name}</h2>
                  <p className="pd-price">{rupiah(p.price)}</p>
                  <dl className="pd-spec">
                    <dt>Dibuat oleh</dt>
                    <dd>
                      {brandName}
                      {original && ' (produk Original)'}
                    </dd>
                    <dt>Kategori</dt>
                    <dd>{p.category}</dd>
                    <dt>Ketersediaan</dt>
                    <dd className={habis || p.stock <= 5 ? 'low' : ''}>
                      {habis
                        ? 'Stok habis'
                        : p.stock <= 5
                          ? `Sisa ${p.stock}, hampir habis`
                          : `Ready · sisa stok ${p.stock}`}
                    </dd>
                    <dt>Terjual</dt>
                    <dd>{p.sold_count} pcs</dd>
                  </dl>
                  <p className="by">
                    Keep atau tanya stok dulu lewat WhatsApp admin. Kamu bisa ambil langsung di toko atau di
                    booth pop-up.
                  </p>
                  {habis ? (
                    <a
                      className="btn"
                      target="_blank"
                      rel="noopener noreferrer"
                      href={waUrl(`Halo Admin diTuju, produk ${p.name} kapan restock?`)}
                    >
                      Tanya Restock via WA
                    </a>
                  ) : (
                    <a
                      className="btn"
                      target="_blank"
                      rel="noopener noreferrer"
                      href={waUrl(`Halo Admin diTuju, saya mau tanya stok / keep produk ${p.name}.`)}
                    >
                      Tanya Stok / Keep via WA
                    </a>
                  )}
                  {similar.length > 0 && (
                    <div className="pd-sim">
                      <h3>Produk serupa</h3>
                      <div>
                        {similar.map(x => (
                          <button key={x.id} onClick={() => setDetail(x)}>
                            <b>{x.name}</b>
                            <span>{rupiah(x.price)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        })()}
        <a
          className="fab"
          href={waUrl('Halo Admin diTuju, saya mau tanya...')}
          target="_blank"
          rel="noopener noreferrer"
        >
          Chat WhatsApp
        </a>
      </div>
      {login && <LoginModal onClose={() => setLogin(false)} />}
    </>
  )
}