import { genrePath, userStoryPath } from '../lib/paths';
import {
  coverSeed,
  formatStoryDate,
  isFreshStamp,
  isUserStoryId,
  readingMinutesFromText,
  storyDescription,
  type UserStoryRecord,
} from '../lib/user-story';

export interface CommunityClientConfig {
  url: string;
  key: string;
  siteKey: string;
}

const LIST_SELECT =
  'id,title,author,summary,body,genre,tags,created_at,good_count,good_count_24h,comment_count';
const SEARCH_SELECT = LIST_SELECT;

let listCache: Promise<UserStoryRecord[]> | null = null;
let searchCache: Promise<UserStoryRecord[]> | null = null;

export function communityClientConfig(): CommunityClientConfig | null {
  const url = document.body.dataset.goodsUrl?.replace(/\/$/, '') ?? '';
  const key = document.body.dataset.goodsKey ?? '';
  const siteKey = document.body.dataset.turnstileKey ?? '';
  if (!url || key.length < 10) return null;
  return { url, key, siteKey };
}

export async function readPublicRows<T>(config: { url: string; key: string }, path: string): Promise<T[]> {
  const response = await fetch(`${config.url}/rest/v1/${path}`, {
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
    },
  });
  if (!response.ok) throw new Error('read');
  const rows = await response.json();
  return Array.isArray(rows) ? rows : [];
}

