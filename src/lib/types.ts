export const CATEGORIES = ['Charms','Stationery','Sticker','Pouch','Bookmark','Pin','Bracelets','Kartu Pos','Strap','Journal Kit','Bags','Art Prints','Press & DIY','Books'] as const
export interface Product { id:string; mitra_id:string|null; name:string; category:string; price:number; stock:number; sold_count:number; badges:string[]|null; curation_status:'pending'|'approved'|'rejected'; image_url:string|null; image_urls?:string[]|null; users?:{brand_name:string}|null }
export interface StoreSettings { id:string; is_open_today:boolean; open_time:string; close_time:string; operational_note:string|null; whatsapp_admin:string|null; instagram_url:string|null; tiktok_url:string|null; threads_url:string|null; other_links:{name:string;url:string}[]|null }
export interface Schedule { id:string; event_name:string; location:string; event_date:string; gdrive_gallery_url:string|null; is_active:boolean; popup_items?:{allocated_qty:number; products:{name:string}|null}[] }
export interface Profile { id:string; full_name:string; brand_name:string; role:'owner'|'mitra'; verification_status:'pending'|'approved'|'rejected' }
export const rupiah=(n:number)=>'Rp'+n.toLocaleString('id-ID')
/** Daftar foto produk: image_urls kalau ada, kalau tidak pakai image_url (produk lama). Foto pertama = foto utama. */
export const galleryOf=(p:{image_url:string|null;image_urls?:string[]|null}):string[]=>{const g=(p.image_urls||[]).filter(Boolean);return g.length?g:p.image_url?[p.image_url]:[]}
