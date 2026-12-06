import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { errMsg, isSessionError, withTimeout } from './errors'
import type { Profile } from './types'

export type SignInResult = { ok: true; role: Profile['role'] } | { ok: false; error: string }
interface Ctx {
  profile: Profile | null
  loading: boolean
  hasSession: boolean
  profileError: string | null
  refresh: () => Promise<void>
  signIn: (email: string, password: string) => Promise<SignInResult>
  signOut: () => Promise<void>
}
const AuthCtx = createContext<Ctx>(null!)
export const useAuth = () => useContext(AuthCtx)

async function fetchProfile(uid: string): Promise<Profile | null> {
  const { data, error } = await withTimeout(supabase.from('users').select('id,full_name,brand_name,role,verification_status').eq('id', uid).maybeSingle())
  if (error) throw error
  return data as Profile | null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [hasSession, setHasSession] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)

  const load = useCallback(async (uid?: string) => {
    if (!uid) { setProfile(null); setHasSession(false); setProfileError(null); setLoading(false); return }
    setHasSession(true)
    try {
      setProfile(await fetchProfile(uid)); setProfileError(null)
    } catch (e) {
      if (isSessionError(e)) { await supabase.auth.signOut().catch(() => {}); setProfile(null); setHasSession(false) }
      else setProfileError(errMsg(e))
    } finally { setLoading(false) }
  }, [])

  const refresh = useCallback(async () => {
    setLoading(true)
    try { const { data } = await supabase.auth.getSession(); await load(data.session?.user.id) } catch (e) { setProfileError(errMsg(e)); setLoading(false) }
  }, [load])

  useEffect(() => {
    refresh()
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'TOKEN_REFRESHED') return
      setTimeout(() => load(s?.user.id), 0) // hindari deadlock supabase-js di dalam callback
    })
    return () => sub.subscription.unsubscribe()
  }, [refresh, load])

  const signIn = async (email: string, password: string): Promise<SignInResult> => {
    try {
      const { data, error } = await withTimeout(supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password }))
      if (error || !data.user) return { ok: false, error: errMsg(error, 'Login gagal. Coba lagi.') }
      const p = await fetchProfile(data.user.id)
      if (!p) {
        await supabase.auth.signOut().catch(() => {})
        return { ok: false, error: 'Akun ini belum punya profil di diTuju. Daftar sebagai mitra atau hubungi admin.' }
      }
      setProfile(p); setHasSession(true); setProfileError(null)
      return { ok: true, role: p.role }
    } catch (e) {
      return { ok: false, error: errMsg(e, 'Login gagal. Coba lagi.') }
    }
  }
  const signOut = async () => {
    try { await supabase.auth.signOut() } catch { /* tetap keluarkan di sisi klien */ }
    setProfile(null); setHasSession(false); setProfileError(null)
  }
  return <AuthCtx.Provider value={{ profile, loading, hasSession, profileError, refresh, signIn, signOut }}>{children}</AuthCtx.Provider>
}
