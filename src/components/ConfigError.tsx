export default function ConfigError({ problem }: { problem: string }) {
  return (
    <div className="err-page"><div className="err-card" role="alert">
      <div className="err-emoji" aria-hidden="true">🔧</div>
      <h1>Konfigurasi belum lengkap</h1>
      <p>{problem}</p>
      <ol style={{ textAlign: 'left', margin: '12px 0 0', paddingLeft: 20 }}>
        <li>Salin <code>.env.example</code> menjadi <code>.env</code>.</li>
        <li>Isi URL API dan kunci publishable dari Supabase (Project Settings → API).</li>
        <li>Hentikan server (Ctrl+C), lalu jalankan <code>npm run dev</code> lagi.</li>
      </ol>
    </div></div>
  )
}
