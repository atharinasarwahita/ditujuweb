import { useEffect, type ReactNode } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './lib/auth'
import { useToast } from './components/Toast'
import { LoadError } from './components/LoadError'
import Home from './pages/Home'
import DaftarMitra from './pages/DaftarMitra'
import DashboardMitra from './pages/DashboardMitra'
import DashboardOwner from './pages/DashboardOwner'
import NotFound from './pages/NotFound'

function Protected({ role, children }: { role: 'mitra' | 'owner'; children: ReactNode }) {
  const { profile, loading, hasSession, profileError, refresh, signOut } = useAuth()
  const toast = useToast()
  const needLogin = !loading && !profileError && !profile && !hasSession
  const wrongRole = !loading && !!profile && profile.role !== role
  useEffect(() => {
    if (needLogin) toast.info('Silakan login dulu untuk membuka dashboard.')
    if (wrongRole) toast.error('Kamu tidak punya akses ke halaman itu.')
  }, [needLogin, wrongRole, toast])

  if (loading) return <div className="err-page"><p>Memuat…</p></div>
  if (profileError) return <div className="err-page"><div className="err-card"><LoadError message={profileError} onRetry={refresh} /><div className="err-actions"><a href="/">Ke beranda</a></div></div></div>
  if (hasSession && !profile) return (
    <div className="err-page"><div className="err-card">
      <h1>Profil akun tidak ditemukan</h1>
      <p>Kamu sudah login, tetapi akun ini belum punya profil mitra atau owner di diTuju.</p>
      <div className="err-actions"><button onClick={signOut}>Keluar</button><a href="/daftar-mitra">Daftar sebagai mitra</a></div>
    </div></div>
  )
  if (!profile) return <Navigate to="/" replace />
  if (profile.role !== role) return <Navigate to={profile.role === 'owner' ? '/dashboard/owner' : '/dashboard/mitra'} replace />
  return <>{children}</>
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/daftar-mitra" element={<DaftarMitra />} />
      <Route path="/dashboard/mitra" element={<Protected role="mitra"><DashboardMitra /></Protected>} />
      <Route path="/dashboard/owner" element={<Protected role="owner"><DashboardOwner /></Protected>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
