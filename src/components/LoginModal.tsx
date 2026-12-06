import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, Lock, Mail, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { errMsg, withTimeout } from '../lib/errors'

export default function LoginModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const emailRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    emailRef.current?.focus()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, busy])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    const em = email.trim()
    if (!em || !pw) return setErr('Isi email dan password dulu ya.')
    setBusy(true)
    setErr('')
    try {
      const { data, error } = await withTimeout(
        supabase.auth.signInWithPassword({ email: em, password: pw })
      )
      if (error) throw error

      const uid = data.user?.id
      let target = '/dashboard/mitra'
      if (uid) {
        const { data: prof } = await withTimeout(
          supabase.from('users').select('role').eq('id', uid).maybeSingle()
        )
        if (prof?.role === 'owner') target = '/dashboard/owner'
      }

      onClose()
      navigate(target, { replace: true })
    } catch (x) {
      const raw = String((x as { message?: string })?.message || '')
      setErr(/invalid login|invalid credentials/i.test(raw) ? 'Email atau password salah.' : errMsg(x))
      setBusy(false)
    }
  }

  return (
    <div className="lg-back" onMouseDown={e => e.target === e.currentTarget && !busy && onClose()}>
      <style>{CSS}</style>
      <div className="lg-box" role="dialog" aria-modal="true" aria-labelledby="lg-title">
        <button type="button" className="lg-x" onClick={onClose} aria-label="Tutup" disabled={busy}>
          <X size={18} aria-hidden="true" />
        </button>

        <div className="lg-logo"><img src="/logo.png" alt="" /></div>
        <h2 id="lg-title">Masuk ke diTuju</h2>

        <form onSubmit={submit} noValidate>
          <label className="lg-f">
            <span>Email</span>
            <div className="lg-in">
              <Mail aria-hidden="true" />
              <input
                ref={emailRef}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="emailkamu@gmail.com"
                value={email}
                onChange={e => { setEmail(e.target.value); setErr('') }}
                aria-invalid={!!err}
              />
            </div>
          </label>

          <label className="lg-f">
            <span>Password</span>
            <div className="lg-in">
              <Lock aria-hidden="true" />
              <input
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Masukkan password"
                value={pw}
                onChange={e => { setPw(e.target.value); setErr('') }}
                aria-invalid={!!err}
              />
              <button type="button" className="lg-eye" onClick={() => setShow(s => !s)} aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'} aria-pressed={show}>
                {show ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </button>
            </div>
          </label>

          {err && <div className="lg-err" role="alert"><AlertCircle aria-hidden="true" /> {err}</div>}

          <button className="lg-go" disabled={busy}>
            {busy ? <><i className="lg-spin" aria-hidden="true" /> Memproses…</> : 'Masuk'}
          </button>
        </form>

        <p className="lg-foot">
          Punya karya handmade? <Link to="/daftar-mitra" onClick={onClose}>Daftar jadi mitra</Link>
        </p>
      </div>
    </div>
  )
}

