import { Link } from 'react-router-dom'
import './not-found.css'

export default function NotFound() {
  return (
    <div className="err-page"><div className="err-card">
      <div className="err-emoji" aria-hidden="true">🧭</div>
      <h1>Halaman tidak ditemukan</h1>
      <p>Alamat yang kamu buka tidak ada atau sudah dipindah.</p>
      <div className="err-actions"><Link to="/">Ke beranda</Link></div>
    </div></div>
  )
}