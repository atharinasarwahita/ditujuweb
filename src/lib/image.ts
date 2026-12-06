import { supabase } from './supabase'
import { safeUrl } from './errors'

const BUCKET = 'product-images'

/**
 * Mengubah isi kolom products.image_url menjadi alamat gambar yang aman ditampilkan.
 * Mendukung URL lengkap (hanya http/https) atau path file di bucket `product-images`.
 */
export function productImageUrl(value?: string | null): string | null {
  const v = value?.trim()
  if (!v) return null
  if (/^(https?:)?\/\//i.test(v)) return safeUrl(v.startsWith('//') ? 'https:' + v : v)
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return null // tolak skema lain (javascript:, data:, ...)
  const path = v.replace(/^\/+/, '').replace(new RegExp(`^${BUCKET}/`), '')
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}
