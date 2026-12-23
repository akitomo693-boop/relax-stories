import { paintGoods } from './goods';
import { loadUserStories, userStoryLibraryItem } from './user-stories';

const KEY = 'yasuragi-shelf';

interface Progress {
  ratio: number;
  at: number;
}

interface Shelf {
  favorites: string[];
  seen: Record<string, number>;
  progress: Record<string, Progress>;
}

interface LibraryItem {
  id: string;
  title: string;
  description: string;
  url: string;
  minutes: number;
  genres: string[];
  dateLabel: string;
  series?: string;
  episode?: number;
}

const libraryUrl = `${import.meta.env.BASE_URL}library.json`;

const COVER_HUES = [215, 168, 38, 345, 268, 195, 18];

function coverSeed(key: string): { hue: number; pattern: number } {
  let hash = 5381;
  for (const char of key) hash = ((hash << 5) + hash + (char.codePointAt(0) ?? 0)) >>> 0;
  return { hue: COVER_HUES[hash % COVER_HUES.length], pattern: (hash >>> 8) % 5 };
}

function emptyShelf(): Shelf {
  return { favorites: [], seen: {}, progress: {} };
}

export function readShelf(): Shelf {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyShelf();
    const parsed = JSON.parse(raw) as Partial<Shelf>;
    return {
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites.filter((id) => typeof id === 'string') : [],
      seen: parsed.seen && typeof parsed.seen === 'object' ? parsed.seen : {},
      progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
    };
  } catch {
    return emptyShelf();
  }
}

function writeShelf(shelf: Shelf): void {
  localStorage.setItem(KEY, JSON.stringify(shelf));
}

function paintFavorite(button: HTMLButtonElement, on: boolean): void {
  button.setAttribute('aria-pressed', on ? 'true' : 'false');
  button.setAttribute('aria-label', on ? 'お気に入りから外す' : 'お気に入りに入れる');
}

function paintCards(shelf: Shelf): void {
  document.querySelectorAll<HTMLElement>('[data-story-id]').forEach((card) => {
    const id = card.dataset.storyId;
    if (!id) return;
    const mark = card.querySelector<HTMLElement>('[data-read-mark]');
    if (mark) mark.hidden = shelf.seen[id] == null;
  });
  document.querySelectorAll<HTMLButtonElement>('[data-favorite]').forEach((button) => {
    const id = button.dataset.favorite;
    if (!id) return;
    paintFavorite(button, shelf.favorites.includes(id));
  });
}

function toggleFavorite(id: string): void {
  const shelf = readShelf();
  shelf.favorites = shelf.favorites.includes(id)
    ? shelf.favorites.filter((item) => item !== id)
    : [id, ...shelf.favorites];
  writeShelf(shelf);
  paintCards(shelf);
  renderFavoritesPage(shelf);
}

function resumeEntry(shelf: Shelf): { id: string; ratio: number; at: number } | undefined {
  let best: { id: string; ratio: number; at: number } | undefined;
  for (const [id, progress] of Object.entries(shelf.progress)) {
    if (!progress || progress.ratio < 0.05 || progress.ratio > 0.9) continue;
    if (!best || progress.at > best.at) best = { id, ratio: progress.ratio, at: progress.at };
  }
  return best;
}

async function loadLibrary(): Promise<LibraryItem[]> {
  const response = await fetch(libraryUrl);
  if (!response.ok) throw new Error('library');
  const items = (await response.json()) as LibraryItem[];
  try {
    const userStories = await loadUserStories();
    const known = new Set(items.map((item) => item.id));
    for (const story of userStories) {
      if (!known.has(story.id)) items.push(userStoryLibraryItem(story));
    }
  } catch {
    /* 投稿作品が読めなくても、収録作品のお気に入りは使えます。 */
  }
  return items;
}

function card(item: LibraryItem, mode: 'favorite' | 'seen'): HTMLLIElement {
  const li = document.createElement('li');
  li.dataset.storyId = item.id;
  const article = document.createElement('article');
  article.className = 'story-card';
  const seed = coverSeed(item.id);
  const cover = document.createElement('a');
  cover.className = 'cover';
  cover.href = item.url;
  cover.tabIndex = -1;
  cover.setAttribute('aria-hidden', 'true');
  cover.dataset.p = String(seed.pattern);
  cover.style.setProperty('--h', String(seed.hue));
  const initial = document.createElement('span');
  initial.className = 'cover-initial';
  initial.textContent = [...item.title][0] ?? '';
  const mark = document.createElement('span');
  mark.className = 'cover-mark';
  mark.textContent = item.series && item.episode ? `第${item.episode}話` : (item.genres[0] ?? '');
  cover.append(initial, mark);
  const meta = document.createElement('p');
  meta.className = 'meta';
  const date = document.createElement('time');
  date.textContent = item.dateLabel;
  meta.append(date);
  for (const genre of item.genres) {
    const span = document.createElement('span');
    span.textContent = genre;
    meta.append(span);
  }
  const minutes = document.createElement('span');
  minutes.textContent = `約${item.minutes}分`;
  meta.append(minutes);
  const good = document.createElement('span');
  good.className = 'good-count';
  good.dataset.goodFor = item.id;
  good.textContent = '👍 0';
  meta.append(good);
  const head = document.createElement('div');
  head.className = 'card-head';
  const heading = document.createElement('h2');
  const link = document.createElement('a');
  link.href = item.url;
  link.textContent = item.title;
  heading.append(link);
  head.append(heading);
  if (mode === 'favorite') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fav-button';
    button.dataset.favorite = item.id;
    head.append(button);
  }
  const summary = document.createElement('p');
  summary.className = 'summary';
  summary.textContent = item.description;
  article.append(cover, meta, head, summary);
  if (item.series && item.episode) {
    const series = document.createElement('p');
    series.className = 'series-label';
    series.textContent = `${item.series} 第${item.episode}話`;
    article.append(series);
  }
  li.append(article);
  return li;
}

