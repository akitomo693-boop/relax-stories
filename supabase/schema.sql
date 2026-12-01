-- やすらぎ文庫の感想欄と掲示板です。
-- Supabase の SQL Editor に、このファイルの中身をすべて貼って Run してください。
-- サイトに書くのは公開用の URL と anon キーだけです。
-- service_role キー（秘密の鍵）は、絶対に src/config.ts や GitHub に書かないでください。

create extension if not exists pgcrypto;

create table if not exists public.ng_words (
  id bigint generated always as identity primary key,
  word text not null unique check (char_length(word) between 1 and 40)
);

create table if not exists public.threads (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 40),
  nickname text not null check (char_length(nickname) between 1 and 20),
  body text not null check (char_length(body) between 1 and 2000),
  ip_hash text not null,
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now()
);

create table if not exists public.replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 20),
  body text not null check (char_length(body) between 1 and 2000),
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.story_comments (
  id uuid primary key default gen_random_uuid(),
  story_id text not null check (story_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$'),
  nickname text not null check (char_length(nickname) between 1 and 20),
  body text not null check (char_length(body) between 1 and 2000),
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.post_log (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists threads_last_active_idx on public.threads (last_active_at desc);
create index if not exists replies_thread_idx on public.replies (thread_id, created_at);
create index if not exists story_comments_story_idx on public.story_comments (story_id, created_at);
create index if not exists post_log_ip_idx on public.post_log (ip_hash, created_at desc);

-- 読者に見せてよい列だけを出すビューです。ip_hash は含めません。
create or replace view public.threads_public
with (security_invoker = false) as
select
  t.id,
  t.title,
  t.nickname,
  t.body,
  t.created_at,
  t.last_active_at,
  (select count(*)::int from public.replies r where r.thread_id = t.id) as reply_count
from public.threads t;

create or replace view public.replies_public
with (security_invoker = false) as
select id, thread_id, nickname, body, created_at
from public.replies;

create or replace view public.story_comments_public
with (security_invoker = false) as
select id, story_id, nickname, body, created_at
from public.story_comments;

alter table public.ng_words enable row level security;
alter table public.threads enable row level security;
alter table public.replies enable row level security;
alter table public.story_comments enable row level security;
alter table public.post_log enable row level security;

-- ポリシーを付けないので、匿名の利用者は元の表を直接読めません。
-- 書き込みは Edge Function（service_role）だけが行います。
revoke all on table public.ng_words from anon, authenticated;
revoke all on table public.threads from anon, authenticated;
revoke all on table public.replies from anon, authenticated;
revoke all on table public.story_comments from anon, authenticated;
revoke all on table public.post_log from anon, authenticated;

grant select on public.threads_public to anon, authenticated;
grant select on public.replies_public to anon, authenticated;
grant select on public.story_comments_public to anon, authenticated;

-- よくある宣伝の語です。Table Editor の ng_words で増減できます。
insert into public.ng_words (word) values
  ('オンラインカジノ'),
  ('カジノ'),
  ('副業サイト'),
  ('投資相談')
on conflict (word) do nothing;
