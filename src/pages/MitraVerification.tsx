import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Badge } from '../components/dash'
import { safeUrl, waDigits } from '../lib/errors'

export interface Mitra {
  id: string
  full_name: string
  brand_name: string | null
  email: string
  whatsapp: string
  domicile: string | null
  social_media: string | null
  product_categories: string[]
  price_range: string | null
  concept_description: string | null
  portfolio_urls: string[]
  verification_status: 'pending' | 'approved' | 'rejected'
}

type Res = { error: { message: string } | null }
type Run = (q: PromiseLike<Res>, ok?: string) => Promise<boolean>
type Status = Mitra['verification_status']
type Confirm = { mitra: Mitra; kind: 'reject' | 'revoke' }

const VERIF = { pending: ['Menunggu', 'y'], approved: ['Disetujui', 'g'], rejected: ['Ditolak', 'r'] } as const
const FILTERS: { key: 'all' | Status; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'pending', label: 'Menunggu' },
  { key: 'approved', label: 'Disetujui' },
  { key: 'rejected', label: 'Ditolak' },
]
const ORDER: Record<Status, number> = { pending: 0, approved: 1, rejected: 2 }
const isImg = (u: string) => /\.(png|jpe?g|webp|gif)(\?|$)/i.test(u)

export default function MitraVerification({ mitras, run }: { mitras: Mitra[]; run: Run }) {
  const [filter, setFilter] = useState<'all' | Status>('all')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [busy, setBusy] = useState(false)

  const counts = useMemo(
    () => ({
      all: mitras.length,
      pending: mitras.filter(m => m.verification_status === 'pending').length,
      approved: mitras.filter(m => m.verification_status === 'approved').length,
      rejected: mitras.filter(m => m.verification_status === 'rejected').length,
    }),
    [mitras]
  )

  const list = useMemo(() => {
    const q = search.trim().toLowerCase()
    return mitras
      .filter(m => filter === 'all' || m.verification_status === filter)
      .filter(
        m =>
          !q ||
          (m.brand_name || '').toLowerCase().includes(q) ||
          m.full_name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q)
      )
      .sort((a, b) => ORDER[a.verification_status] - ORDER[b.verification_status])
  }, [mitras, filter, search])

  const setStatus = (m: Mitra, status: Status, ok: string) =>
    run(supabase.from('users').update({ verification_status: status }).eq('id', m.id).select('id'), ok)

  const doConfirm = async () => {
    if (!confirm) return
    setBusy(true)
    await setStatus(
      confirm.mitra,
      'rejected',
      confirm.kind === 'revoke' ? 'Akses mitra dicabut.' : 'Mitra ditolak.'
    )
    setBusy(false)
    setConfirm(null)
  }

  return (
    <section className="card mv">
      <style>{CSS}</style>

      <div className="mv-head">
        <h2>Verifikasi Mitra</h2>
        {counts.pending > 0 && <span className="mv-todo">{counts.pending} menunggu keputusan</span>}
      </div>

      <div className="mv-bar">
        <div className="mv-chips" role="tablist" aria-label="Filter status">
          {FILTERS.map(f => (
            <button
              key={f.key}
              role="tab"
              aria-selected={filter === f.key}
              className="mv-chip"
              onClick={() => setFilter(f.key)}
            >
              {f.label} <span>{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <input
          className="in mv-search"
          placeholder="Cari nama brand atau email…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          aria-label="Cari mitra"
        />
      </div>

      {mitras.length === 0 && <p className="muted">Belum ada mitra yang mendaftar.</p>}
      {mitras.length > 0 && list.length === 0 && <p className="muted">Tidak ada mitra yang cocok.</p>}

      <div className="mv-list">
        {list.map(m => {
          const name = m.brand_name || m.full_name
          const open = openId === m.id
          const st = m.verification_status
          const wa = waDigits(m.whatsapp || '')
          const urls = (m.portfolio_urls || []).filter(u => safeUrl(u))
          const imgs = urls.filter(isImg)
          const files = urls.filter(u => !isImg(u))

          return (
            <article key={m.id} className={`mv-item ${st}`}>
              <div className="mv-main">
                <div className="mv-avatar" aria-hidden>
                  {name.charAt(0).toUpperCase()}
                </div>

                <div className="mv-info">
                  <div className="mv-title">
                    <b>{name}</b>
                    <Badge tone={VERIF[st][1]}>{VERIF[st][0]}</Badge>
                  </div>
                  <div className="mv-sub">
                    {m.domicile || 'Domisili belum diisi'}
                    {m.price_range ? ` • ${m.price_range}` : ''}
                  </div>
                  <div className="mv-tags">
                    {m.product_categories.length === 0 && <span className="mv-tag">Tanpa kategori</span>}
                    {m.product_categories.map(c => (
                      <span className="mv-tag" key={c}>
                        {c}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mv-actions">
                  {st === 'pending' && (
                    <>
                      <button className="b ok" onClick={() => setStatus(m, 'approved', 'Mitra disetujui.')}>
                        Setujui
                      </button>
                      <button className="b red" onClick={() => setConfirm({ mitra: m, kind: 'reject' })}>
                        Tolak
                      </button>
                    </>
                  )}
                  {st === 'approved' && (
                    <button className="b o" onClick={() => setConfirm({ mitra: m, kind: 'revoke' })}>
                      Cabut akses
                    </button>
                  )}
                  {st === 'rejected' && (
                    <button className="b ok" onClick={() => setStatus(m, 'approved', 'Mitra disetujui.')}>
                      Setujui ulang
                    </button>
                  )}
                </div>
              </div>

              <button className="mv-toggle" aria-expanded={open} onClick={() => setOpenId(open ? null : m.id)}>
                {open ? 'Sembunyikan detail' : 'Lihat detail'}
                <i aria-hidden>{open ? '▴' : '▾'}</i>
              </button>

              {open && (
                <div className="mv-detail">
                  <dl className="mv-grid">
                    <div>
                      <dt>Nama lengkap</dt>
                      <dd>{m.full_name}</dd>
                    </div>
                    <div>
                      <dt>Email</dt>
                      <dd>
                        <a href={`mailto:${m.email}`}>{m.email}</a>
                      </dd>
                    </div>
                    <div>
                      <dt>WhatsApp</dt>
                      <dd>
                        <a href={wa.length >= 9 ? `https://wa.me/${wa}` : undefined} target="_blank" rel="noreferrer">
                          {m.whatsapp}
                        </a>
                      </dd>
                    </div>
                    <div>
                      <dt>Sosial media</dt>
                      <dd>{m.social_media || '-'}</dd>
                    </div>
                  </dl>

                  <div className="mv-block">
                    <h4>Konsep brand</h4>
                    <p>{m.concept_description || 'Belum ada deskripsi.'}</p>
                  </div>

                  <div className="mv-block">
                    <h4>Portofolio</h4>
                    {urls.length === 0 && <p className="muted">Tidak ada berkas yang valid.</p>}
                    {imgs.length > 0 && (
                      <div className="mv-gallery">
                        {imgs.map(u => (
                          <a key={u} href={u} target="_blank" rel="noreferrer">
                            <img src={u} alt={`Portofolio ${name}`} loading="lazy" />
                          </a>
                        ))}
                      </div>
                    )}
                    {files.length > 0 && (
                      <div className="mv-files">
                        {files.map((u, i) => (
                          <a key={u} href={u} target="_blank" rel="noreferrer">
                            Berkas {i + 1}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </div>

      {confirm && <ConfirmDialog data={confirm} busy={busy} onCancel={() => !busy && setConfirm(null)} onOk={doConfirm} />}
    </section>
  )
}

function ConfirmDialog({
  data,
  busy,
  onCancel,
  onOk,
}: {
  data: Confirm
  busy: boolean
  onCancel: () => void
  onOk: () => void
}) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const name = data.mitra.brand_name || data.mitra.full_name
  const revoke = data.kind === 'revoke'

  useEffect(() => {
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div className="mv-overlay" onMouseDown={e => e.target === e.currentTarget && onCancel()}>
      <div className="mv-dialog" role="dialog" aria-modal="true" aria-labelledby="mv-dlg-title">
        <div className="mv-dlg-icon" aria-hidden>
          !
        </div>
        <h3 id="mv-dlg-title">{revoke ? `Cabut akses ${name}?` : `Tolak ${name}?`}</h3>
        <p>
          Status mitra akan berubah menjadi <b>Ditolak</b>. Kamu bisa menyetujuinya lagi kapan saja lewat tombol
          “Setujui ulang”.
        </p>
        <div className="mv-dlg-actions">
          <button ref={cancelRef} className="b o" onClick={onCancel} disabled={busy}>
            Batal
          </button>
          <button className="b red" onClick={onOk} disabled={busy}>
            {busy ? 'Memproses…' : revoke ? 'Ya, cabut akses' : 'Ya, tolak'}
          </button>
        </div>
      </div>
    </div>
  )
}

const CSS = `
.mv-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px}
.mv-head h2{margin:0}
.mv-todo{font-size:12.5px;font-weight:700;background:var(--butter);color:#5A4A12;padding:6px 13px;border-radius:99px;transform:rotate(-1.5deg);box-shadow:0 2px 6px rgba(60,30,50,.12)}
.mv-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:18px}
.mv-chips{display:flex;gap:8px;flex-wrap:wrap;flex:1 1 280px}
.mv-chip{font:inherit;font-size:13px;font-weight:600;border:0;background:#fff;color:var(--ink);padding:9px 16px;border-radius:99px;cursor:pointer;box-shadow:0 2px 8px rgba(120,70,90,.1);transition:transform .22s var(--bounce),background-color .16s ease,color .16s ease}
.mv-chip:nth-child(odd){transform:rotate(-.8deg)}.mv-chip:nth-child(even){transform:rotate(.8deg)}
.mv-chip:hover{transform:rotate(0) translateY(-2px);background:var(--butter)}
.mv-chip span{margin-left:4px;opacity:.6;font-weight:700}
.mv-chip[aria-selected="true"],.mv-chip[aria-selected="true"]:hover{background:var(--red);color:#fff;box-shadow:0 4px 12px rgba(197,25,44,.26);transform:rotate(0)}
.mv-chip[aria-selected="true"] span{opacity:.85}
.mv-chip:focus-visible,.mv-toggle:focus-visible{outline:3px solid rgba(142,108,240,.5);outline-offset:3px}
.mv-search{flex:1 1 200px;min-width:160px;max-width:280px;border-radius:99px!important;padding:10px 18px!important}
.mv-list{display:flex;flex-direction:column;gap:14px}
.mv-item{border-radius:28px 22px 30px 24px;background:#fff;padding:16px 18px;box-shadow:0 4px 14px rgba(120,70,90,.09);border-left:6px solid var(--lav);transition:transform .25s var(--bounce),box-shadow .2s ease}
.mv-item:hover{transform:translateY(-3px);box-shadow:var(--shadow-lg)}
.mv-item.pending{border-left-color:var(--butter);background:linear-gradient(135deg,#fff,#FFF6D6)}
.mv-item.approved{border-left-color:var(--ok);background:linear-gradient(135deg,#fff,#E6F8EE)}
.mv-item.rejected{border-left-color:var(--red);background:linear-gradient(135deg,#fff,#FFE9EC)}
.mv-main{display:flex;gap:14px;align-items:flex-start}
.mv-avatar{flex:none;width:48px;height:48px;border-radius:18px;background:var(--lav);color:var(--ink);font:700 19px 'Space Grotesk','Plus Jakarta Sans',sans-serif;display:grid;place-items:center;box-shadow:0 3px 8px rgba(120,70,90,.12)}
.mv-item.pending .mv-avatar{background:var(--butter)}.mv-item.approved .mv-avatar{background:var(--mint)}.mv-item.rejected .mv-avatar{background:var(--pink)}
.mv-info{flex:1;min-width:0}
.mv-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mv-title b{font:700 16.5px 'Space Grotesk','Plus Jakarta Sans',sans-serif;letter-spacing:-.01em}
.mv-sub{font-size:13px;color:var(--muted);margin-top:2px}
.mv-tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.mv-tag{font-size:12px;font-weight:600;background:#fff;color:var(--ink);padding:3px 11px;border-radius:99px;box-shadow:inset 0 0 0 1.5px #EFE3F3}
.mv-actions{display:flex;gap:8px;flex:none}
.mv-toggle{font:inherit;font-size:13px;font-weight:700;color:var(--red);background:none;border:0;padding:10px 0 0 62px;cursor:pointer;display:inline-flex;gap:6px;align-items:center}
.mv-toggle:hover{text-decoration:underline;text-underline-offset:3px}
.mv-detail{margin-top:12px;padding-top:14px;border-top:1.5px dashed #E4DAEF;display:flex;flex-direction:column;gap:16px}
.mv-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px 20px;margin:0}
.mv-grid dt{font-size:12px;color:var(--muted);margin-bottom:2px}
.mv-grid dd{margin:0;font-size:14px;font-weight:600;word-break:break-word}
.mv-grid a,.mv-block a{color:var(--red)}
.mv-block h4{margin:0 0 6px;font:700 14px 'Space Grotesk','Plus Jakarta Sans',sans-serif}
.mv-block p{margin:0;font-size:14px;line-height:1.6;max-width:70ch}
.mv-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px;margin-top:4px}
.mv-gallery img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:22px;box-shadow:0 3px 10px rgba(120,70,90,.12);display:block;transition:transform .25s var(--bounce)}
.mv-gallery a:hover img{transform:translateY(-3px) rotate(-1deg)}
.mv-files{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.mv-files a{font-size:13px;font-weight:700;background:#EAF4FF;padding:6px 14px;border-radius:99px;color:var(--red);text-decoration:none;transition:background-color .16s ease}
.mv-files a:hover{background:var(--butter)}

.mv-overlay{position:fixed;inset:0;z-index:1000;background:rgba(70,40,80,.38);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);display:grid;place-items:center;padding:20px;animation:mv-fade .15s ease-out}
.mv-dialog{width:100%;max-width:410px;background:#FFFCF6;border-radius:36px 28px 38px 26px;padding:28px 26px 22px;box-shadow:0 22px 56px rgba(70,40,80,.32);text-align:center;animation:mv-pop .2s var(--bounce)}
.mv-dlg-icon{width:50px;height:50px;margin:0 auto 12px;border-radius:50%;background:var(--pink);color:var(--red);font:700 24px 'Space Grotesk',sans-serif;display:grid;place-items:center}
.mv-dialog h3{margin:0 0 8px;font-size:20px}
.mv-dialog p{margin:0 0 20px;font-size:14px;line-height:1.55;color:var(--muted)}
.mv-dlg-actions{display:flex;gap:10px}
.mv-dlg-actions .b{flex:1;padding:12px 14px}
@keyframes mv-fade{from{opacity:0}to{opacity:1}}
@keyframes mv-pop{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.mv-overlay,.mv-dialog{animation:none}.mv-item,.mv-chip{transition:none}}

@media (max-width:640px){
  .mv-main{flex-wrap:wrap}
  .mv-actions{width:100%;padding-left:62px}
  .mv-toggle{padding-left:0}
  .mv-search{max-width:none}
}
`
