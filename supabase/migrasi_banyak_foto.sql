-- Jalankan sekali di Supabase > SQL Editor.
-- Menambah kolom daftar foto per produk (maks 5). Foto pertama = foto utama (image_url tetap dipakai sebagai cover).
alter table public.products
  add column if not exists image_urls text[] not null default '{}';

alter table public.products
  drop constraint if exists products_image_urls_max5;
alter table public.products
  add constraint products_image_urls_max5 check (coalesce(array_length(image_urls, 1), 0) <= 5);
