import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'

type Kind = 'success' | 'error' | 'info'
interface Item { id: number; kind: Kind; msg: string }
interface Api { success: (m: string) => void; error: (m: string) => void; info: (m: string) => void }

const Ctx = createContext<Api>({ success() {}, error() {}, info() {} })
export const useToast = () => useContext(Ctx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([])
  const seq = useRef(0)
  const dismiss = useCallback((id: number) => setItems(a => a.filter(t => t.id !== id)), [])

  const api = useMemo<Api>(() => {
    const push = (kind: Kind, msg: string) => {
      if (!msg) return
      const id = ++seq.current
      setItems(a => (a.some(t => t.msg === msg) ? a : [...a.slice(-3), { id, kind, msg }]))
      setTimeout(() => dismiss(id), kind === 'error' ? 8000 : 5000)
    }
    return { success: m => push('success', m), error: m => push('error', m), info: m => push('info', m) }
  }, [dismiss])

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toast-wrap" aria-live="polite">
        {items.map(t => (
          <div key={t.id} className={`toast ${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
            <span>{t.msg}</span>
            <button type="button" aria-label="Tutup pesan" onClick={() => dismiss(t.id)}>×</button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}