let libraryCache: LibraryItem[] | null = null;

async function renderFavoritesPage(shelf = readShelf()): Promise<void> {
  const page = document.querySelector('[data-favorites-page]');
  if (!(page instanceof HTMLElement)) return;
  const favList = page.querySelector('[data-fav-list]');
  const seenList = page.querySelector('[data-seen-list]');
  const favEmpty = page.querySelector<HTMLElement>('[data-fav-empty]');
  const seenEmpty = page.querySelector<HTMLElement>('[data-seen-empty]');
  if (!(favList instanceof HTMLElement) || !(seenList instanceof HTMLElement)) return;
  try {
    libraryCache ??= await loadLibrary();
  } catch {
    if (favEmpty) {
      favEmpty.hidden = false;
      favEmpty.textContent = '作品の一覧を読み込めませんでした。ページを開き直してください。';
    }
    return;
  }
  const byId = new Map(libraryCache.map((item) => [item.id, item]));
  favList.replaceChildren();
  for (const id of shelf.favorites) {
    const item = byId.get(id);
    if (item) favList.append(card(item, 'favorite'));
  }
  if (favEmpty) favEmpty.hidden = favList.childElementCount > 0;
  const seenIds = Object.entries(shelf.seen)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
  seenList.replaceChildren();
  for (const id of seenIds) {
    const item = byId.get(id);
    if (item) seenList.append(card(item, 'seen'));
  }
  if (seenEmpty) seenEmpty.hidden = seenList.childElementCount > 0;
  paintCards(shelf);
  paintGoods();
}

async function renderContinue(shelf: Shelf): Promise<void> {
  const box = document.querySelector('[data-continue]');
  if (!(box instanceof HTMLElement)) return;
  const entry = resumeEntry(shelf);
  const link = box.querySelector('[data-continue-link]');
  const title = box.querySelector('[data-continue-title]');
  if (!entry || !(link instanceof HTMLAnchorElement) || !(title instanceof HTMLElement)) {
    box.hidden = true;
    return;
  }
  try {
    libraryCache ??= await loadLibrary();
  } catch {
    box.hidden = true;
    return;
  }
  const item = libraryCache.find((story) => story.id === entry.id);
  if (!item) {
    box.hidden = true;
    return;
  }
  link.href = item.url;
  title.textContent = item.title;
  box.hidden = false;
}

function articleRatio(article: HTMLElement): number {
  const start = window.scrollY + article.getBoundingClientRect().top;
  const height = article.offsetHeight - window.innerHeight;
  if (height <= 0) return 1;
  return Math.min(1, Math.max(0, (window.scrollY - start) / height));
}

function watchReading(article: HTMLElement): void {
  const id = article.dataset.readingId;
  if (!id || article.dataset.watching === '1') return;
  article.dataset.watching = '1';
  const bar = document.querySelector<HTMLElement>('[data-progress-bar]');
  const shelf = readShelf();
  const saved = shelf.progress[id];
  if (saved && saved.ratio > 0.02 && saved.ratio < 0.98) {
    requestAnimationFrame(() => {
      const start = window.scrollY + article.getBoundingClientRect().top;
      const height = article.offsetHeight - window.innerHeight;
      if (height > 0) window.scrollTo(0, start + saved.ratio * height);
    });
  }

  let frame = 0;
  const save = () => {
    frame = 0;
    const ratio = articleRatio(article);
    if (bar) bar.style.transform = `scaleX(${ratio})`;
    const next = readShelf();
    next.progress[id] = { ratio, at: Date.now() };
    if (ratio >= 0.35) next.seen[id] = Date.now();
    writeShelf(next);
    paintCards(next);
  };
  window.addEventListener(
    'scroll',
    () => {
      if (frame) return;
      frame = window.requestAnimationFrame(save);
    },
    { passive: true },
  );
  save();
}

let started = false;

export function resumeShelf(): void {
  const shelf = readShelf();
  paintCards(shelf);
  void renderContinue(shelf);
  void renderFavoritesPage(shelf);
  const article = document.querySelector<HTMLElement>('[data-reading-id]');
  if (article) watchReading(article);
}

export function mountShelf(): void {
  if (started) return;
  started = true;
  const shelf = readShelf();
  paintCards(shelf);
  void renderContinue(shelf);
  void renderFavoritesPage(shelf);
  document.addEventListener('yasuragi-user-stories', () => {
    libraryCache = null;
    resumeShelf();
  });

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('[data-favorite]');
    if (!button?.dataset.favorite) return;
    event.preventDefault();
    toggleFavorite(button.dataset.favorite);
  });

  const article = document.querySelector<HTMLElement>('[data-reading-id]');
  if (article) watchReading(article);
}