export async function sendCommunity(
  config: { url: string; key: string },
  body: Record<string, unknown>,
): Promise<Record<string, unknown> & { ok: boolean; error?: string }> {
  const response = await fetch(`${config.url}/functions/v1/community-post`, {
    method: 'POST',
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const result = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (result && typeof result.error === 'string') return { ok: false, error: result.error };
  if (!response.ok || !result?.ok) return { ok: false, error: '送信できませんでした。' };
  return { ...result, ok: true };
}

function asStory(row: UserStoryRecord): UserStoryRecord | null {
  if (!row || typeof row.id !== 'string' || !isUserStoryId(row.id)) return null;
  return {
    ...row,
    title: String(row.title ?? ''),
    author: String(row.author ?? ''),
    summary: String(row.summary ?? ''),
    genre: String(row.genre ?? ''),
    tags: Array.isArray(row.tags) ? row.tags.filter((tag) => typeof tag === 'string') : [],
    created_at: String(row.created_at ?? ''),
  };
}

export function loadUserStories(options: { withBody?: boolean } = {}): Promise<UserStoryRecord[]> {
  const config = communityClientConfig();
  if (!config) return Promise.resolve([]);
  const withBody = options.withBody === true;
  const cache = withBody ? searchCache : listCache;
  if (cache) return cache;
  const request = readPublicRows<UserStoryRecord>(
    config,
    `user_stories_public?select=${withBody ? SEARCH_SELECT : LIST_SELECT}&order=created_at.desc&limit=200`,
  )
    .then((rows) => rows.map(asStory).filter((row): row is UserStoryRecord => Boolean(row)))
    .catch(() => []);
  if (withBody) searchCache = request;
  else listCache = request;
  return request;
}

export async function loadUserStory(id: string): Promise<UserStoryRecord | null> {
  const config = communityClientConfig();
  if (!config || !isUserStoryId(id)) return null;
  const rows = await readPublicRows<UserStoryRecord>(
    config,
    `user_stories_public?id=eq.${encodeURIComponent(id)}&select=${SEARCH_SELECT}&limit=1`,
  );
  return asStory(rows[0] ?? ({} as UserStoryRecord));
}

function matchesList(story: UserStoryRecord, list: HTMLElement): boolean {
  const genre = list.dataset.injectGenre ?? '';
  const tag = list.dataset.injectTag ?? '';
  if (genre && story.genre !== genre) return false;
  if (tag && !story.tags.includes(tag)) return false;
  return true;
}

function storyCard(story: UserStoryRecord): HTMLLIElement {
  const href = userStoryPath(story.id);
  const when = formatStoryDate(story.created_at);
  const minutes = readingMinutesFromText(story.body || story.summary || story.title);
  const seed = coverSeed(story.id);
  const li = document.createElement('li');
  li.dataset.storyId = story.id;
  li.dataset.userStory = 'true';
  li.dataset.minutes = String(minutes);
  li.dataset.genres = story.genre;
  li.dataset.tags = story.tags.join('|');
  li.dataset.stamp = String(when.stamp);
  li.dataset.good = String(story.good_count ?? 0);
  li.dataset.goodDay = String(story.good_count_24h ?? 0);

  const article = document.createElement('article');
  article.className = 'story-card';

  const cover = document.createElement('a');
  cover.className = 'cover';
  cover.href = href;
  cover.tabIndex = -1;
  cover.setAttribute('aria-hidden', 'true');
  cover.dataset.p = String(seed.pattern);
  cover.style.setProperty('--h', String(seed.hue));
  const initial = document.createElement('span');
  initial.className = 'cover-initial';
  initial.textContent = [...story.title][0] ?? '';
  const mark = document.createElement('span');
  mark.className = 'cover-mark';
  mark.textContent = story.genre;
  cover.append(initial, mark);

  const meta = document.createElement('p');
  meta.className = 'meta';
  const time = document.createElement('time');
  if (when.isoDate) time.dateTime = when.isoDate;
  time.textContent = when.label;
  meta.append(time);
  if (story.genre) {
    const genre = document.createElement('a');
    genre.href = genrePath(story.genre);
    genre.textContent = story.genre;
    meta.append(genre);
  }
  const author = document.createElement('span');
  author.textContent = story.author;
  meta.append(author);
  const timeNeed = document.createElement('span');
  timeNeed.textContent = `約${minutes}分`;
  meta.append(timeNeed);
  const good = document.createElement('span');
  good.className = 'good-count';
  good.dataset.goodFor = story.id;
  good.textContent = `👍 ${story.good_count ?? 0}`;
  meta.append(good);
  if (isFreshStamp(when.stamp)) {
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = '新しい';
    meta.append(badge);
  }
  const read = document.createElement('span');
  read.className = 'badge';
  read.dataset.readMark = '';
  read.hidden = true;
  read.textContent = '読んだ';
  meta.append(read);

  const head = document.createElement('div');
  head.className = 'card-head';
  const heading = document.createElement('h2');
  const link = document.createElement('a');
  link.href = href;
  link.textContent = story.title;
  heading.append(link);
  const fav = document.createElement('button');
  fav.type = 'button';
  fav.className = 'fav-button';
  fav.dataset.favorite = story.id;
  fav.setAttribute('aria-pressed', 'false');
  fav.textContent = 'お気に入り';
  head.append(heading, fav);

  const summary = document.createElement('p');
  summary.className = 'summary';
  summary.textContent = storyDescription(story);

  article.append(cover, meta, head, summary);
  li.append(article);
  return li;
}

function rankItem(story: UserStoryRecord): HTMLLIElement {
  const when = formatStoryDate(story.created_at);
  const minutes = readingMinutesFromText(story.body || story.summary || story.title);
  const li = document.createElement('li');
  li.dataset.storyId = story.id;
  li.dataset.userStory = 'true';
  li.dataset.stamp = String(when.stamp);
  li.dataset.good = String(story.good_count ?? 0);
  li.dataset.goodDay = String(story.good_count_24h ?? 0);
  li.dataset.genres = story.genre;
  li.dataset.tags = story.tags.join('|');
  li.dataset.minutes = String(minutes);
  li.hidden = true;
  const link = document.createElement('a');
  link.href = userStoryPath(story.id);
  const title = document.createElement('span');
  title.className = 'rank-title';
  title.textContent = story.title;
  const count = document.createElement('span');
  count.className = 'rank-count';
  count.dataset.rankCount = '';
  count.textContent = `👍 ${story.good_count ?? 0}`;
  link.append(title, count);
  li.append(link);
  return li;
}

function ensureList(host: HTMLElement): HTMLElement | null {
  const existing = host.matches('.story-list, [data-filter-list], [data-user-stories]')
    ? host
    : host.querySelector<HTMLElement>('.story-list, [data-filter-list], [data-user-stories]');
  if (existing) return existing;
  return null;
}

function injectIntoLists(stories: UserStoryRecord[]): void {
  document.querySelectorAll<HTMLElement>('[data-user-stories]').forEach((marker) => {
    const list = marker.matches('ul') ? marker : ensureList(marker);
    if (!list) return;
    const visible = stories.filter((story) => matchesList(story, marker));
    const known = new Set(
      [...list.querySelectorAll<HTMLElement>('[data-story-id]')].map((item) => item.dataset.storyId),
    );
    for (const story of visible) {
      if (known.has(story.id)) continue;
      list.prepend(storyCard(story));
    }
    const empty = marker.parentElement?.querySelector<HTMLElement>('[data-user-stories-empty]')
      ?? list.parentElement?.querySelector<HTMLElement>('[data-user-stories-empty]');
    if (empty && list.childElementCount > 0) empty.hidden = true;
    const catalog = list.closest('.story-catalog');
    if (catalog instanceof HTMLElement) catalog.hidden = list.childElementCount === 0;
  });
}

function injectRanks(stories: UserStoryRecord[]): void {
  document.querySelectorAll<HTMLElement>('[data-rank-list]').forEach((list) => {
    const known = new Set(
      [...list.querySelectorAll<HTMLElement>('[data-story-id]')].map((item) => item.dataset.storyId),
    );
    for (const story of stories) {
      if (known.has(story.id)) continue;
      list.append(rankItem(story));
    }
  });
}

function updateGenreCounts(stories: UserStoryRecord[]): void {
  if (location.pathname.includes('/links/')) return;
  const extra = new Map<string, number>();
  for (const story of stories) {
    extra.set(story.genre, (extra.get(story.genre) ?? 0) + 1);
  }
  document.querySelectorAll<HTMLElement>('.genre-list a').forEach((link) => {
    const label = link.querySelector('span')?.textContent?.trim() ?? '';
    const count = link.querySelector('.genre-count');
    if (!(count instanceof HTMLElement) || !label) return;
    if (!count.dataset.baseCount) count.dataset.baseCount = count.textContent ?? '0';
    const current = Number(count.dataset.baseCount);
    if (!Number.isFinite(current)) return;
    if (label === 'すべて') {
      count.textContent = String(current + stories.length);
      return;
    }
    const add = extra.get(label) ?? 0;
    count.textContent = String(current + add);
  });
}

function updateStoryCount(stories: UserStoryRecord[]): void {
  const count = document.querySelector('[data-story-count]');
  if (!(count instanceof HTMLElement)) return;
  const list = document.querySelector('[data-filter-list], [data-user-stories="filter"]');
  const total = list ? list.querySelectorAll(':scope > li').length : stories.length;
  if (total > 0) count.textContent = `全${total}編`;
}

let started = false;

export function mountUserStories(): void {
  if (started) return;
  started = true;
  if (!communityClientConfig()) return;
  void loadUserStories().then((stories) => {
    if (stories.length === 0) {
      document.dispatchEvent(new Event('yasuragi-user-stories'));
      return;
    }
    injectIntoLists(stories);
    injectRanks(stories);
    updateGenreCounts(stories);
    updateStoryCount(stories);
    document.dispatchEvent(new Event('yasuragi-user-stories'));
  });
}

export function userStoryLibraryItem(story: UserStoryRecord) {
  const when = formatStoryDate(story.created_at);
  return {
    id: story.id,
    title: story.title,
    description: storyDescription(story),
    url: userStoryPath(story.id),
    minutes: readingMinutesFromText(story.body || story.summary || story.title),
    genres: story.genre ? [story.genre] : [],
    dateLabel: when.label,
  };
}

export function userStorySearchItem(story: UserStoryRecord) {
  return {
    title: story.title,
    description: storyDescription(story),
    genre: story.genre,
    tags: story.tags,
    body: `${story.author}\n${story.body ?? story.summary}`,
    url: userStoryPath(story.id),
  };
}

