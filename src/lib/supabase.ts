import { createClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

/** Pesan masalah konfigurasi (null = aman). Ditampilkan sebagai halaman bantuan, bukan layar putih. */
export const configProblem: string | null = !url || !key
  ? 'File .env belum terisi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY, lalu jalankan ulang npm run dev.'
  : !/^https?:\/\//i.test(url)
    ? 'VITE_SUPABASE_URL harus diawali https://'
    : /supabase\.com\/dashboard/i.test(url)
      ? 'VITE_SUPABASE_URL berisi alamat dashboard. Pakai URL API: https://<project-ref>.supabase.co'
      : null

export const supabase = createClient(configProblem ? 'https://placeholder.supabase.co' : url!, configProblem ? 'placeholder' : key!)
