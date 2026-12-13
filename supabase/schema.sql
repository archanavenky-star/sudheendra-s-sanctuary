-- I Am The World — Blog CMS
-- Run this once in Supabase SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.blogs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  excerpt text not null default '',
  body text not null default '',
  type text not null check (type in ('article', 'note', 'series')),
  series_title text,
  series_part integer,
  series_total_parts integer,
  cover_image_url text,
  author_name text not null default 'Sudheendra Chaitanya',
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists blogs_status_idx on public.blogs(status);
create index if not exists blogs_type_idx on public.blogs(type);
create index if not exists blogs_published_at_idx on public.blogs(published_at desc);
create index if not exists blogs_series_idx on public.blogs(series_title, series_part);

create or replace function public.set_blog_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists blogs_set_updated_at on public.blogs;
create trigger blogs_set_updated_at
before update on public.blogs
for each row execute function public.set_blog_updated_at();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

alter table public.admin_users enable row level security;
alter table public.blogs enable row level security;

drop policy if exists "Admins can read own admin record" on public.admin_users;
create policy "Admins can read own admin record"
on public.admin_users for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Anyone can read published blogs" on public.blogs;
create policy "Anyone can read published blogs"
on public.blogs for select
to anon, authenticated
using (status in ('published', 'archived'));

drop policy if exists "Admins can read all blogs" on public.blogs;
create policy "Admins can read all blogs"
on public.blogs for select
to authenticated
using (public.is_admin());

drop policy if exists "Admins can create blogs" on public.blogs;
create policy "Admins can create blogs"
on public.blogs for insert
to authenticated
with check (public.is_admin());

drop policy if exists "Admins can update blogs" on public.blogs;
create policy "Admins can update blogs"
on public.blogs for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can delete blogs" on public.blogs;
create policy "Admins can delete blogs"
on public.blogs for delete
to authenticated
using (public.is_admin());

-- Public image bucket. Upload/delete remains admin-only below.
insert into storage.buckets (id, name, public)
values ('blog-images', 'blog-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Admins can read blog images" on storage.objects;
create policy "Admins can read blog images"
on storage.objects for select
to authenticated
using (bucket_id = 'blog-images' and public.is_admin());

drop policy if exists "Admins can upload blog images" on storage.objects;
create policy "Admins can upload blog images"
on storage.objects for insert
to authenticated
with check (bucket_id = 'blog-images' and public.is_admin());

drop policy if exists "Admins can update blog images" on storage.objects;
create policy "Admins can update blog images"
on storage.objects for update
to authenticated
using (bucket_id = 'blog-images' and public.is_admin())
with check (bucket_id = 'blog-images' and public.is_admin());

drop policy if exists "Admins can delete blog images" on storage.objects;
create policy "Admins can delete blog images"
on storage.objects for delete
to authenticated
using (bucket_id = 'blog-images' and public.is_admin());

-- Ambient music library
create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null default '',
  audio_url text not null,
  storage_path text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists songs_status_idx on public.songs(status);
create index if not exists songs_created_at_idx on public.songs(created_at desc);

drop trigger if exists songs_set_updated_at on public.songs;
create trigger songs_set_updated_at
before update on public.songs
for each row execute function public.set_blog_updated_at();

alter table public.songs enable row level security;

drop policy if exists "Anyone can read published songs" on public.songs;
create policy "Anyone can read published songs"
on public.songs for select
to anon, authenticated
using (status = 'published');

drop policy if exists "Admins can read all songs" on public.songs;
create policy "Admins can read all songs"
on public.songs for select
to authenticated
using (public.is_admin());

drop policy if exists "Admins can create songs" on public.songs;
create policy "Admins can create songs"
on public.songs for insert
to authenticated
with check (public.is_admin());

drop policy if exists "Admins can update songs" on public.songs;
create policy "Admins can update songs"
on public.songs for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can delete songs" on public.songs;
create policy "Admins can delete songs"
on public.songs for delete
to authenticated
using (public.is_admin());

-- Public MP3 audio bucket. Upload/update/delete remain admin-only.
insert into storage.buckets (id, name, public)
values ('song-audio', 'song-audio', true)
on conflict (id) do update set public = true;

drop policy if exists "Admins can read song audio" on storage.objects;
create policy "Admins can read song audio"
on storage.objects for select
to authenticated
using (bucket_id = 'song-audio' and public.is_admin());

drop policy if exists "Admins can upload song audio" on storage.objects;
create policy "Admins can upload song audio"
on storage.objects for insert
to authenticated
with check (bucket_id = 'song-audio' and public.is_admin());

drop policy if exists "Admins can update song audio" on storage.objects;
create policy "Admins can update song audio"
on storage.objects for update
to authenticated
using (bucket_id = 'song-audio' and public.is_admin())
with check (bucket_id = 'song-audio' and public.is_admin());

drop policy if exists "Admins can delete song audio" on storage.objects;
create policy "Admins can delete song audio"
on storage.objects for delete
to authenticated
using (bucket_id = 'song-audio' and public.is_admin());

create or replace function public.get_published_series_page(
  p_page_number integer default 1,
  p_page_size integer default 5
)
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with series_groups as (
    select
      series_title,
      max(coalesce(published_at, created_at)) as latest_published_at
    from public.blogs
    where status = 'published'
      and type = 'series'
      and series_title is not null
    group by series_title
  ),
  page_groups as (
    select series_title, latest_published_at
    from series_groups
    order by latest_published_at desc, series_title
    limit greatest(1, least(coalesce(p_page_size, 5), 100))
    offset (greatest(1, coalesce(p_page_number, 1)) - 1)
      * greatest(1, least(coalesce(p_page_size, 5), 100))
  ),
  group_articles as (
    select
      page_groups.series_title,
      page_groups.latest_published_at,
      (
        select jsonb_agg(
          to_jsonb(blog)
          order by blog.series_part asc nulls last, blog.created_at asc
        )
        from public.blogs as blog
        where blog.status = 'published'
          and blog.type = 'series'
          and blog.series_title = page_groups.series_title
      ) as articles
    from page_groups
  )
  select jsonb_build_object(
    'totalCount', (select count(*) from series_groups),
    'groups', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('title', series_title, 'articles', articles)
          order by latest_published_at desc, series_title
        )
        from group_articles
      ),
      '[]'::jsonb
    )
  );