const CSS = `
.lg-back{--red:#C5192C;--red-d:#A41224;--ink:#2B2535;--muted:#6E6577;--butter:#FFD95A;--bounce:cubic-bezier(.3,1.5,.5,1);
  position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:16px;overflow:hidden;background:rgba(70,40,80,.42);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);animation:lg-fade .18s ease-out;
  font:400 15px/1.55 'Plus Jakarta Sans',system-ui,sans-serif;color:var(--ink)}
.lg-back *{box-sizing:border-box}
.lg-box{position:relative;overflow:hidden;width:100%;max-width:400px;text-align:center;border-radius:40px 32px 42px 30px;padding:28px 26px 22px;
  background:linear-gradient(90deg,#FFD95A,#FFD3B8,#FFC9DA,#DCCFFF,#BFE0FF) top/100% 7px no-repeat,#FFFCF6;box-shadow:0 26px 64px rgba(70,40,80,.36);animation:lg-pop .26s var(--bounce);scrollbar-width:none}
.lg-box::-webkit-scrollbar{display:none}
.lg-box::before,.lg-box::after{content:"";position:absolute;border-radius:50%;pointer-events:none}
.lg-box::before{width:170px;height:170px;right:-70px;top:-80px;background:rgba(255,217,90,.3)}
.lg-box::after{width:130px;height:130px;left:-60px;bottom:-60px;background:rgba(191,224,255,.4)}
.lg-box>*{position:relative;z-index:1}
.lg-x{position:absolute;top:14px;right:14px;width:36px;height:36px;border:0;border-radius:50%;background:#fff;color:var(--ink);display:grid;place-items:center;cursor:pointer;box-shadow:0 3px 10px rgba(70,40,80,.18);transition:transform .25s var(--bounce),background-color .16s ease}
.lg-x:hover:not(:disabled){background:var(--butter);transform:rotate(90deg)}
.lg-logo{width:62px;height:62px;margin:0 auto 10px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 6px 16px rgba(197,25,44,.18)}
.lg-logo img{width:42px;height:42px;object-fit:contain}
.lg-box h2{margin:0 0 18px;font:700 25px/1.1 'Space Grotesk','Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:-.025em}
.lg-box form{text-align:left}
.lg-f{display:block;margin-bottom:14px}
.lg-f>span{display:block;font-weight:700;font-size:13px;margin-bottom:5px}
.lg-in{position:relative}
.lg-in>svg{position:absolute;left:16px;top:50%;transform:translateY(-50%);width:18px;height:18px;color:#A79FB0;pointer-events:none;transition:color .16s ease}
.lg-in input{width:100%;height:48px;border:2px solid #EFE3F3;border-radius:99px;padding:0 48px 0 46px;font:inherit;color:var(--ink);background:#fff;outline:none;box-shadow:0 2px 6px rgba(120,70,90,.05);transition:border-color .16s ease,box-shadow .16s ease}
.lg-in input::placeholder{color:#B0A8B8}
.lg-in input:focus{border-color:var(--red);box-shadow:0 0 0 4px rgba(197,25,44,.12)}
.lg-in:focus-within>svg{color:var(--red)}
.lg-in input[aria-invalid="true"]{border-color:#F3A29A;background:#FFF8F7}
.lg-eye{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:36px;height:36px;border:0;border-radius:50%;background:none;color:#8A8194;display:grid;place-items:center;cursor:pointer;transition:background-color .16s ease,color .16s ease}
.lg-eye:hover{background:#FFF1BF;color:var(--ink)}
.lg-eye svg{width:18px;height:18px}
.lg-err{display:flex;align-items:center;gap:8px;margin:0 0 4px;padding:9px 14px;border-radius:18px;background:#FFE9E6;color:#7A1410;font-size:13px;font-weight:600;box-shadow:inset 0 0 0 2px #F3A29A}
.lg-err svg{width:18px;height:18px;flex:none;color:#D92D20}
.lg-go{width:100%;height:50px;margin-top:10px;border:0;border-radius:99px;background:var(--red);color:#fff;font:700 15px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:10px;box-shadow:0 8px 18px rgba(197,25,44,.3);transition:background-color .18s ease,transform .25s var(--bounce)}
.lg-go:hover:not(:disabled){background:var(--red-d);transform:translateY(-2px)}
.lg-go:disabled{opacity:.75;cursor:progress}
.lg-spin{width:16px;height:16px;border-radius:50%;border:2.5px solid rgba(255,255,255,.4);border-top-color:#fff;animation:lg-rot .7s linear infinite}
.lg-foot{margin:16px 0 0;font-size:13px;color:var(--muted)}
.lg-foot a{color:var(--red);font-weight:700;text-decoration:none}
.lg-foot a:hover{text-decoration:underline;text-underline-offset:3px}
.lg-back :focus-visible{outline:3px solid rgba(142,108,240,.5);outline-offset:2px}
@keyframes lg-fade{from{opacity:0}to{opacity:1}}
@keyframes lg-pop{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}
@keyframes lg-rot{to{transform:rotate(360deg)}}
@media(max-width:480px){.lg-box{padding:28px 20px 20px;border-radius:32px 26px 34px 24px}}
@media(prefers-reduced-motion:reduce){.lg-back,.lg-box,.lg-spin{animation:none}.lg-x,.lg-go{transition:none}}
`