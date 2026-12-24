-- やすらぎ文庫の感想欄、掲示板、読者の作品投稿です。
-- Supabase の SQL Editor に、このファイルの中身をすべて貼って Run してください。
-- すでに実行したプロジェクトでも、もう一度実行して大丈夫です。入っている投稿は消えません。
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

-- 読者が登録なしで投稿する作品です。id は u- で始まるので、
-- グッド（votes の target_id）と感想（story_comments の story_id）の既存チェックに収まります。
create table if not exists public.user_stories (
  id text primary key check (id ~ '^u-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  title text not null check (char_length(title) between 1 and 60),
  author text not null check (char_length(author) between 1 and 20),
  summary text not null default '' check (char_length(summary) <= 200),
  body text not null check (char_length(body) between 20 and 30000),
  genre text not null check (genre in ('耳かき', '背中かき', 'マッサージ', 'その他')),
  tags text[] not null default '{}'::text[]
    check (tags <@ array['まったり', 'うとうと', 'じっくり', '日常']::text[]),
  ip_hash text not null,
  delete_token_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.post_log (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

-- グッドは 1、バッドは -1。visitor_hash と ip_hash は、ブラウザの識別子と接続元を
-- そのまま保存しないためのハッシュです。同じ対象に、同じ人からは1票です。
create table if not exists public.votes (
  id bigint generated always as identity primary key,
  target_type text not null check (target_type in ('story', 'thread', 'reply', 'story_comment')),
  target_id text not null check (char_length(target_id) between 1 and 80),
  visitor_hash text not null,
  ip_hash text not null,
  value smallint not null check (value in (1, -1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (target_type, target_id, visitor_hash)
);

create table if not exists public.vote_log (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists threads_last_active_idx on public.threads (last_active_at desc);
create index if not exists replies_thread_idx on public.replies (thread_id, created_at);
create index if not exists story_comments_story_idx on public.story_comments (story_id, created_at);
create index if not exists user_stories_created_idx on public.user_stories (created_at desc);
create index if not exists user_stories_genre_idx on public.user_stories (genre, created_at desc);
create index if not exists post_log_ip_idx on public.post_log (ip_hash, created_at desc);
create index if not exists votes_target_idx on public.votes (target_type, target_id);
create index if not exists votes_good_recent_idx on public.votes (target_type, target_id, updated_at desc) where value = 1;
create index if not exists votes_ip_idx on public.votes (target_type, target_id, ip_hash);
create index if not exists vote_log_ip_idx on public.vote_log (ip_hash, created_at desc);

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
  (select count(*)::int from public.replies r where r.thread_id = t.id) as reply_count,
  (select count(*)::int from public.votes v where v.target_type = 'thread' and v.target_id = t.id::text and v.value = 1) as good_count,
  (select count(*)::int from public.votes v where v.target_type = 'thread' and v.target_id = t.id::text and v.value = -1) as bad_count
from public.threads t;

create or replace view public.replies_public
with (security_invoker = false) as
select
  r.id,
  r.thread_id,
  r.nickname,
  r.body,
  r.created_at,
  (select count(*)::int from public.votes v where v.target_type = 'reply' and v.target_id = r.id::text and v.value = 1) as good_count,
  (select count(*)::int from public.votes v where v.target_type = 'reply' and v.target_id = r.id::text and v.value = -1) as bad_count
from public.replies r;

create or replace view public.story_comments_public
with (security_invoker = false) as
select
  c.id,
  c.story_id,
  c.nickname,
  c.body,
  c.created_at,
  (select count(*)::int from public.votes v where v.target_type = 'story_comment' and v.target_id = c.id::text and v.value = 1) as good_count,
  (select count(*)::int from public.votes v where v.target_type = 'story_comment' and v.target_id = c.id::text and v.value = -1) as bad_count
from public.story_comments c;

-- 読者に見せてよい列だけを出すビューです。ip_hash と delete_token_hash は含めません。
create or replace view public.user_stories_public
with (security_invoker = false) as
select
  s.id,
  s.title,
  s.author,
  s.summary,
  s.body,
  s.genre,
  s.tags,
  s.created_at,
  (select count(*)::int from public.votes v where v.target_type = 'story' and v.target_id = s.id and v.value = 1) as good_count,
  (select count(*)::int from public.votes v where v.target_type = 'story' and v.target_id = s.id and v.value = 1 and v.updated_at >= now() - interval '24 hours') as good_count_24h,
  (select count(*)::int from public.story_comments c where c.story_id = s.id) as comment_count
from public.user_stories s;

-- good_count はグッドの総数です。人気順に使います。
-- good_count_24h は直近1日（24時間）のグッド数です。ピックアップに使います。
-- すでにこのビューを作っている場合も、この定義を実行し直してください。
create or replace view public.vote_counts_public
with (security_invoker = false) as
select
  target_type,
  target_id,
  count(*) filter (where value = 1)::int as good_count,
  count(*) filter (where value = -1)::int as bad_count,
  count(*) filter (where value = 1 and updated_at >= now() - interval '24 hours')::int as good_count_24h
from public.votes
group by target_type, target_id;

alter table public.ng_words enable row level security;
alter table public.threads enable row level security;
alter table public.replies enable row level security;
alter table public.story_comments enable row level security;
alter table public.user_stories enable row level security;
alter table public.post_log enable row level security;
alter table public.votes enable row level security;
alter table public.vote_log enable row level security;

-- ポリシーを付けないので、匿名の利用者は元の表を直接読めません。
-- 書き込みは Edge Function（service_role）だけが行います。
revoke all on table public.ng_words from anon, authenticated;
revoke all on table public.threads from anon, authenticated;
revoke all on table public.replies from anon, authenticated;
revoke all on table public.story_comments from anon, authenticated;
revoke all on table public.user_stories from anon, authenticated;
revoke all on table public.post_log from anon, authenticated;
revoke all on table public.votes from anon, authenticated;
revoke all on table public.vote_log from anon, authenticated;

grant select on public.threads_public to anon, authenticated;
grant select on public.replies_public to anon, authenticated;
grant select on public.story_comments_public to anon, authenticated;
grant select on public.user_stories_public to anon, authenticated;
grant select on public.vote_counts_public to anon, authenticated;

-- Edge Function（community-post）は service_role で表を読み書きします。
-- 新しいプロジェクトでは、表を作っただけでは service_role に権限が付かないことがあります。
-- 何度実行しても、同じ権限を付け直すだけです。anon / authenticated の制限はそのままです。
grant usage on schema public to service_role;

grant all on table public.ng_words to service_role;
grant all on table public.threads to service_role;
grant all on table public.replies to service_role;
grant all on table public.story_comments to service_role;
grant all on table public.user_stories to service_role;
grant all on table public.post_log to service_role;
grant all on table public.votes to service_role;
grant all on table public.vote_log to service_role;

grant usage, select on all sequences in schema public to service_role;

grant select on public.threads_public to service_role;
grant select on public.replies_public to service_role;
grant select on public.story_comments_public to service_role;
grant select on public.user_stories_public to service_role;
grant select on public.vote_counts_public to service_role;

-- よくある宣伝の語です。Table Editor の ng_words で増減できます。
insert into public.ng_words (word) values
  ('オンラインカジノ'),
  ('カジノ'),
  ('副業サイト'),
  ('投資相談')
on conflict (word) do nothing;
