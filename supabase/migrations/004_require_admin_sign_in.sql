create or replace function public.has_library_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function public.has_library_access() from public, anon, authenticated;
grant execute on function public.has_library_access() to authenticated;

drop policy if exists "Public can read designs" on public.designs;
drop policy if exists "Authenticated users can read designs" on public.designs;
drop policy if exists "Anyone can add designs" on public.designs;
drop policy if exists "Uploaders can add designs" on public.designs;
drop policy if exists "Owners and admins can update designs" on public.designs;
drop policy if exists "Owners and admins can delete designs" on public.designs;
drop policy if exists "Library admins can read designs" on public.designs;
drop policy if exists "Library admins can add designs" on public.designs;

revoke all on public.designs from public, anon, authenticated;
grant select, insert on public.designs to authenticated;

create policy "Library admins can read designs" on public.designs
  for select to authenticated using (public.has_library_access());

create policy "Library admins can add designs" on public.designs
  for insert to authenticated with check (
    public.has_library_access()
    and uploaded_by = (select auth.uid())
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

drop policy if exists "Public can read design files" on storage.objects;
drop policy if exists "Authenticated users can download design files" on storage.objects;
drop policy if exists "Anyone can upload new design files" on storage.objects;
drop policy if exists "Uploaders can add own storage files" on storage.objects;
drop policy if exists "Owners and admins can delete storage files" on storage.objects;
drop policy if exists "Library admins can read design files" on storage.objects;
drop policy if exists "Library admins can upload design files" on storage.objects;

revoke all on storage.objects from public, anon, authenticated;
grant select, insert on storage.objects to authenticated;

create policy "Library admins can read design files" on storage.objects
  for select to authenticated using (
    bucket_id = 'design-files'
    and public.has_library_access()
  );

create policy "Library admins can upload design files" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'design-files'
    and (storage.foldername(name))[1] = 'public'
    and public.has_library_access()
  );
