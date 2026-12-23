/**
 * 作品のグッドです。
 *
 * Supabase を入れる前は、このブラウザの localStorage だけを使います。
 * 数は、ここで押した分（0 か 1）です。架空の数は足しません。
 * 人気順は総数、ピックアップは直近1日（24時間）です。
 *
 * Supabase をオンにしたあとは、既存の投票（votes の value = 1）を使います。
 * 総数は good_count、直近1日（24時間）は good_count_24h です。
 */

const VISITOR_KEY = 'yasuragi-visitor';
const VOTE_KEY = 'yasuragi-votes';
const GOODS_KEY = 'yasuragi-goods';
const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface ServerCount {
  good: number;
  day: number;
}

type ShelfMode = 'new' | 'popular' | 'pickup' | 'series';

let memoryVisitor = '';
let serverReady = false;
let loadToken = 0;
const serverCounts = new Map<string, ServerCount>();
let shelfMode: ShelfMode = 'new';

function visitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing && UUID.test(existing)) return existing;
    const created = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    if (!memoryVisitor) memoryVisitor = crypto.randomUUID();
    return memoryVisitor;
  }
}

function readMap(key: string): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '{}') as Record<string, unknown>;
    const map: Record<string, number> = {};
    for (const [name, value] of Object.entries(parsed)) {
      if (typeof value === 'number' && Number.isFinite(value)) map[name] = value;
    }
    return map;
  } catch {
    return {};
  }
}

function writeMap(key: string, map: Record<string, number>): void {
  localStorage.setItem(key, JSON.stringify(map));
}

function communityVote(id: string): number {
  const value = readMap(VOTE_KEY)[`story:${id}`];
  return value === 1 || value === -1 ? value : 0;
}

function syncVoteMemory(id: string, value: 0 | 1): void {
  const map = readMap(VOTE_KEY);
  const key = `story:${id}`;
  if (value === 0) delete map[key];
  else map[key] = 1;
  writeMap(VOTE_KEY, map);
}

function serverConfig(): { url: string; key: string } | null {
  const url = document.body.dataset.goodsUrl?.replace(/\/$/, '') ?? '';
  const key = document.body.dataset.goodsKey ?? '';
  if (!url || key.length < 10) return null;
  return { url, key };
}

function countsFor(id: string, now = Date.now()): { total: number; day: number; on: boolean } {
  const at = readMap(GOODS_KEY)[id];
  const localOn = typeof at === 'number';
  const remembered = communityVote(id) === 1;
  if (serverReady) {
    const remote = serverCounts.get(id) ?? { good: 0, day: 0 };
    return { total: remote.good, day: remote.day, on: localOn || remembered };
  }
  const on = localOn || remembered;
  const recent = localOn && now - at <= DAY_MS && now - at >= 0;
  return { total: on ? 1 : 0, day: recent ? 1 : 0, on };
}

export function paintGoods(): void {
  const seen = new Set<string>();
  document.querySelectorAll<HTMLElement>('[data-story-id], [data-good-button], [data-good-for]').forEach((el) => {
    const id = el.dataset.storyId || el.dataset.goodButton || el.dataset.goodFor;
    if (id) seen.add(id);
  });

  for (const id of seen) {
    const counts = countsFor(id);
    document.querySelectorAll<HTMLElement>(`[data-story-id="${CSS.escape(id)}"]`).forEach((card) => {
      card.dataset.good = String(counts.total);
      card.dataset.goodDay = String(counts.day);
    });
    document.querySelectorAll<HTMLElement>(`[data-good-for="${CSS.escape(id)}"]`).forEach((el) => {
      el.textContent = el.closest('[data-good-button]') ? String(counts.total) : `👍 ${counts.total}`;
    });
    document.querySelectorAll<HTMLButtonElement>(`[data-good-button="${CSS.escape(id)}"]`).forEach((button) => {
      button.setAttribute('aria-pressed', counts.on ? 'true' : 'false');
      button.setAttribute('aria-label', counts.on ? `グッドを取り消す、${counts.total}` : `グッド、${counts.total}`);
    });
  }
}

function announce(): void {
  paintGoods();
  applyShelf();
  applyCatalog();
  document.dispatchEvent(new Event('yasuragi-goods'));
}

function setStatus(message: string): void {
  document.querySelectorAll<HTMLElement>('[data-good-status]').forEach((el) => {
    el.textContent = message;
  });
}

async function readCounts(config: { url: string; key: string }): Promise<{ target_id: string; good_count: number; good_count_24h: number }[]> {
  const response = await fetch(
    `${config.url}/rest/v1/vote_counts_public?target_type=eq.story&select=target_id,good_count,good_count_24h`,
    { headers: { apikey: config.key, Authorization: `Bearer ${config.key}` } },
  );
  if (!response.ok) throw new Error('counts');
  const rows = await response.json();
  return Array.isArray(rows) ? rows : [];
}

