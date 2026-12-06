import { useEffect, useState } from 'react'
import { useToast } from './Toast'

export default function NetworkBanner() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine !== false)
  const toast = useToast()
  useEffect(() => {
    const up = () => { setOnline(true); toast.success('Koneksi tersambung kembali.') }
    const down = () => setOnline(false)
    window.addEventListener('online', up); window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [toast])
  return online ? null : <div className="net-banner" role="alert">Kamu sedang offline. Beberapa fitur tidak berfungsi sampai koneksi kembali.</div>
}
