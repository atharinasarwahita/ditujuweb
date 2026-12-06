import { Link, useNavigate } from 'react-router-dom'
import { Home, LogOut } from 'lucide-react'
import { useAuth } from '../lib/auth'
import '../pages/mitra-dashboard.css'

/** Tombol navigasi dashboard: kembali ke beranda + keluar (ikon modern, ikon saja di layar kecil). */
export default function DashNav() {
  const { signOut } = useAuth()
  const nav = useNavigate()
  return (
    <nav className="dn" aria-label="Navigasi dashboard">
      <Link to="/" className="dn-btn" title="Kembali ke beranda">
        <i aria-hidden="true"><Home size={17} strokeWidth={2.4} /></i>
        <span>Beranda</span>
      </Link>
      <button type="button" className="dn-btn out" title="Keluar dari akun" onClick={async () => { await signOut(); nav('/') }}>
        <i aria-hidden="true"><LogOut size={17} strokeWidth={2.4} /></i>
        <span>Keluar</span>
      </button>
    </nav>
  )
}
