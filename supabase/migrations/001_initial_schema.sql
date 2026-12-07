create extension if not exists pgcrypto;

create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'uploader' check (role in ('admin', 'uploader', 'viewer')),
  created_at timestamptz not null default now()
);

create or replace function public.bootstrap_user_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_roles (user_id, role) values (new.id, 'uploader')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_role on auth.users;
create trigger on_auth_user_created_role
after insert on auth.users
for each row execute procedure public.bootstrap_user_role();

insert into public.user_roles (user_id, role)
select id, 'uploader' from auth.users
on conflict (user_id) do nothing;

create table if not exists public.upload_batches (
  id uuid primary key default gen_random_uuid(),
  batch_name text not null,
  source_filename text,
  source_storage_path text,
  status text not null default 'processing'
    check (status in ('processing', 'completed', 'partial', 'failed')),
  total_entries integer not null default 0,
  accepted_count integer not null default 0,
  skipped_count integer not null default 0,
  failed_count integer not null default 0,
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.designs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  original_filename text not null,
  extension text not null,
  format_group text,
  machine_brand text,
  machine_model text,
  category text,
  tags text[] not null default '{}',
  notes text,
  storage_bucket text not null default 'design-files',
  storage_path text not null unique,
  file_size_bytes bigint not null check (file_size_bytes >= 0),
  mime_type text,
  upload_batch_id uuid references public.upload_batches(id) on delete set null,
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.recent_design_views (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  design_id uuid not null references public.designs(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  unique (user_id, design_id)
);

create index if not exists designs_created_at_idx on public.designs (created_at desc);
create index if not exists designs_name_idx on public.designs (lower(name));
create index if not exists designs_extension_idx on public.designs (extension);
create index if not exists designs_brand_idx on public.designs (machine_brand);
create index if not exists designs_tags_idx on public.designs using gin (tags);
create index if not exists recent_design_views_user_viewed_idx
  on public.recent_design_views (user_id, viewed_at desc);

alter table public.user_roles enable row level security;
alter table public.upload_batches enable row level security;
alter table public.designs enable row level security;
alter table public.recent_design_views enable row level security;

drop policy if exists "Users can read their own role" on public.user_roles;
create policy "Users can read their own role" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Authenticated users can read designs" on public.designs;
create policy "Authenticated users can read designs" on public.designs
  for select to authenticated using (true);

drop policy if exists "Uploaders can add designs" on public.designs;
create policy "Uploaders can add designs" on public.designs
  for insert to authenticated with check (
    uploaded_by = (select auth.uid())
    and exists (
      select 1 from public.user_roles
      where user_id = (select auth.uid()) and role in ('admin', 'uploader')
    )
  );

drop policy if exists "Owners and admins can update designs" on public.designs;
create policy "Owners and admins can update designs" on public.designs
  for update to authenticated using (
    uploaded_by = (select auth.uid())
    or exists (
      select 1 from public.user_roles
      where user_id = (select auth.uid()) and role = 'admin'
    )
  ) with check (
    uploaded_by = (select auth.uid())
    or exists (
      select 1 from public.user_roles
      where user_id = (select auth.uid()) and role = 'admin'
    )
  );

drop policy if exists "Owners and admins can delete designs" on public.designs;
create policy "Owners and admins can delete designs" on public.designs
  for delete to authenticated using (
    uploaded_by = (select auth.uid())
    or exists (
      select 1 from public.user_roles
      where user_id = (select auth.uid()) and role = 'admin'
    )
  );

drop policy if exists "Users can read own batches" on public.upload_batches;
create policy "Users can read own batches" on public.upload_batches
  for select to authenticated using (
    uploaded_by = (select auth.uid())
    or exists (
      select 1 from public.user_roles
      where user_id = (select auth.uid()) and role = 'admin'
    )
  );

drop policy if exists "Uploaders can create own batches" on public.upload_batches;
create policy "Uploaders can create own batches" on public.upload_batches
  for insert to authenticated with check (
    uploaded_by = (select auth.uid())
    and exists (
      select 1 from public.user_roles
      where user_id = (select auth.uid()) and role in ('admin', 'uploader')
    )
  );

drop policy if exists "Uploaders can update own batches" on public.upload_batches;
create policy "Uploaders can update own batches" on public.upload_batches
  for update to authenticated using (
    uploaded_by = (select auth.uid())
    or exists (
      select 1 from public.user_roles
      where user_id = (select auth.uid()) and role = 'admin'
    )
  ) with check (
    uploaded_by = (select auth.uid())
    or exists (
      select 1 from public.user_roles
      where user_id = (select auth.uid()) and role = 'admin'
    )
  );

drop policy if exists "Users can manage their own recent views" on public.recent_design_views;
create policy "Users can manage their own recent views" on public.recent_design_views
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit)
values ('design-files', 'design-files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

insert into storage.buckets (id, name, public, file_size_limit)
values ('source-zips', 'source-zips', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "Authenticated users can download design files" on storage.objects;
create policy "Authenticated users can download design files" on storage.objects
  for select to authenticated using (
    bucket_id = 'design-files'
    or (
      bucket_id = 'source-zips'
      and exists (
        select 1 from public.upload_batches
        where source_storage_path = name
          and (
            uploaded_by = (select auth.uid())
            or exists (
              select 1 from public.user_roles
              where user_id = (select auth.uid()) and role = 'admin'
            )
          )
      )
    )
  );

drop policy if exists "Uploaders can add own storage files" on storage.objects;
create policy "Uploaders can add own storage files" on storage.objects
  for insert to authenticated with check (
    bucket_id in ('design-files', 'source-zips')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.user_roles
      where user_id = (select auth.uid()) and role in ('admin', 'uploader')
    )
  );

drop policy if exists "Owners and admins can delete storage files" on storage.objects;
create policy "Owners and admins can delete storage files" on storage.objects
  for delete to authenticated using (
    bucket_id in ('design-files', 'source-zips')
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.user_roles
        where user_id = (select auth.uid()) and role = 'admin'
      )
    )
  );
