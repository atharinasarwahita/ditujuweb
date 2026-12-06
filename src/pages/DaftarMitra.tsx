import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { UserError, errMsg, isEmail, isPhone, withTimeout } from '../lib/errors'
import { shape } from '../lib/art'
import './daftar-mitra.css'

const TL = [
  ['1. Sistem konsinyasi','Kerja sama dilakukan dengan sistem titip jual','#F3D250'],
  ['2. Bagi hasil berdasarkan kategori','Pada garasi kami menetapkan sistem bagi hasil pada setiap produk yang ada, dan tentunya hal ini atas persetujuan Artist terlebih dahulu. (Fee disesuaikan dengan jenis/kategori produk)','#A4C5F7'],
  ['3. Domisili','Saat ini Garasi memprioritaskan produk dari teman-teman yang berdomisili di Samarinda dan sekitarnya. Namun tidak menutup kemungkinan untuk Garasi juga menerima barang dari teman-teman di Luar daerah 🥰✨','#E9D5FF'],
  ['4. Proses kurasi','Tim kami akan mengurasi produk berdasarkan kesesuaian konsep toko. Hasil kurasi nantinya akan diumumkan melalui WhatsApp atau Email','#F1EAD2'],
]
const CATS: [string,string,number,string,string][] = [
  ['Stationery','Sticker, Postcard, Art Print',0,'#F3D250','#C41A2F'],
  ['Accessories','Keychain, Pin, Beads',2,'#A4C5F7','#FFFDF0'],
  ['Handmade Craft','Macrame, Embroidery, Ceramics',3,'#E9D5FF','#F3D250'],
  ['Fashion & Lifestyle','Tote bag, Apparel',1,'#F1EAD2','#A4C5F7'],
]
const STEPS = ['Kenalan','Brand','Karya','Akun']
const fresh = () => ({ full:'', brand:'', wa:'', email:'', dom:'', ig:'', other:'', pmin:'', pmax:'', story:'', pw:'', pw2:'' })
type Form = ReturnType<typeof fresh>
type Errs = Record<string,string>
const rpx = (n:string|number) => 'Rp'+Number(n).toLocaleString('id-ID')

const Svg = ({t,f}:{t:number;f:string}) => <svg viewBox="0 0 100 100" aria-hidden="true" dangerouslySetInnerHTML={{__html:shape(t,f)}}/>
const HERO_ART = `<g transform="translate(0 8) scale(.8)">${shape(0,'#F3D250')}</g><g transform="translate(80 0) scale(.9)">${shape(2,'#A4C5F7')}</g><g transform="translate(165 8) scale(.8)">${shape(1,'#E9D5FF')}</g>`

function Field({ k, label, value, onChange, error, type='text', ph='', hint, full, max=120 }:{k:string;label:string;value:string;onChange:(v:string)=>void;error?:string;type?:string;ph?:string;hint?:string;full?:boolean;max?:number}) {
  return (<div className={`fd${full?' full':''}${error?' bad':''}`} data-w={k}>
    <label htmlFor={`r_${k}`}>{label} <i>*</i></label>{hint && <p className="hint">{hint}</p>}
    <input id={`r_${k}`} type={type} placeholder={ph} value={value} maxLength={max} aria-invalid={!!error} autoComplete="off" onChange={e=>onChange(e.target.value)}/>
    <div className="err">{error}</div></div>)
}
function PwField({ k, label, ph, value, onChange, error, autoFocus }:{k:string;label:string;ph:string;value:string;onChange:(v:string)=>void;error?:string;autoFocus?:boolean}) {
  const [show,setShow]=useState(false)
  return (<div className={`fd${error?' bad':''}`} data-w={k}>
    <label htmlFor={`r_${k}`}>{label} <i>*</i></label>
    <div className="pwrow"><input id={`r_${k}`} type={show?'text':'password'} placeholder={ph} value={value} autoComplete="new-password" maxLength={72} aria-invalid={!!error} autoFocus={autoFocus} onChange={e=>onChange(e.target.value)}/>
      <button type="button" onClick={()=>setShow(s=>!s)}>{show?'Sembunyikan':'Tampilkan'}</button></div>
    <div className="err">{error}</div></div>)
}

