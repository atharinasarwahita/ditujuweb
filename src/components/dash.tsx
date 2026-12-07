import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { CATEGORIES } from '../lib/types'
import { UserError, errMsg, withTimeout } from '../lib/errors'
import { useToast } from './Toast'
import '../pages/dash.css'

export function DashShell({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  const { signOut } = useAuth(); const nav = useNavigate()
  return (<div className="dash">
    <header className="dh"><img src="/logo.png" alt="diTuju" /><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      <nav><Link to="/">← Beranda</Link><button onClick={async () => { await signOut(); nav('/') }}>Keluar</button></nav></header>
    <main>{children}</main></div>)
}
export const Stat = ({ label, value, crit }: { label: string; value: number; crit?: boolean }) =>
  <div className={`stat${crit && value > 0 ? ' crit' : ''}`}><b>{value}</b><span>{label}</span></div>
export const Badge = ({ tone, children }: { tone: 'y' | 'g' | 'r'; children: ReactNode }) => <span className={`bdg ${tone}`}>{children}</span>
export const CURATION = { pending: ['Menunggu', 'y'], approved: ['Disetujui', 'g'], rejected: ['Ditolak', 'r'] } as const

export function Modal({ title, onClose, locked, children }: { title: string; onClose: () => void; locked?: boolean; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !locked) onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [locked, onClose])
  return (<div className="dash"><div className="mb" onClick={() => !locked && onClose()}><div className="md" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
    <header><h2 style={{ fontSize: 22 }}>{title}</h2><button onClick={onClose} disabled={locked} aria-label="Tutup"><X /></button></header>{children}</div></div></div>)
}

const IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_IMG = 5 * 1024 * 1024
const MAX_PHOTOS = 5