async function loadServer(): Promise<void> {
  const config = serverConfig();
  if (!config) return;
  const token = ++loadToken;
  try {
    const rows = await readCounts(config);
    if (token !== loadToken) return;
    serverCounts.clear();
    for (const row of rows) {
      if (!row || typeof row.target_id !== 'string') continue;
      serverCounts.set(row.target_id, {
        good: row.good_count ?? 0,
        day: row.good_count_24h ?? 0,
      });
    }
    serverReady = true;
    announce();
  } catch {
    /* 読めないあいだは、このブラウザのグッドだけで並べます。 */
  }
}

async function sendVote(config: { url: string; key: string }, id: string, value: 0 | 1) {
  const response = await fetch(`${config.url}/functions/v1/community-post`, {
    method: 'POST',
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      kind: 'vote',
      targetType: 'story',
      targetId: id,
      visitorId: visitorId(),
      value,
    }),
  });
  const result = await response.json().catch(() => null);
  if (result && typeof result.error === 'string') return { ok: false as const, error: result.error };
  if (!response.ok || !result?.ok) return { ok: false as const, error: '送信できませんでした。' };
  return {
    ok: true as const,
    value: result.value === 1 ? 1 : 0,
    good: Number(result.good ?? 0),
    day: Number(result.good24h ?? 0),
  };
}

async function toggleGood(id: string): Promise<void> {
  const before = readMap(GOODS_KEY);
  const wasOn = typeof before[id] === 'number' || communityVote(id) === 1;
  const nextValue: 0 | 1 = wasOn ? 0 : 1;
  const goods = { ...before };
  if (nextValue === 1) goods[id] = Date.now();
  else delete goods[id];
  writeMap(GOODS_KEY, goods);
  syncVoteMemory(id, nextValue);

  const remote = serverCounts.get(id);
  if (serverReady && remote) {
    const wasRecent = typeof before[id] === 'number' && Date.now() - before[id] <= DAY_MS;
    serverCounts.set(id, {
      good: Math.max(0, remote.good + (nextValue === 1 ? 1 : -1)),
      day: Math.max(0, remote.day + (nextValue === 1 ? 1 : wasRecent ? -1 : 0)),
    });
  }
  setStatus('');
  announce();

  const config = serverConfig();
  if (!config) return;
  loadToken += 1;

  const buttons = document.querySelectorAll<HTMLButtonElement>(`[data-good-button="${CSS.escape(id)}"]`);
  buttons.forEach((button) => {
    button.disabled = true;
  });
  const result = await sendVote(config, id, nextValue);
  buttons.forEach((button) => {
    button.disabled = false;
  });
  if (!result.ok) {
    writeMap(GOODS_KEY, before);
    syncVoteMemory(id, wasOn ? 1 : 0);
    if (remote) serverCounts.set(id, remote);
    setStatus(result.error);
    announce();
    return;
  }
  serverReady = true;
  serverCounts.set(id, { good: result.good, day: result.day });
  const saved = readMap(GOODS_KEY);
  if (result.value === 1) saved[id] = saved[id] ?? Date.now();
  else delete saved[id];
  writeMap(GOODS_KEY, saved);
  syncVoteMemory(id, result.value);
  announce();
  void loadServer();
}

type RankMode = 'new' | 'popular' | 'pickup';

function compareCards(a: HTMLElement, b: HTMLElement, aIndex: number, bIndex: number, mode: RankMode): number {
  if (mode === 'popular' || mode === 'pickup') {
    const key = mode === 'pickup' ? 'goodDay' : 'good';
    const delta = Number(b.dataset[key] ?? 0) - Number(a.dataset[key] ?? 0);
    if (delta !== 0) return delta;
  }
  const stamp = Number(b.dataset.stamp ?? 0) - Number(a.dataset.stamp ?? 0);
  if (stamp !== 0) return stamp;
  return aIndex - bIndex;
}

function sortCards(list: HTMLElement, mode: RankMode): void {
  const items = [...list.querySelectorAll<HTMLElement>(':scope > li')].map((el, index) => ({ el, index }));
  items.sort((a, b) => compareCards(a.el, b.el, a.index, b.index, mode));
  for (const item of items) list.append(item.el);
}

const CATALOG_LIMIT = 5;
const PICKUP_FALLBACK = 3;
type CatalogMode = 'popular' | 'pickup' | 'series';
let catalogMode: CatalogMode = 'popular';