function check(n:number, R:Form, cats:number[], files:File[]): Errs {
  const E:Errs = {}
  const t=(k:keyof Form)=>R[k].replace(/\s+/g,' ').trim()
  if (n===1) {
    const brand=t('brand')
    if (brand.length<2) E.brand='Nama brand minimal 2 karakter'
    else if (brand.length>100) E.brand='Nama brand maksimal 100 karakter'
    if (!isPhone(R.wa)) E.wa='Masukkan nomor WhatsApp yang valid (9–15 digit)'
    if (!isEmail(R.email)) E.email='Masukkan email yang valid, mis. nama@email.com'
    if (t('dom').length<2) E.dom='Domisili wajib diisi'
    if (t('ig').length<2) E.ig='Isi akun media sosialmu'
  }
  if (n===2) {
    if (!cats.length && !t('other')) E.cat='Pilih minimal satu kategori'
    if (!files.length) E.files='Unggah minimal satu file portofolio'
    const a=Number(R.pmin), b=Number(R.pmax)
    if (!R.pmin || !R.pmax) E.price='Isi harga terendah dan tertinggi'
    else if (!Number.isInteger(a) || !Number.isInteger(b) || a<=0 || b<=0) E.price='Harga harus berupa angka bulat lebih dari 0'
    else if (a>100_000_000 || b>100_000_000) E.price='Harga terlalu besar (maks Rp100.000.000)'
    else if (b<a) E.price='Harga tertinggi harus lebih besar dari harga terendah'
    const story=t('story')
    if (story.length<20) E.story='Ceritakan konsepmu minimal 20 karakter ya'
    else if (story.length>3000) E.story='Maksimal 3000 karakter'
  }
  if (n===3) {
    const full=t('full')
    if (full.length<3) E.full='Nama lengkap minimal 3 karakter'
    else if (full.length>100) E.full='Nama lengkap maksimal 100 karakter'
    else if (!/\p{L}/u.test(full)) E.full='Nama lengkap harus berisi huruf'
    if (R.pw.length<8) E.pw='Password minimal 8 karakter'
    else if (!/[A-Za-z]/.test(R.pw) || !/\d/.test(R.pw)) E.pw='Password harus mengandung huruf dan angka'
    if (!R.pw2 || R.pw2!==R.pw) E.pw2='Konfirmasi harus sama dengan password'
  }
  return E
}

