grant delete on public.designs to authenticated;

drop policy if exists "Library admins can delete designs" on public.designs;
create policy "Library admins can delete designs" on public.designs
  for delete to authenticated using (public.has_library_access());

grant delete on storage.objects to authenticated;

drop policy if exists "Library admins can delete design files" on storage.objects;
create policy "Library admins can delete design files" on storage.objects
  for delete to authenticated using (
    bucket_id = 'design-files'
    and public.has_library_access()
  );