function paintRankList(list: HTMLElement, mode: 'popular' | 'pickup'): void {
  const items = [...list.querySelectorAll<HTMLElement>(':scope > li')].map((el, index) => ({ el, index }));
  items.sort((a, b) => compareCards(a.el, b.el, a.index, b.index, mode));
  const matched = items.filter((item) => item.el.dataset.filterMatch !== 'false');
  const note = list.parentElement?.querySelector<HTMLElement>('[data-pickup-note]');
  const empty = list.parentElement?.querySelector<HTMLElement>('[data-rank-empty]');
  const ranked = mode === 'pickup' ? matched.filter((item) => Number(item.el.dataset.goodDay ?? 0) > 0) : matched;
  const fallback = mode === 'pickup' && ranked.length === 0 && matched.length > 0;
  const visible = fallback ? matched.slice(0, PICKUP_FALLBACK) : ranked.slice(0, CATALOG_LIMIT);
  const shown = new Set(visible.map((item) => item.el));
  if (note) note.hidden = !fallback;
  if (empty) empty.hidden = matched.length > 0;
  list.hidden = matched.length === 0;
  for (const item of items) {
    const count = item.el.querySelector('[data-rank-count]');
    if (count) {
      if (fallback) count.textContent = '新しい';
      else count.textContent = `👍 ${item.el.dataset[mode === 'pickup' ? 'goodDay' : 'good'] ?? 0}`;
    }
    item.el.hidden = !shown.has(item.el);
    list.append(item.el);
  }
}

function applyCatalog(): void {
  const root = document.querySelector('[data-catalog-highlight]');
  if (!(root instanceof HTMLElement)) return;
  const popularList = root.querySelector<HTMLElement>('[data-rank-list="popular"]');
  const pickupList = root.querySelector<HTMLElement>('[data-rank-list="pickup"]');
  if (popularList) paintRankList(popularList, 'popular');
  if (pickupList) paintRankList(pickupList, 'pickup');
  root.querySelectorAll<HTMLElement>('[data-catalog-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.catalogPanel !== catalogMode;
  });
  root.querySelectorAll<HTMLButtonElement>('[data-catalog]').forEach((tab) => {
    const on = tab.dataset.catalog === catalogMode;
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
    tab.tabIndex = on ? 0 : -1;
  });
}

function selectCatalog(mode: string): void {
  if (mode !== 'popular' && mode !== 'pickup' && mode !== 'series') return;
  catalogMode = mode;
  applyCatalog();
}

function applyShelf(): void {
  const root = document.querySelector('[data-home-shelf]');
  if (!(root instanceof HTMLElement)) return;
  const stories = root.querySelector('#shelf-stories');
  const series = root.querySelector('#shelf-series');
  const note = root.querySelector('[data-shelf-note]');
  const list = stories?.querySelector('.story-list');
  if (list instanceof HTMLElement && shelfMode !== 'series') sortCards(list, shelfMode);
  if (stories instanceof HTMLElement) stories.hidden = shelfMode === 'series';
  if (series instanceof HTMLElement) series.hidden = shelfMode !== 'series';
  if (note instanceof HTMLElement) note.hidden = shelfMode !== 'pickup';
  root.querySelectorAll<HTMLButtonElement>('[data-shelf]').forEach((tab) => {
    const on = tab.dataset.shelf === shelfMode;
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
    tab.tabIndex = on ? 0 : -1;
    if (on && stories instanceof HTMLElement && shelfMode !== 'series') {
      stories.setAttribute('aria-labelledby', tab.id);
    }
    if (on && series instanceof HTMLElement && shelfMode === 'series') {
      series.setAttribute('aria-labelledby', tab.id);
    }
  });
}

function selectShelf(mode: string): void {
  if (mode !== 'new' && mode !== 'popular' && mode !== 'pickup' && mode !== 'series') return;
  shelfMode = mode;
  applyShelf();
}

let started = false;

export function mountGoods(): void {
  if (started) return;
  started = true;
  paintGoods();
  applyShelf();
  applyCatalog();
  void loadServer();

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const good = target.closest<HTMLButtonElement>('[data-good-button]');
    if (good?.dataset.goodButton) {
      event.preventDefault();
      void toggleGood(good.dataset.goodButton);
      return;
    }
    const tab = target.closest<HTMLButtonElement>('[data-shelf]');
    if (tab?.dataset.shelf) selectShelf(tab.dataset.shelf);
    const catalog = target.closest<HTMLButtonElement>('[data-catalog]');
    if (catalog?.dataset.catalog) selectCatalog(catalog.dataset.catalog);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || (!target.dataset.shelf && !target.dataset.catalog)) return;
    const homeTabs = [...document.querySelectorAll<HTMLButtonElement>('[data-home-shelf] [data-shelf]')];
    const catalogTabs = [...document.querySelectorAll<HTMLButtonElement>('[data-catalog-highlight] [data-catalog]')];
    const tabs = target.dataset.shelf ? homeTabs : target.dataset.catalog ? catalogTabs : [];
    const index = tabs.indexOf(target);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === 'ArrowRight' ? index + 1 : index - 1;
    const tab = tabs[(next + tabs.length) % tabs.length];
    tab.focus();
    if (tab.dataset.shelf) selectShelf(tab.dataset.shelf);
    if (tab.dataset.catalog) selectCatalog(tab.dataset.catalog);
  });

  document.addEventListener('yasuragi-filter', () => applyCatalog());
  document.addEventListener('yasuragi-user-stories', () => announce());
  window.addEventListener('pageshow', () => announce());
  window.addEventListener('storage', (event) => {
    if (event.key === GOODS_KEY || event.key === VOTE_KEY) announce();
  });
}
