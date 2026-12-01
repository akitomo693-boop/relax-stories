export const LIMITS = {
  nickname: 20,
  title: 40,
  body: 2000,
  storyId: 80,
  maxUrls: 2,
  minIntervalMs: 20_000,
  maxPerDay: 40,
} as const;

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
