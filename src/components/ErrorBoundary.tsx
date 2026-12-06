import { Component, type ErrorInfo, type ReactNode } from 'react'

export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('[diTuju] error render:', error, info.componentStack) }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="err-page"><div className="err-card" role="alert">
        <div className="err-emoji" aria-hidden="true">😵</div>
        <h1>Ups, ada yang tidak beres</h1>
        <p>Halaman ini mengalami masalah tak terduga. Datamu aman. Coba muat ulang halaman.</p>
        {import.meta.env.DEV && <pre>{this.state.error.message}</pre>}
        <div className="err-actions"><button onClick={() => location.reload()}>Muat ulang</button><a href="/">Ke beranda</a></div>
      </div></div>
    )
  }
}
