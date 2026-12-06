export function LoadError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="lerr" role="alert">
      <b>Gagal memuat data</b>
      <p>{message}</p>
      {onRetry && <button type="button" onClick={onRetry}>Coba lagi</button>}
    </div>
  )
}