/** Modal tambah produk. mitraId=null → produk Original diTuju (langsung approved). */
export function ProductModal({
  mitraId,
  pricePlaceholder,
  onClose,
  onDone,
}: {
  mitraId: string | null
  pricePlaceholder?: string
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const [f, setF] = useState({ name: '', category: CATEGORIES[0] as string, price: '', stock: '' })
  const [files, setFiles] = useState<File[]>([])
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [formErr, setFormErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const previews = useMemo(() => files.map(f => URL.createObjectURL(f)), [files])
  useEffect(() => () => previews.forEach(u => URL.revokeObjectURL(u)), [previews])

  const clear = (k: string) => setErrs(e => { if (!(k in e)) return e; const n = { ...e }; delete n[k]; return n })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setF(p => ({ ...p, [k]: e.target.value })); clear(k) }

  const addFiles = (list: FileList | null) => {
    if (!list) return
    const next = [...files]; let msg = ''
    for (const fl of Array.from(list)) {
      if (next.length >= MAX_PHOTOS) { msg = `Maksimal ${MAX_PHOTOS} foto per produk.`; break }
      if (!IMG_TYPES.includes(fl.type)) { msg = 'Foto harus berformat JPG, PNG, WEBP, atau GIF.'; continue }
      if (fl.size === 0) { msg = `${fl.name}: file foto kosong atau rusak.`; continue }
      if (fl.size > MAX_IMG) { msg = `${fl.name}: ukuran foto maksimal 5 MB.`; continue }
      next.push(fl)
    }
    setFiles(next)
    if (msg) setErrs(e => ({ ...e, file: msg })); else clear('file')
  }
  const removeFile = (i: number) => { setFiles(fs => fs.filter((_, k) => k !== i)); clear('file') }
  const makeCover = (i: number) => setFiles(fs => [fs[i], ...fs.filter((_, k) => k !== i)])

  const validate = () => {
    const er: Record<string, string> = {}
    const name = f.name.replace(/\s+/g, ' ').trim(), price = Number(f.price), stock = Number(f.stock)
    if (name.length < 2) er.name = 'Nama produk minimal 2 karakter.'
    else if (name.length > 100) er.name = 'Nama produk maksimal 100 karakter.'
    if (!(CATEGORIES as readonly string[]).includes(f.category)) er.category = 'Pilih kategori yang tersedia.'
    if (f.price === '' || !Number.isInteger(price)) er.price = 'Harga harus berupa angka bulat.'
    else if (price <= 0) er.price = 'Harga harus lebih dari 0.'
    else if (price > 100_000_000) er.price = 'Harga terlalu besar (maks Rp100.000.000).'
    if (f.stock === '' || !Number.isInteger(stock)) er.stock = 'Stok harus berupa bilangan bulat.'
    else if (stock < 0) er.stock = 'Stok tidak boleh kurang dari 0.'
    else if (stock > 100_000) er.stock = 'Stok terlalu besar (maks 100.000).'
    return { er, name, price, stock }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (lock.current) return
    const { er, name, price, stock } = validate()
    setErrs(prev => ({ file: prev.file, ...er })); setFormErr(null)
    if (Object.keys(er).length) return

    lock.current = true; setBusy(true)
    const paths: string[] = []
    try {
      const { data: { user }, error: uErr } = await withTimeout(supabase.auth.getUser())
      if (uErr || !user) throw new UserError('Sesi login berakhir. Silakan login lagi.')
      const urls: string[] = []
      for (const [i, fl] of files.entries()) {
        const p = `${user.id}/${Date.now()}-${i}-${fl.name.replace(/[^\w.\-]+/g, '_')}`
        const { error } = await withTimeout(supabase.storage.from('product-images').upload(p, fl, { contentType: fl.type }), 60000)
        if (error) throw error
        paths.push(p); urls.push(supabase.storage.from('product-images').getPublicUrl(p).data.publicUrl)
      }
      const { error: insErr } = await withTimeout(supabase.from('products').insert({
        mitra_id: mitraId, name, category: f.category, price, stock, image_url: urls[0] ?? null,
        ...(urls.length > 1 ? { image_urls: urls } : {}), curation_status: mitraId ? 'pending' : 'approved' }))
      if (insErr) throw insErr
      toast.success(mitraId ? 'Produk diajukan. Menunggu kurasi dari owner.' : 'Produk Original ditambahkan.')
      onDone(); onClose()
    } catch (err) {
      if (paths.length) await supabase.storage.from('product-images').remove(paths).catch(() => {}) // batalkan foto yatim
      setFormErr(errMsg(err, 'Produk gagal disimpan. Coba lagi.'))
    } finally { lock.current = false; setBusy(false) }
  }

  return (<Modal title={mitraId ? 'Ajukan Produk Baru' : 'Produk Original diTuju'} onClose={onClose} locked={busy}><form className="dash" onSubmit={submit} noValidate>
    <label className="f">Nama produk<input className={`in${errs.name ? ' bad' : ''}`} maxLength={100} value={f.name} onChange={set('name')} aria-invalid={!!errs.name} />{errs.name && <span className="ferr" role="alert">{errs.name}</span>}</label>
    <label className="f">Kategori<select className="in" value={f.category} onChange={set('category')}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
    <div className="g2">
      <label className="f">Harga (Rp)<input className={`in${errs.price ? ' bad' : ''}`} type="number" inputMode="numeric" min="1" step="1" placeholder={pricePlaceholder ?? '10000'} value={f.price} onChange={set('price')} aria-invalid={!!errs.price} />{errs.price && <span className="ferr" role="alert">{errs.price}</span>}</label>
      <label className="f">Stok awal<input className={`in${errs.stock ? ' bad' : ''}`} type="number" inputMode="numeric" min="0" step="1" value={f.stock} onChange={set('stock')} aria-invalid={!!errs.stock} />{errs.stock && <span className="ferr" role="alert">{errs.stock}</span>}</label>
    </div>
    <div className="f">Foto produk (opsional · maks {MAX_PHOTOS} foto · 5 MB per foto)
      <label className={`photo-add${files.length >= MAX_PHOTOS ? ' off' : ''}`}>
        <input type="file" multiple accept={IMG_TYPES.join(',')} disabled={files.length >= MAX_PHOTOS} onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
        + Tambah foto ({files.length}/{MAX_PHOTOS})</label>
      {errs.file && <span className="ferr" role="alert">{errs.file}</span>}
      {files.length > 0 && <div className="photo-grid">{previews.map((u, i) => (
        <div className="photo-item" key={u}><img src={u} alt={`Pratinjau foto ${i + 1}`} />
          {i === 0 ? <span className="cover">Foto utama</span> : <button type="button" className="mk" onClick={() => makeCover(i)}>Jadikan utama</button>}
          <button type="button" className="rm" onClick={() => removeFile(i)} aria-label={`Hapus foto ${i + 1}`}>×</button></div>))}</div>}
      <small className="muted" style={{ fontWeight: 400 }}>Foto pertama tampil di katalog. Foto lainnya muncul di halaman detail produk.</small>
    </div>
    {formErr && <p className="ferr" role="alert" style={{ fontSize: 14, marginBottom: 10 }}>{formErr}</p>}
    <button className="b red" disabled={busy} style={{ width: '100%', padding: 12 }}>{busy ? 'Menyimpan…' : mitraId ? 'Ajukan untuk kurasi' : 'Tambah produk'}</button>
  </form></Modal>)
}