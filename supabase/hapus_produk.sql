-- Jalankan sekali di Supabase > SQL Editor. Mengaktifkan fitur "Hapus Produk" oleh Owner.
-- Asumsi: tabel public.users punya kolom id (= auth.uid()) dan role ('owner' / 'mitra').

-- 1) Owner boleh menghapus baris produk.
drop policy if exists "owner hapus produk" on public.products;
create policy "owner hapus produk" on public.products
  for delete to authenticated
  using (exists (select 1 from public.users u where u.id = auth.uid() and u.role = 'owner'));

-- 2) Alokasi pop-up ikut terhapus saat produknya dihapus (tanpa ini, produk yang sedang dialokasikan gagal dihapus).
alter table public.popup_items drop constraint if exists popup_items_product_id_fkey;
alter table public.popup_items
  add constraint popup_items_product_id_fkey
  foreign key (product_id) references public.products(id) on delete cascade;

-- 3) Owner boleh menghapus file foto produk di storage.
drop policy if exists "owner hapus foto produk" on storage.objects;
create policy "owner hapus foto produk" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images'
         and exists (select 1 from public.users u where u.id = auth.uid() and u.role = 'owner'));
