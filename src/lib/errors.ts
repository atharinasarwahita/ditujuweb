// Pusat penanganan error + validator. Semua pesan untuk pengguna berbahasa Indonesia.
export class UserError extends Error {}

type E = { message?: string; code?: string; status?: number; statusCode?: string | number; name?: string }

export function errMsg(e: unknown, fallback = 'Terjadi kesalahan. Silakan coba lagi.'): string {
  if (e instanceof UserError) return e.message
  const x = (typeof e === 'string' ? { message: e } : e ?? {}) as E
  const m = x.message || ''
  const c = String(x.code ?? '')
  const st = Number(x.status ?? x.statusCode ?? 0)
  const has = (r: RegExp) => r.test(m)
  let out: string | null = null

  if (typeof navigator !== 'undefined' && navigator.onLine === false) out = 'Kamu sedang offline. Periksa koneksi internetmu lalu coba lagi.'
  else if (has(/failed to fetch|networkerror|load failed|network request failed|fetch failed/i)) out = 'Koneksi ke server gagal. Periksa internetmu lalu coba lagi.'
  else if (x.name === 'AbortError' || has(/^timeout$|timed out|timeout/i)) out = 'Server terlalu lama merespons. Coba lagi sebentar lagi.'
  else if (c === 'PGRST301' || has(/jwt expired|invalid jwt|refresh token/i)) out = 'Sesi login berakhir. Silakan login lagi.'
  else if (has(/invalid login credentials/i)) out = 'Email atau password salah.'
  else if (has(/email not confirmed/i)) out = 'Email belum dikonfirmasi. Cek kotak masuk emailmu.'
  else if (has(/user already registered|already been registered/i)) out = 'Email ini sudah terdaftar. Coba login.'
  else if (st === 429 || has(/rate limit|too many requests|over_.*_rate_limit|security purposes/i)) out = 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.'
  else if (has(/password should be at least|weak password|password is too/i)) out = 'Password terlalu lemah. Gunakan minimal 8 karakter dengan huruf dan angka.'
  else if (has(/signups? (not allowed|disabled)|signup is disabled/i)) out = 'Pendaftaran sedang dinonaktifkan. Hubungi admin diTuju.'
  else if (has(/invalid email|unable to validate email/i)) out = 'Format email tidak valid.'
  else if (has(/bucket not found/i)) out = 'Tempat penyimpanan file belum dibuat di Supabase (bucket tidak ditemukan).'
  else if (has(/exceeded the maximum allowed size|payload too large/i) || st === 413) out = 'Ukuran file terlalu besar.'
  else if (has(/mime type .*not (supported|allowed)|invalid mime/i)) out = 'Jenis file tidak didukung.'
  else if (has(/resource already exists/i)) out = 'File dengan nama itu sudah ada. Coba lagi.'
  else if (c === '42501' || has(/permission denied|row-level security|violates row-level/i)) out = 'Kamu tidak punya izin untuk tindakan ini.'
  else if (c === '23505' || has(/duplicate key|already exists/i)) out = 'Data yang sama sudah ada.'
  else if (c === '23503') out = 'Data terkait tidak ditemukan, atau masih dipakai data lain.'
  else if (c === '23514' || has(/check constraint/i)) out = 'Nilai yang dimasukkan tidak valid (misalnya stok atau jumlah kurang dari 0).'
  else if (c === '23502') out = 'Ada kolom wajib yang belum terisi.'
  else if (c === '22P02' || c === '22007' || c === '22003') out = 'Format atau besar angka tidak valid.'
  else if (c === 'PGRST116') out = 'Data tidak ditemukan.'
  else if (c === 'PGRST205' || c === '42P01' || has(/schema cache|relation .* does not exist/i)) out = 'Tabel database tidak ditemukan. Pastikan struktur database sudah dibuat.'
  else if (st >= 500) out = 'Server sedang bermasalah. Coba lagi beberapa saat lagi.'

  if (!out) {
    console.error('[diTuju] error tak dikenal:', e)
    out = fallback
  }
  if (import.meta.env.DEV && m && out !== fallback) out += ` [${m}]`
  return out
}

export const isSessionError = (e: unknown) => {
  const x = (e ?? {}) as E
  return x.code === 'PGRST301' || /jwt expired|invalid jwt|refresh token/i.test(x.message || '')
}

export const isEmail = (s: string) => s.trim().length <= 190 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim())
export const isPhone = (s: string) => {
  const d = s.replace(/\D/g, '')
  return /^[0-9+\-\s()]+$/.test(s.trim()) && d.length >= 9 && d.length <= 15
}
export const waDigits = (s: string) => {
  const d = s.replace(/\D/g, '')
  return d.startsWith('0') ? '62' + d.slice(1) : d
}
export const isTime = (s: string) => /^([01]?\d|2[0-3])[.:][0-5]\d$/.test(s.trim())
export const toMinutes = (s: string) => {
  const [h, m] = s.trim().split(/[.:]/).map(Number)
  return h * 60 + m
}

/** Hanya izinkan http/https (menolak javascript:, data:, dll). */
export function safeUrl(u?: string | null): string | null {
  if (!u) return null
  try {
    const x = new URL(u.trim())
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.toString() : null
  } catch {
    return null
  }
}

export function withTimeout<T>(p: PromiseLike<T>, ms = 20000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms)
    Promise.resolve(p).then(
      v => { clearTimeout(t); resolve(v) },
      err => { clearTimeout(t); reject(err) },
    )
  })
}
