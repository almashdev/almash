-- ============================================================
-- 011_tools.sql
-- Tools / external services directory
-- ============================================================

create table if not exists tools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text,
  category text,
  description text,
  is_paid boolean not null default false,
  monthly_cost numeric(10, 2),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tools_category on tools(category);
create index if not exists idx_tools_is_paid on tools(is_paid);

drop trigger if exists tools_updated_at on tools;
create trigger tools_updated_at
  before update on tools
  for each row execute function update_updated_at();

alter table tools enable row level security;

create policy "tools_service_role_all" on tools
  for all using (auth.role() = 'service_role');

-- Seed well-known tools
insert into tools (name, url, category, description, is_paid, monthly_cost) values
  ('Vercel', 'https://vercel.com', 'Hosting', 'Deploy & host web apps', true, null),
  ('v0.dev', 'https://v0.dev', 'AI', 'AI-powered UI generation', true, null),
  ('Claude', 'https://claude.ai', 'AI', 'AI assistant by Anthropic', true, null),
  ('ChatGPT', 'https://chatgpt.com', 'AI', 'AI assistant by OpenAI', true, null),
  ('Canva', 'https://canva.com', 'Design', 'Graphic design platform', true, null),
  ('Quo', 'https://quo.com', 'Business', 'Business management tool', false, null),
  ('Google Drive', 'https://drive.google.com', 'Storage', 'Cloud file storage & docs', false, null),
  ('Gmail', 'https://mail.google.com', 'Email', 'Google email service', false, null),
  ('Resend', 'https://resend.com', 'Email', 'Transactional email API', true, null),
  ('Supabase', 'https://supabase.com', 'Database', 'Open-source Firebase alternative', true, null),
  ('OpenClaw', 'https://almashs-mac-mini.tail7aac59.ts.net/', 'Dev Tools', 'Self-hosted automation bot on Mac Mini (Tailscale)', false, null),
  ('Netfirms', 'https://netfirms.ca', 'Hosting', 'Domain registrar & web hosting', true, null),
  ('GitHub', 'https://github.com', 'Dev Tools', 'Source control & code hosting', true, null),
  ('JustAnotherPanel', 'https://justanotherpanel.com', 'Marketing', 'SMM panel for social media services', true, null),
  ('Patched.sh', 'https://patched.sh', 'Dev Tools', 'AI-powered code patching & automation', true, null),
  ('WhatsApp', 'https://web.whatsapp.com', 'Messaging', 'WhatsApp messaging', false, null),
  ('Telegram', 'https://web.telegram.org', 'Messaging', 'Telegram messaging', false, null),
  ('Instagram', 'https://instagram.com', 'Social', 'Instagram social media', false, null),
  ('Facebook', 'https://facebook.com', 'Social', 'Facebook social media', false, null),
  ('Google Sheets', 'https://sheets.google.com', 'Storage', 'Cloud spreadsheets', false, null)
on conflict do nothing;
