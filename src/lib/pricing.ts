import type { Product } from './types'

/** Baris di tabel product_pricing (hanya terbaca oleh owner & mitra pemilik produk). */
export type Pricing = {
  mitra_price: number
  markup_type?: 'percent' | 'fixed'
  markup_value?: number
}
export type PricedProduct = Product & { product_pricing?: Pricing | Pricing[] | null }
export type PricingCfg = { default_markup_percent: number; round_step: number }
export type PriceInput = { type: 'percent' | 'fixed'; value: number; mitra: number }

export const DEFAULT_CFG: PricingCfg = { default_markup_percent: 25, round_step: 500 }

/** PostgREST bisa mengembalikan objek atau array; samakan jadi satu bentuk. */
export const pricingOf = (p: { product_pricing?: Pricing | Pricing[] | null }) => {
  const x = p.product_pricing
  const r = Array.isArray(x) ? x[0] : x
  if (!r) return null
  return {
    mitra_price: Number(r.mitra_price),
    markup_type: (r.markup_type ?? 'percent') as 'percent' | 'fixed',
    markup_value: Number(r.markup_value ?? 0),
  }
}

/** Cermin dari dt_sell_price() di database (server tetap penentu harga final). */
export const sellPrice = (mitra: number, type: 'percent' | 'fixed', value: number, step = 500) => {
  const raw = mitra + (type === 'fixed' ? value : (mitra * value) / 100)
  return Math.ceil(raw / step - 1e-9) * step
}

export const validatePrice = (mitra: number, type: 'percent' | 'fixed', value: number) => {
  if (!Number.isFinite(mitra) || mitra < 500 || mitra > 100_000_000) return 'Harga mitra harus Rp 500 – Rp 100.000.000.'
  if (!Number.isFinite(value) || value < 0) return 'Margin tidak boleh negatif.'
  if (type === 'percent' && value > 200) return 'Margin persen maksimal 200%.'
  if (type === 'fixed' && value > 10_000_000) return 'Margin rupiah maksimal Rp 10.000.000.'
  return ''
}
