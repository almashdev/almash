-- ============================================================
-- 010_blogs_fulfillment.sql
-- Blog posts table + fulfillment columns on contacts
-- ============================================================

-- Blog posts
create table if not exists blog_posts (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  title text not null,
  slug text not null,
  content_html text not null default '',
  excerpt text,
  post_url text,
  meta_description text,
  og_image text,
  featured_image_url text,
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(source, slug)
);

create index if not exists idx_blog_posts_source on blog_posts(source);
create index if not exists idx_blog_posts_published on blog_posts(published_at desc);

drop trigger if exists blog_posts_updated_at on blog_posts;
create trigger blog_posts_updated_at
  before update on blog_posts
  for each row execute function update_updated_at();

alter table blog_posts enable row level security;

create policy "blog_posts_service_role_all" on blog_posts
  for all using (auth.role() = 'service_role');

-- Fulfillment columns on contacts
alter table contacts
  add column if not exists fulfillment_stage text not null default 'inquired',
  add column if not exists payment_amount numeric(10, 2),
  add column if not exists service_description text;

create index if not exists idx_contacts_fulfillment on contacts(fulfillment_stage);
