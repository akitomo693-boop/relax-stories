export const LIMITS = {
  nickname: 20,
  title: 40,
  body: 2000,
  storyId: 80,
  maxUrls: 2,
  minIntervalMs: 10_000,
  maxPerDay: 100,
  voteBurstMs: 10_000,
  voteBurstMax: 8,
  voteWindowMs: 600_000,
  voteWindowMax: 40,
} as const;

export const STORY_LIMITS = {
  title: 60,
  author: 20,
  summary: 200,
  bodyMin: 20,
  bodyMax: 30_000,
  maxUrls: 2,
  minIntervalMs: 60_000,
  maxPerDay: 8,
} as const;

export const STORY_GENRES = ['耳かき', '背中かき', 'マッサージ', 'その他'] as const;
export const STORY_TAGS = ['まったり', 'うとうと', 'じっくり', '日常'] as const;

export const VOTE_TYPES = ['story', 'thread', 'reply', 'story_comment'] as const;
export type VoteType = (typeof VOTE_TYPES)[number];

export interface CleanVote {
  targetType: VoteType;
  targetId: string;
  visitorId: string;
  value: 1 | -1 | 0;
}

const STORY_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const USER_STORY_ID = /^u-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DELETE_TOKEN = /^[A-Za-z0-9_-]{16,80}$/;

export type PostKind = 'thread' | 'reply' | 'story';

export interface CleanPost {
  kind: PostKind;
  nickname: string;
  body: string;
  title?: string;
  threadId?: string;
  storyId?: string;
}

export function normalizeText(value: string): string {
  return value.normalize('NFKC').trim();
}

function urlCount(value: string): number {
  return value.match(/https?:\/\//gi)?.length ?? 0;
}

export function blockedByWords(parts: string[], words: string[]): string | null {
  const haystack = normalizeText(parts.join('\n')).toLocaleLowerCase('ja');
  for (const word of words) {
    const needle = normalizeText(word).toLocaleLowerCase('ja');
    if (needle && haystack.includes(needle)) return needle;
  }
  return null;
}

export function parsePost(input: unknown): { ok: true; value: CleanPost } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: '送信内容を確認してください。' };
  }
  const data = input as Record<string, unknown>;
  const kind = data.kind;
  if (kind !== 'thread' && kind !== 'reply' && kind !== 'story') {
    return { ok: false, error: '送信内容を確認してください。' };
  }

  const nickname = typeof data.nickname === 'string' ? normalizeText(data.nickname) : '';
  const body = typeof data.body === 'string' ? normalizeText(data.body) : '';
  const title = typeof data.title === 'string' ? normalizeText(data.title) : '';

  if (!nickname || nickname.length > LIMITS.nickname) {
    return { ok: false, error: `名前は1〜${LIMITS.nickname}字にしてください。` };
  }
  if (!body || body.length > LIMITS.body) {
    return { ok: false, error: `本文は1〜${LIMITS.body}字にしてください。` };
  }
  if (urlCount(body) > LIMITS.maxUrls || urlCount(title) > 0) {
    return { ok: false, error: 'リンクが多すぎます。' };
  }

  if (kind === 'thread') {
    if (!title || title.length > LIMITS.title) {
      return { ok: false, error: `タイトルは1〜${LIMITS.title}字にしてください。` };
    }
    return { ok: true, value: { kind, nickname, body, title } };
  }

  if (kind === 'reply') {
    const threadId = typeof data.threadId === 'string' ? data.threadId : '';
    if (!UUID.test(threadId)) return { ok: false, error: 'スレッドが見つかりません。' };
    return { ok: true, value: { kind, nickname, body, threadId } };
  }

  const storyId = typeof data.storyId === 'string' ? data.storyId : '';
  if (!STORY_ID.test(storyId)) return { ok: false, error: '作品が見つかりません。' };
  return { ok: true, value: { kind, nickname, body, storyId } };
}

export interface CleanUserStory {
  author: string;
  title: string;
  genre: (typeof STORY_GENRES)[number];
  tags: string[];
  summary: string;
  body: string;
}

export interface CleanUserStoryDelete {
  storyId: string;
  deleteToken: string;
}

