-- Public visitors may read design metadata and retrieve short-lived download
-- links, but the public application cannot create or modify library data.

drop policy if exists "Authenticated users can read designs" on public.designs;
drop policy if exists "Public can read designs" on public.designs;
create policy "Public can read designs" on public.designs
  for select to anon, authenticated using (true);

drop policy if exists "Uploaders can add designs" on public.designs;
drop policy if exists "Owners and admins can update designs" on public.designs;
drop policy if exists "Owners and admins can delete designs" on public.designs;
revoke insert, update, delete on public.designs from anon, authenticated;
grant select on public.designs to anon, authenticated;

drop policy if exists "Users can read own batches" on public.upload_batches;
drop policy if exists "Uploaders can create own batches" on public.upload_batches;
drop policy if exists "Uploaders can update own batches" on public.upload_batches;
revoke all on public.upload_batches from anon, authenticated;

drop policy if exists "Users can manage their own recent views" on public.recent_design_views;
revoke all on public.recent_design_views from anon, authenticated;

drop policy if exists "Users can read their own role" on public.user_roles;
revoke all on public.user_roles from anon, authenticated;

drop policy if exists "Authenticated users can download design files" on storage.objects;
drop policy if exists "Public can read design files" on storage.objects;
create policy "Public can read design files" on storage.objects
  for select to anon, authenticated using (bucket_id = 'design-files');

drop policy if exists "Uploaders can add own storage files" on storage.objects;
drop policy if exists "Owners and admins can delete storage files" on storage.objects;
revoke insert, update, delete on storage.objects from anon, authenticated;
grant select on storage.objects to anon, authenticated;