$$;

create or replace function public.get_published_insights_page(
  p_page_number integer default 1,
  p_page_size integer default 10,
  p_insight_id text default null
)
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with settings as (
    select
      greatest(1, least(coalesce(p_page_size, 10), 100)) as page_size,
      greatest(1, coalesce(p_page_number, 1)) as requested_page
  ),
  insight_blocks as (
    select
      blog.slug || '-' || part.paragraph_number::text as id,
      regexp_replace(btrim(part.body), '^>\s*', '') as body,
      coalesce(blog.published_at, blog.created_at) as published_at,
      blog.created_at,
      blog.slug,
      part.paragraph_number
    from public.blogs as blog
    cross join lateral regexp_split_to_table(blog.body, E'\n\n')
      with ordinality as part(body, paragraph_number)
    where blog.status = 'published'
      and blog.type = 'note'
      and nullif(regexp_replace(btrim(part.body), '^>\s*', ''), '') is not null
  ),
  numbered_insights as (
    select
      id,
      body,
      row_number() over (
        order by published_at desc, created_at desc, slug, paragraph_number
      ) as position,
      count(*) over () as total_count
    from insight_blocks
  ),
  target_page as (
    select ceil(numbered_insights.position::numeric / settings.page_size)::integer as page_number
    from numbered_insights
    cross join settings
    where numbered_insights.id = p_insight_id
    limit 1
  ),
  effective_page as (
    select
      coalesce(
        (select page_number from target_page),
        settings.requested_page
      ) as page_number,
      settings.page_size
    from settings
  ),
  page_insights as (
    select numbered_insights.*
    from numbered_insights
    cross join effective_page
    where numbered_insights.position >
      (effective_page.page_number - 1) * effective_page.page_size
      and numbered_insights.position <=
      effective_page.page_number * effective_page.page_size
  )
  select jsonb_build_object(
    'totalCount', coalesce((select max(total_count) from numbered_insights), 0),
    'pageNumber', (select page_number from effective_page),
    'items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('id', id, 'body', body, 'position', position)
          order by position
        )
        from page_insights
      ),
      '[]'::jsonb
    )
  );
$$;

grant execute on function public.get_published_series_page(integer, integer)
  to anon, authenticated;
grant execute on function public.get_published_insights_page(integer, integer, text)
  to anon, authenticated;

-- IMPORTANT: after creating your first user in Authentication > Users,
-- run this with that user's UUID to grant admin access:
-- insert into public.admin_users (user_id) values ('YOUR-AUTH-USER-UUID');