function uniqueTags(value: unknown): string[] | null {
  if (value == null) return [];
  if (!Array.isArray(value)) return null;
  const tags: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') return null;
    const tag = normalizeText(item);
    if (!tag) continue;
    if (!(STORY_TAGS as readonly string[]).includes(tag)) return null;
    if (!tags.includes(tag)) tags.push(tag);
  }
  return tags;
}

export function parseUserStory(input: unknown): { ok: true; value: CleanUserStory } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: '送信内容を確認してください。' };
  }
  const data = input as Record<string, unknown>;
  const author = typeof data.author === 'string' ? normalizeText(data.author) : '';
  const title = typeof data.title === 'string' ? normalizeText(data.title) : '';
  const genre = typeof data.genre === 'string' ? normalizeText(data.genre) : '';
  const summary = typeof data.summary === 'string' ? normalizeText(data.summary) : '';
  const body = typeof data.body === 'string' ? normalizeText(data.body) : '';
  const tags = uniqueTags(data.tags);

  if (!author || author.length > STORY_LIMITS.author) {
    return { ok: false, error: `ユーザー名は1〜${STORY_LIMITS.author}字にしてください。` };
  }
  if (!title || title.length > STORY_LIMITS.title) {
    return { ok: false, error: `タイトルは1〜${STORY_LIMITS.title}字にしてください。` };
  }
  if (!(STORY_GENRES as readonly string[]).includes(genre)) {
    return { ok: false, error: 'ジャンルを選んでください。' };
  }
  if (tags == null) {
    return { ok: false, error: '雰囲気タグを確認してください。' };
  }
  if (summary.length > STORY_LIMITS.summary) {
    return { ok: false, error: `紹介文は${STORY_LIMITS.summary}字までにしてください。` };
  }
  if (body.length < STORY_LIMITS.bodyMin || body.length > STORY_LIMITS.bodyMax) {
    return { ok: false, error: `本文は${STORY_LIMITS.bodyMin}〜${STORY_LIMITS.bodyMax}字にしてください。` };
  }
  if (urlCount(title) > 0 || urlCount(author) > 0 || urlCount(summary) > 0) {
    return { ok: false, error: 'リンクが多すぎます。' };
  }
  if (urlCount(body) > STORY_LIMITS.maxUrls) {
    return { ok: false, error: 'リンクが多すぎます。' };
  }

  return {
    ok: true,
    value: {
      author,
      title,
      genre: genre as CleanUserStory['genre'],
      tags,
      summary,
      body,
    },
  };
}

export function parseUserStoryDelete(
  input: unknown,
): { ok: true; value: CleanUserStoryDelete } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: '送信内容を確認してください。' };
  }
  const data = input as Record<string, unknown>;
  const storyId = typeof data.storyId === 'string' ? data.storyId : '';
  const deleteToken = typeof data.deleteToken === 'string' ? data.deleteToken : '';
  if (!USER_STORY_ID.test(storyId)) return { ok: false, error: '作品が見つかりません。' };
  if (!DELETE_TOKEN.test(deleteToken)) return { ok: false, error: '削除できませんでした。' };
  return { ok: true, value: { storyId, deleteToken } };
}

export function isUserStoryId(value: string): boolean {
  return USER_STORY_ID.test(value);
}

export function parseVote(input: unknown): { ok: true; value: CleanVote } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: '送信内容を確認してください。' };
  }
  const data = input as Record<string, unknown>;
  const targetType = data.targetType;
  if (targetType !== 'story' && targetType !== 'thread' && targetType !== 'reply' && targetType !== 'story_comment') {
    return { ok: false, error: '投票先を確認してください。' };
  }
  const targetId = typeof data.targetId === 'string' ? data.targetId : '';
  const visitorId = typeof data.visitorId === 'string' ? data.visitorId : '';
  const numeric = typeof data.value === 'number' ? data.value : Number(data.value);
  if (numeric !== 1 && numeric !== -1 && numeric !== 0) {
    return { ok: false, error: '投票の内容を確認してください。' };
  }
  if (!UUID.test(visitorId)) return { ok: false, error: '投票の識別子を確認してください。' };
  if (targetType === 'story') {
    if (!STORY_ID.test(targetId)) return { ok: false, error: '作品が見つかりません。' };
  } else if (!UUID.test(targetId)) {
    return { ok: false, error: '投票先が見つかりません。' };
  }
  return { ok: true, value: { targetType, targetId, visitorId, value: numeric } };
}
