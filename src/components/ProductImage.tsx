import { useEffect, useState } from 'react'
import { productImageUrl } from '../lib/image'

/** Foto produk dari Supabase. Kalau kosong atau gagal dimuat, tampil fallback (ilustrasi SVG atau kotak kosong). */
export default function ProductImage({ src, alt, fallback, className, lazy }:{
  src?: string | null; alt: string; fallback?: string; className?: string; lazy?: boolean
}) {
  const url = productImageUrl(src)
  const [bad, setBad] = useState(false)
  useEffect(() => setBad(false), [url])

  if (!url || bad) {
    return fallback
      ? <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: fallback }} />
      : <div className={className} />
  }
  return <img className={className} src={url} alt={alt} loading={lazy ? 'lazy' : undefined} decoding="async" onError={() => setBad(true)} />
}
