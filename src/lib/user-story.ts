/** 読者投稿の作品 ID。votes と story_comments の既存チェックに収まる形です。 */
export const USER_STORY_ID = /^u-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const USER_STORY_LIMITS = {
  title: 60,
  author: 20,
  summary: 200,
  bodyMin: 20,
  bodyMax: 30_000,
} as const;

export const PEN_NAME_KEY = 'yasuragi-pen-name';
export const MY_POSTS_KEY = 'yasuragi-my-posts';

export interface UserStoryRecord {
  id: string;
  title: string;
  author: string;
  summary: string;
  body?: string;
  genre: string;
  tags: string[];
  created_at: string;
  good_count?: number;
  good_count_24h?: number;
  comment_count?: number;
}

export interface MyPost {
  id: string;
  title: string;
  createdAt: string;
  deleteToken: string;
}

export function isUserStoryId(value: string): boolean {
  return USER_STORY_ID.test(value);
}

export function storyDescription(story: Pick<UserStoryRecord, 'summary' | 'body' | 'title'>): string {
  const summary = story.summary.trim();
  if (summary) return summary;
  const body = (story.body ?? '').replace(/\s+/g, ' ').trim();
  if (!body) return story.title;
  return body.length > 80 ? `${body.slice(0, 80)}…` : body;
}

export function readingMinutesFromText(text: string): number {
  const count = text.replace(/\s+/g, '').length;
  return Math.max(1, Math.ceil(count / 500));
}

export function formatStoryDate(iso: string): { isoDate: string; label: string; stamp: number } {
  const date = new Date(iso);
  if (Number.isNaN(date.valueOf())) {
    return { isoDate: '', label: '', stamp: 0 };
  }
  const parts = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  return {
    isoDate: `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`,
    label: `${year}年${month}月${day}日`,
    stamp: date.getTime(),
  };
}

export function isFreshStamp(stamp: number, now = Date.now(), days = 14): boolean {
  const age = now - stamp;
  return age >= 0 && age <= days * 24 * 60 * 60 * 1000;
}

const COVER_HUES = [215, 168, 38, 345, 268, 195, 18];

export function coverSeed(key: string): { hue: number; pattern: number } {
  let hash = 5381;
  for (const char of key) hash = ((hash << 5) + hash + (char.codePointAt(0) ?? 0)) >>> 0;
  return { hue: COVER_HUES[hash % COVER_HUES.length], pattern: (hash >>> 8) % 5 };
}

export function readPenName(): string {
  try {
    return localStorage.getItem(PEN_NAME_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function writePenName(name: string): void {
  try {
    localStorage.setItem(PEN_NAME_KEY, name.trim());
  } catch {
    /* 保存できなくても投稿はできます。 */
  }
}

export function readMyPosts(): MyPost[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(MY_POSTS_KEY) || '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is MyPost => {
      if (!item || typeof item !== 'object') return false;
      const row = item as Partial<MyPost>;
      return (
        typeof row.id === 'string'
        && isUserStoryId(row.id)
        && typeof row.title === 'string'
        && typeof row.createdAt === 'string'
        && typeof row.deleteToken === 'string'
      );
    });
  } catch {
    return [];
  }
}

export function writeMyPosts(posts: MyPost[]): void {
  try {
    localStorage.setItem(MY_POSTS_KEY, JSON.stringify(posts));
  } catch {
    /* 保存できなくても、投稿そのものは残ります。 */
  }
}

export function rememberMyPost(post: MyPost): void {
  const posts = readMyPosts().filter((item) => item.id !== post.id);
  writeMyPosts([post, ...posts]);
}

export function forgetMyPost(id: string): void {
  writeMyPosts(readMyPosts().filter((item) => item.id !== id));
}
