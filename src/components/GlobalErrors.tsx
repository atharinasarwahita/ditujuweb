import { useEffect } from 'react'
import { useToast } from './Toast'
import { errMsg } from '../lib/errors'

/** Menangkap error yang lolos (promise tanpa catch, error runtime) dan menampilkannya sebagai notifikasi. */
export default function GlobalErrors() {
  const toast = useToast()
  useEffect(() => {
    let last = 0
    const show = (why: unknown) => {
      const m = String((why as { message?: string })?.message ?? why ?? '')
      if (/ResizeObserver|Script error|AbortError|extension/i.test(m)) return
      const now = Date.now()
      if (now - last < 3000) return
      last = now
      console.error('[diTuju] tidak tertangani:', why)
      toast.error(errMsg(why))
    }
    const onRej = (e: PromiseRejectionEvent) => show(e.reason)
    const onErr = (e: ErrorEvent) => show(e.error ?? e.message)
    window.addEventListener('unhandledrejection', onRej); window.addEventListener('error', onErr)
    return () => { window.removeEventListener('unhandledrejection', onRej); window.removeEventListener('error', onErr) }
  }, [toast])
  return null
}
