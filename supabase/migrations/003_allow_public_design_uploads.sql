-- Anonymous uploads are intentionally limited to new design files in the
-- design-files bucket. Public users cannot edit or delete existing designs.

alter table public.designs alter column uploaded_by drop not null;

revoke insert, update, delete on public.designs from anon, authenticated;
grant insert on public.designs to anon;

drop policy if exists "Anyone can add designs" on public.designs;
create policy "Anyone can add designs" on public.designs
  for insert to anon with check (
    uploaded_by is null
    and storage_bucket = 'design-files'
    and storage_path ~ '^public/[0-9a-fA-F-]{36}/[^/]+$'
    and extension in (
      'dst', 'dsb', 'dsz', 'pes', 'pec', 'jef', 'jef+', 'sew', 'exp', 'vp3',
      'vip', 'hus', 'xxx', 'tap', 'pcs', 'pcd', 'pcm', 'cnd', 'emd', 'ksm',
      'u01', 'emb', 'art', 'jan', 'svg', 'ai', 'eps', 'cdr', 'dxf', 'pdf',
      'png', 'jpg', 'jpeg', 'bmp'
    )
    and file_size_bytes between 1 and 52428800
    and char_length(trim(name)) between 1 and 200
    and char_length(original_filename) <= 200
    and coalesce(array_length(tags, 1), 0) <= 50
    and coalesce(char_length(notes), 0) <= 2000
    and exists (
      select 1 from storage.objects
      where bucket_id = 'design-files'
        and name = storage_path
    )
  );

drop policy if exists "Anyone can upload new design files" on storage.objects;
create policy "Anyone can upload new design files" on storage.objects
  for insert to anon with check (
    bucket_id = 'design-files'
    and (storage.foldername(name))[1] = 'public'
  );

grant insert on storage.objects to anon;

update storage.buckets
set public = false, file_size_limit = 52428800
where id = 'design-files';

revoke update, delete on storage.objects from anon, authenticated;