export default function DaftarMitra() {
  const [s,setS]=useState(0); const [R,setR]=useState<Form>(fresh()); const [cats,setCats]=useState<number[]>([]); const [files,setFiles]=useState<File[]>([])
  const [E,setE]=useState<Errs>({}); const [busy,setBusy]=useState(false); const [subErr,setSubErr]=useState<string|null>(null)
  const [done,setDone]=useState<{name:string}|null>(null); const [hv,setHv]=useState(false); const fileRef=useRef<HTMLInputElement>(null)
  const uidRef=useRef<string|null>(null); const acctEmail=useRef(''); const urlsRef=useRef<Record<string,string>>({}); const lockRef=useRef(false)
  const fkey=(f:File)=>`${f.name}|${f.size}|${f.lastModified}`
  const dirty = !done && (Object.values(R).some(Boolean) || cats.length>0 || files.length>0)
  useEffect(()=>{ if(!dirty) return; const h=(e:BeforeUnloadEvent)=>{ e.preventDefault(); e.returnValue='' }; window.addEventListener('beforeunload',h); return ()=>window.removeEventListener('beforeunload',h) },[dirty])

  const previews = useMemo(()=>files.map(f=>f.type.startsWith('image/')?URL.createObjectURL(f):null),[files])
  useEffect(()=>()=>previews.forEach(u=>u&&URL.revokeObjectURL(u)),[previews])
  useEffect(()=>{ window.scrollTo({top:0}) },[s,done])

  const clearErr = (k:string) => setE(e=>{ if(!(k in e)) return e; const n={...e}; delete n[k]; return n })
  const set = (k:keyof Form) => (v:string) => { setR(p=>({...p,[k]:v})); clearErr(k) }
  const catLabels = () => cats.map(i=>`${CATS[i][0]} (${CATS[i][1]})`).concat(R.other.trim()?['Lainnya: '+R.other.trim()]:[])
  const showErrors = (er:Errs) => { setE(er); const k=Object.keys(er)[0]
    setTimeout(()=>document.querySelector(`.dm [data-w="${k}"]`)?.scrollIntoView({behavior:'smooth',block:'center'}),30) }

  const addFiles = (list:FileList|null) => {
    if (!list) return
    const next=[...files]; const msgs:string[]=[]
    Array.from(list).forEach(f=>{
      const okType = /^image\/(jpeg|png|webp|gif|heic|heif)$/.test(f.type) || f.type==='application/pdf'
      if (next.length>=10) { if(!msgs.includes('Maksimum 10 file.')) msgs.push('Maksimum 10 file.') }
      else if (f.size===0) msgs.push(f.name+': file kosong atau rusak.')
      else if (f.size>104857600) msgs.push(f.name+' melebihi 100 MB.')
      else if (!okType) msgs.push(f.name+': hanya foto (JPG, PNG, WEBP, GIF) atau PDF.')
      else if (next.some(x=>fkey(x)===fkey(f))) msgs.push(f.name+' sudah ditambahkan.')
      else next.push(f)
    })
    setFiles(next); msgs.length ? setE(e=>({...e,files:msgs.join(' ')})) : clearErr('files')
  }

  const submit = async () => {
    if (lockRef.current) return
    lockRef.current=true; setBusy(true); setSubErr(null)
    try {
      const email=R.email.trim().toLowerCase()
      let uid=uidRef.current
      if (uid && acctEmail.current!==email) throw new UserError(`Akun sudah terlanjur dibuat dengan email ${acctEmail.current}. Kembalikan emailnya, atau hubungi admin diTuju.`)
      if (!uid) {
        const { data, error } = await withTimeout(supabase.auth.signUp({ email, password:R.pw }), 25000)
        if (error) throw error
        if (!data.user) throw new UserError('Gagal membuat akun.')
        if (data.user.identities?.length===0) { setS(1); showErrors({ email:'Email ini sudah terdaftar. Coba login.' }); return }
        uid=data.user.id; uidRef.current=uid; acctEmail.current=email
        if (!data.session) throw new UserError('Akun dibuat, tetapi server meminta konfirmasi email dulu sehingga profil belum bisa disimpan. Hubungi admin diTuju.')
      }
      for (const f of files) { // upload tahan-ulang: file yang sudah naik tidak diunggah lagi
        const k=fkey(f); if (urlsRef.current[k]) continue
        const path=`${uid}/${Date.now()}-${f.name.replace(/[^\w.\-]+/g,'_')}`
        const { error:upErr } = await withTimeout(supabase.storage.from('mitra-portofolios').upload(path,f,{ contentType:f.type }), 90000)
        if (upErr) throw new UserError(`Upload ${f.name} gagal: ${errMsg(upErr)}`)
        urlsRef.current[k]=supabase.storage.from('mitra-portofolios').getPublicUrl(path).data.publicUrl
      }
      const clean=(v:string)=>v.replace(/\s+/g,' ').trim()
      const { error:insErr } = await withTimeout(supabase.from('users').insert({
        id:uid, full_name:clean(R.full), brand_name:clean(R.brand), email, whatsapp:R.wa.trim(), domicile:clean(R.dom),
        social_media:clean(R.ig), product_categories:catLabels(), price_range:`${rpx(R.pmin)} - ${rpx(R.pmax)}`, concept_description:R.story.trim(),
        portfolio_urls:files.map(f=>urlsRef.current[fkey(f)]), role:'mitra', verification_status:'pending' }))
      if (insErr && insErr.code!=='23505') throw insErr // 23505 = profil sudah tersimpan di percobaan sebelumnya
      setDone({ name:clean(R.full) })
    } catch (e) {
      setSubErr(errMsg(e, 'Pendaftaran gagal. Coba lagi.'))
    } finally { lockRef.current=false; setBusy(false) }
  }
  const next = (e:React.FormEvent) => { e.preventDefault(); if(busy) return; const er=check(s,R,cats,files); if(Object.keys(er).length) return showErrors(er)
    if(s===3){ for(const n of [1,2]){ const e2=check(n,R,cats,files); if(Object.keys(e2).length){ setS(n); return showErrors(e2) } } submit() } else { setE({}); setS(s+1) } }

  // kekuatan password
  const p=R.pw, sc=!p?0:Math.min(4,Number(p.length>=8)+Number(/[a-z]/.test(p)&&/[A-Z]/.test(p))+Number(/\d/.test(p))+Number(/[^A-Za-z0-9]/.test(p)||p.length>=12))
  const MC=['#C41A2F','#F3D250','#A4C5F7','#2E7D32']

  const nav = (back:boolean, label:string) => (<>{Object.keys(E).length>0 && <p className="errmsg" role="alert">Ada {Object.keys(E).length} isian yang perlu diperbaiki. Cek kolom yang ditandai merah.</p>}<div className="nav">
    {back ? <button type="button" className="b2" onClick={()=>{setE({});setS(s-1)}}>← Kembali</button> : <span/>}
    <button type="submit" className="b1" disabled={busy}>{busy?'Mengirim…':label}</button></div></>)

  return (<div className="dm">
    <div className="rtop"><img src="/logo.png" alt="diTuju"/><strong style={{fontFamily:"'Bagel Fat One'",fontWeight:400,fontSize:20}}>Daftar Mitra</strong>
      <Link className="back" to="/">← Kembali ke toko</Link></div>
    <div className="rhero"><div className="in"><div><h1>Open Call Artist &amp; Maker Samarinda</h1><p>di Garasi · diTuju Local Art Shop</p></div>
      <svg viewBox="0 0 250 100" aria-hidden="true" dangerouslySetInnerHTML={{__html:HERO_ART}}/></div></div>

    <div className="rw">
    {done ? (
      <div className="pnl ok-c" style={{marginTop:0}}>
        <div className="ok-art">
          <Svg t={0} f="#F3D250"/>
          <Svg t={1} f="#C41A2F"/>
          <Svg t={2} f="#A4C5F7"/>
        </div>
        <h2>Pendaftaran terkirim!</h2>
        <p>Terima kasih, <b>{done.name}</b>! Akun mitramu sudah dibuat dan berstatus <span style={{background:'#F3D250',borderRadius:99,padding:'3px 14px',fontWeight:700}}>Pending</span></p>
        <p className="sub">Tim diTuju akan mengurasi karyamu. Hasilnya diumumkan lewat WhatsApp atau Email. Setelah akun disetujui, kamu bisa masuk dan mengajukan produk titipan.</p>
        <Link className="b1" to="/">Kembali ke toko</Link></div>
    ) : (<>
      <div className="steps">{STEPS.map((t,i)=>(
        <button key={t} type="button" className={`st ${i===s?'on':i<s?'dn':''}`} disabled={i>=s} onClick={()=>{setE({});setS(i)}}><b>{i<s?'✓':i+1}</b>{t}</button>))}</div>

      <form className="pnl" onSubmit={next} noValidate>
      {s===0 && <>
        <h2>Halo, calon mitra! 👋</h2>
        <p className="sub">Haloo!! Terima kasih atas ketertarikanmu untuk bergabung dengan kami &gt;_&lt;. Kami sangat bersemangat untuk melihat berbagai karya mu menjadi bagian dari Garasi ✨<br/><br/>Sebelum mengisi data, mohon perhatikan beberapa poin kerja sama ini ya! ^^</p>
        <div className="tl">{TL.map(t=><div className="tile" key={t[0]} style={{background:t[2]}}><b>{t[0]}</b><span>{t[1]}</span></div>)}</div>
        <p>Jika ada hal yg ingin ditanyakan terlebih dahulu, jangan segan-segan untuk hubungi kami ya! 😝</p>
        <div className="ctc">Email: dimana.digarasi@gmail.com<br/>WhatsApp: <a href="https://wa.me/6285155053411" target="_blank" rel="noopener noreferrer" style={{color:'#C41A2F',fontWeight:700}}>085155053411</a> (aii)</div>
        <p style={{marginTop:14}}>Terima kasih, semoga kita berjodoh 🌸💘</p>{nav(false,'Mulai daftar →')}</>}

      {s===1 && <>
        <h2>Tentang brand kamu</h2><p className="sub">Ceritakan identitas brand dan cara menghubungimu.</p>
        <div className="g2">
          <Field k="brand" full label="Nama Artis/Brand" ph="Contoh: Studio Kanta" value={R.brand} onChange={set('brand')} error={E.brand}/>
          <Field k="wa" label="No Telpon / WhatsApp" type="tel" ph="08xx xxxx xxxx" value={R.wa} onChange={set('wa')} error={E.wa}/>
          <Field k="email" label="Email" type="email" ph="nama@email.com" hint="Dipakai untuk masuk ke akunmu" value={R.email} onChange={set('email')} error={E.email}/>
          <Field k="dom" label="Domisili" ph="Contoh: Samarinda" value={R.dom} onChange={set('dom')} error={E.dom}/>
          <Field k="ig" label="Media sosial" ph="@akun Instagram / TikTok" value={R.ig} onChange={set('ig')} error={E.ig}/></div>{nav(true,'Lanjut →')}</>}

      {s===2 && <>
        <h2>Ceritakan karyamu</h2><p className="sub">Biar tim kurasi kenal lebih dekat dengan produkmu.</p>
        <div className={`fd${E.cat?' bad':''}`} data-w="cat"><span className="lb">Kategori Produk <i>*</i></span>
          <div className="cats">{CATS.map((c,i)=>(
            <button type="button" key={c[0]} className={`ct${cats.includes(i)?' on':''}`} style={{background:c[3]}} onClick={()=>{ setCats(cats.includes(i)?cats.filter(x=>x!==i):[...cats,i]); clearErr('cat') }}>
              <Svg t={c[2]} f={c[4]}/><span><strong>{c[0]}</strong><small>{c[1]}</small></span></button>))}</div>
          <input type="text" maxLength={80} placeholder="Yang lain: tulis kategori lainnya (opsional)" value={R.other} onChange={e=>{set('other')(e.target.value);clearErr('cat')}} style={{marginTop:12}}/>
          <div className="err">{E.cat}</div></div>
        <div className={`fd${E.files?' bad':''}`} data-w="files"><span className="lb">Portofolio/Katalog Produk <i>*</i></span><p className="hint">Mohon sertakan katalog/foto produk beserta detail</p>
          <div className={`drop${hv?' hv':''}`} onClick={()=>fileRef.current?.click()} onDragOver={e=>{e.preventDefault();setHv(true)}} onDragLeave={()=>setHv(false)} onDrop={e=>{e.preventDefault();setHv(false);addFiles(e.dataTransfer.files)}}>
            <b>Tambahkan file</b> atau seret ke sini<br/><small>Maksimum 10 file yang didukung. Maks 100 MB per file.</small></div>
          <input ref={fileRef} type="file" multiple accept="image/*,.pdf" hidden onChange={e=>{addFiles(e.target.files);e.target.value=''}}/>
          <div className="thumbs">{files.map((f,i)=>(<div className="th" key={f.name+i}>{previews[i]?<img src={previews[i]!} alt=""/>:f.name}
            <button type="button" aria-label={`Hapus ${f.name}`} onClick={()=>setFiles(files.filter((_,j)=>j!==i))}>×</button></div>))}</div>
          <div className="err">{E.files}</div></div>
        <div className={`fd${E.price?' bad':''}`} data-w="price"><span className="lb">Range Harga Jual <i>*</i></span>
          <div className="pr"><input type="number" min="0" inputMode="numeric" placeholder="Terendah (Rp)" value={R.pmin} onChange={e=>{set('pmin')(e.target.value);clearErr('price')}}/>
            <input type="number" min="0" inputMode="numeric" placeholder="Tertinggi (Rp)" value={R.pmax} onChange={e=>{set('pmax')(e.target.value);clearErr('price')}}/></div>
          <div className="err">{E.price}</div></div>
        <div className={`fd${E.story?' bad':''}`} data-w="story"><label htmlFor="r_story">Ceritakan tentang konsep karya kamu <i>*</i></label><p className="hint">Kami ingin tahu cerita di balik produkmu!</p>
          <textarea id="r_story" placeholder="Jawaban Anda" value={R.story} onChange={e=>set('story')(e.target.value)}/><div className="err">{E.story}</div></div>{nav(true,'Lanjut →')}</>}

      {s===3 && <>
        <h2>Buat akunmu</h2><p className="sub">Nama lengkapmu akan jadi nama akun mitra di diTuju.</p>
        <Field k="full" label="Nama Lengkap" ph="Nama sesuai identitas" hint="Nama ini akan tampil sebagai nama akunmu" value={R.full} onChange={set('full')} error={E.full}/>
        <div className="acc" style={{marginTop:16}}><small>Nama akun mitra</small><b>{R.full.trim()||'(isi nama lengkapmu)'}</b><small style={{marginTop:6}}>Masuk dengan email: {R.email}</small></div>
        <PwField k="pw" label="Password" ph="Minimal 8 karakter" value={R.pw} onChange={set('pw')} error={E.pw}/>
        <div className="meter">{[0,1,2,3].map(i=><i key={i} style={{background:i<sc?MC[Math.max(sc-1,0)]:'#EADFB8'}}/>)}</div>
        <div className="mt">{['Belum diisi','Lemah','Cukup','Bagus','Kuat'][sc]}</div>
        <PwField k="pw2" label="Konfirmasi Password" ph="Ulangi password" value={R.pw2} onChange={set('pw2')} error={E.pw2}/>
        <div className="sm"><b>Ringkasan</b><br/>Brand: {R.brand} · WhatsApp: {R.wa} · Domisili: {R.dom}<br/>Kategori: {catLabels().join(', ')}<br/>Harga: {rpx(R.pmin||0)} – {rpx(R.pmax||0)} · {files.length} file portofolio</div>
        {subErr && <p className="errmsg" role="alert">{subErr}</p>}
        {nav(true,'Kirim pendaftaran')}
        <button type="button" className="lnk" onClick={()=>{ if(confirm('Kosongkan semua isian formulir?')){ setR(fresh()); setCats([]); setFiles([]); setE({}); setS(0) } }}>Kosongkan formulir</button></>}
      </form>
    </>)}
    </div>
  </div>)
}
