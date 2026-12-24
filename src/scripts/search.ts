import { loadUserStories, userStorySearchItem } from './user-stories';

interface SearchItem {
  title: string;
  description: string;
  genre: string;
  tags: string[];
  body: string;
  url: string;
  haystack?: string;
}

export function mountSearch(indexUrl: string): void {
  const input = document.querySelector('#site-search');
  const list = document.querySelector('#search-results');
  if (!(input instanceof HTMLInputElement) || !(list instanceof HTMLUListElement)) return;

  const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase('ja');
  let records: SearchItem[] | null = null;
  let request: Promise<SearchItem[]> | null = null;

  const withHaystack = (item: SearchItem): SearchItem => ({
    ...item,
    haystack: normalize([item.title, item.description, item.genre, item.tags.join(' '), item.body].join('\n')),
  });

  const load = () => {
    if (!request) {
      request = fetch(indexUrl)
        .then((response) => {
          if (!response.ok) throw new Error('search index');
          return response.json() as Promise<SearchItem[]>;
        })
        .then(async (items) => {
          const merged = [...items];
          try {
            const stories = await loadUserStories({ withBody: true });
            const known = new Set(merged.map((item) => item.url));
            for (const story of stories) {
              const next = userStorySearchItem(story);
              if (!known.has(next.url)) merged.push(next);
            }
          } catch {
            /* 投稿作品が読めなくても、収録作品は検索できます。 */
          }
          records = merged.map(withHaystack);
          return records;
        });
    }
    return request;
  };

  const hide = () => {
    list.hidden = true;
    list.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
  };

  const showMessage = (message: string) => {
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    const item = document.createElement('li');
    item.className = 'search-empty';
    item.textContent = message;
    list.replaceChildren(item);
  };

  const suggest = (items: SearchItem[]) => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const tag of item.tags) counts.set(`tag:${tag}`, (counts.get(`tag:${tag}`) ?? 0) + 1);
      for (const genre of String(item.genre ?? '').split(' · ').filter(Boolean)) {
        counts.set(`genre:${genre}`, (counts.get(`genre:${genre}`) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([key]) => {
        const [kind, label] = key.split(':');
        const folder = kind === 'genre' ? 'genres' : 'tags';
        return {
          label,
          href: `${indexUrl.replace(/search-index\.json$/, '')}${folder}/${encodeURIComponent(label)}/`,
        };
      });
  };

  const showResults = (items: SearchItem[], all: SearchItem[]) => {
    list.replaceChildren();
    if (items.length === 0) {
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      const note = document.createElement('li');
      note.className = 'search-empty';
      note.textContent = '見つかりませんでした。タグやジャンルから探せます。';
      list.append(note);
      for (const hint of suggest(all)) {
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.href = hint.href;
        link.textContent = hint.label;
        li.append(link);
        list.append(li);
      }
      return;
    }
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    for (const item of items) {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = item.url;
      link.dataset.hit = 'true';
      const title = document.createElement('span');
      title.className = 'hit-title';
      title.textContent = item.title;
      const meta = document.createElement('span');
      meta.className = 'hit-meta';
      meta.textContent = [item.genre, item.description].filter(Boolean).join(' · ');
      link.append(title, meta);
      li.append(link);
      list.append(li);
    }
  };

  const search = async () => {
    const query = input.value.trim();
    if (!query) {
      hide();
      return;
    }
    try {
      const items = await load();
      const terms = normalize(query).split(/\s+/).filter(Boolean);
      const matched = items
        .filter((item) => terms.every((term) => item.haystack?.includes(term)))
        .slice(0, 8);
      showResults(matched, items);
    } catch {
      showMessage('検索データを読み込めませんでした');
    }
  };

  input.addEventListener('input', () => {
    void search();
  });
  input.addEventListener('focus', () => {
    if (input.value.trim()) void search();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      input.value = '';
      hide();
    }
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      void (async () => {
        await search();
        const first = list.querySelector('a[data-hit]');
        if (first instanceof HTMLAnchorElement) window.location.href = first.href;
      })();
    }
  });
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Node) || !input.form?.contains(event.target)) hide();
  });
  input.form?.addEventListener('submit', (event) => event.preventDefault());
}
