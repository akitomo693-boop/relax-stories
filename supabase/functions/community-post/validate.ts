export const LIMITS = {
  nickname: 20,
  title: 40,
  body: 2000,
  storyId: 80,
  maxUrls: 2,
  minIntervalMs: 20_000,
  maxPerDay: 40,
  voteBurstMs: 10_000,
  voteBurstMax: 8,
  voteWindowMs: 600_000,
  voteWindowMax: 40,
} as const;

export const VOTE_TYPES = ['story', 'thread', 'reply', 'story_comment'] as const;
export type VoteType = (typeof VOTE_TYPES)[number];

export interface CleanVote {
  targetType: VoteType;
  targetId: string;
  visitorId: string;
  value: 1 | -1 | 0;
}

const STORY_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
