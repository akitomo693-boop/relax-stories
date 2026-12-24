interface CommunityRoot extends HTMLElement {
  dataset: {
    supabaseUrl?: string;
    supabaseAnonKey?: string;
    turnstileSiteKey?: string;
    storyId?: string;
  };
}

interface ThreadRow {
  id: string;
  title: string;
  nickname: string;
  body: string;
  created_at: string;
  last_active_at: string;
  reply_count: number;
  good_count?: number;
  bad_count?: number;
}

interface MessageRow {
  id: string;
  nickname: string;
  body: string;
  created_at: string;
  thread_id?: string;
  good_count?: number;
  bad_count?: number;
  voteType?: VoteType;
}

type VoteType = 'story' | 'thread' | 'reply' | 'story_comment';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string;
      reset: (id: string) => void;
      getResponse: (id: string) => string;
    };
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readyConfig(root: CommunityRoot) {
  const url = (root.dataset.supabaseUrl ?? '').replace(/\/$/, '');
  const key = root.dataset.supabaseAnonKey ?? '';
  const siteKey = root.dataset.turnstileSiteKey ?? '';
  if (!url || !key || !siteKey) return null;
  return { url, key, siteKey };
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.valueOf())) return '';
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function addText(parent: HTMLElement, value: string) {
  const lines = value.split(/\n/);
  lines.forEach((line, index) => {
    if (index > 0) parent.append(document.createElement('br'));
    parent.append(document.createTextNode(line));
  });
}

let turnstilePromise: Promise<void> | null = null;

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!turnstilePromise) {
    turnstilePromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('turnstile'));
      document.head.append(script);
    });
  }
  return turnstilePromise;
}

function renderCaptcha(container: HTMLElement, siteKey: string): Promise<string> {
  return loadTurnstile().then(
    () =>
      new Promise((resolve, reject) => {
        const widget = window.turnstile?.render(container, {
          sitekey: siteKey,
          theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
          language: 'ja',
        });
        if (!widget) reject(new Error('turnstile'));
        else resolve(widget);
      }),
  );
}

async function readRows<T>(config: { url: string; key: string }, path: string): Promise<T[]> {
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

async function sendPost(
  config: { url: string; key: string },
  body: Record<string, string | number>,
): Promise<{ ok: true; id?: string; value?: number; good?: number; bad?: number } | { ok: false; error: string }> {
  const response = await fetch(`${config.url}/functions/v1/community-post`, {
    method: 'POST',
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (result && typeof result.error === 'string') return { ok: false, error: result.error };
  if (!response.ok || !result?.ok) return { ok: false, error: '送信できませんでした。' };
  return { ok: true, id: result.id, value: result.value, good: result.good, bad: result.bad };
}

const VISITOR_KEY = 'yasuragi-visitor';
const VOTE_KEY = 'yasuragi-votes';
let memoryVisitor = '';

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

function voteStorageKey(type: VoteType, id: string): string {
  return `${type}:${id}`;
}

function rememberedVote(type: VoteType, id: string): number {
  try {
    const map = JSON.parse(localStorage.getItem(VOTE_KEY) || '{}') as Record<string, unknown>;
    const value = map[voteStorageKey(type, id)];
    return value === 1 || value === -1 ? value : 0;
  } catch {
    return 0;
  }
}

function rememberVote(type: VoteType, id: string, value: number) {
  try {
    const map = JSON.parse(localStorage.getItem(VOTE_KEY) || '{}') as Record<string, number>;
    const key = voteStorageKey(type, id);
    if (value === 0) delete map[key];
    else map[key] = value;
    localStorage.setItem(VOTE_KEY, JSON.stringify(map));
  } catch {
    /* ブラウザが保存を拒んでも、投票自体は送れます。 */
  }
}

function ratingBar(
  config: { url: string; key: string },
  type: VoteType,
  id: string,
  good: number,
  bad: number,
) {
  const bar = el('div', 'rating');
  const goodButton = el('button', 'rating-good');
  const badButton = el('button', 'rating-bad');
  goodButton.type = 'button';
  badButton.type = 'button';
  const status = el('span', 'rating-status');
  status.setAttribute('role', 'status');
  let current = rememberedVote(type, id);

  const paint = (nextGood: number, nextBad: number, mine: number) => {
    current = mine;
    goodButton.textContent = `グッド ${nextGood}`;
    badButton.textContent = `バッド ${nextBad}`;
    goodButton.setAttribute('aria-pressed', mine === 1 ? 'true' : 'false');
    badButton.setAttribute('aria-pressed', mine === -1 ? 'true' : 'false');
    goodButton.setAttribute('aria-label', `グッド、${nextGood}票`);
    badButton.setAttribute('aria-label', `バッド、${nextBad}票`);
  };
  paint(good, bad, current);

  const vote = (choice: 1 | -1) => {
    const next = current === choice ? 0 : choice;
    goodButton.disabled = true;
    badButton.disabled = true;
    status.textContent = '';
    void sendPost(config, {
      kind: 'vote',
      targetType: type,
      targetId: id,
      visitorId: visitorId(),
      value: next,
    }).then((result) => {
      if (!result.ok) {
        status.textContent = result.error;
        return;
      }
      rememberVote(type, id, result.value ?? next);
      paint(result.good ?? good, result.bad ?? bad, result.value ?? next);
    }).finally(() => {
      goodButton.disabled = false;
      badButton.disabled = false;
    });
  };
  goodButton.addEventListener('click', () => vote(1));
  badButton.addEventListener('click', () => vote(-1));
  bar.append(goodButton, badButton, status);
  return bar;
}

function field(labelText: string, control: HTMLInputElement | HTMLTextAreaElement) {
  const label = el('label', 'talk-label');
  label.append(el('span', undefined, labelText), control);
  return label;
}

function textInput(name: string, max: number, placeholder: string) {
  const input = el('input');
  input.name = name;
  input.maxLength = max;
  input.required = true;
  input.placeholder = placeholder;
  input.autocomplete = 'nickname';
  return input;
}

function bodyInput() {
  const area = el('textarea');
  area.name = 'body';
  area.maxLength = 2000;
  area.required = true;
  area.rows = 5;
  area.placeholder = '本文';
  return area;
}

function mountForm(
  parent: HTMLElement,
  config: { url: string; key: string; siteKey: string },
  options: {
    title?: boolean;
    submitLabel: string;
    onSubmit: (values: { nickname: string; body: string; title?: string; token: string }) => Promise<string | null>;
  },
) {
  const form = el('form', 'talk-form');
  const titleInput = options.title ? textInput('title', 40, 'スレッドのタイトル') : null;
  if (titleInput) {
    titleInput.autocomplete = 'off';
    form.append(field('タイトル', titleInput));
  }
  const nickname = textInput('nickname', 20, 'ななし');
  form.append(field('名前', nickname));
  form.append(field('本文', bodyInput()));
  const captcha = el('div', 'talk-captcha');
  form.append(captcha);
  const status = el('p', 'talk-status');
  status.setAttribute('role', 'status');
  const button = el('button', 'talk-submit', options.submitLabel);
  button.type = 'submit';
  form.append(status, button);
  parent.append(form);

  let widgetId = '';
  void renderCaptcha(captcha, config.siteKey)
    .then((id) => {
      widgetId = id;
    })
    .catch(() => {
      status.textContent = '確認の読み込みに失敗しました。';
    });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const token = widgetId && window.turnstile ? window.turnstile.getResponse(widgetId) : '';
    if (!token) {
      status.textContent = '「私はロボットではありません」の確認を終えてください。';
      return;
    }
    const data = new FormData(form);
    button.disabled = true;
    status.textContent = '送信しています…';
    void options
      .onSubmit({
        nickname: String(data.get('nickname') ?? ''),
        body: String(data.get('body') ?? ''),
        title: titleInput ? String(data.get('title') ?? '') : undefined,
        token,
      })
      .then((error) => {
        status.textContent = error ?? '書き込みました。';
        if (!error) {
          form.reset();
          if (widgetId && window.turnstile) window.turnstile.reset(widgetId);
        }
      })
      .finally(() => {
        button.disabled = false;
      });
  });
}

function postHref(hash: string) {
  const next = new URL(window.location.href);
  next.hash = hash;
  return `${next.pathname}${next.search}${next.hash}`;
}

function postAnchor(hash: string, className: string, text: string, label?: string) {
  const link = el('a', className, text);
  link.href = postHref(hash);
  if (label) link.setAttribute('aria-label', label);
  link.addEventListener('click', (event) => {
    event.preventDefault();
    const next = new URL(window.location.href);
    next.hash = hash;
    history.replaceState({}, '', next);
    document.getElementById(hash)?.scrollIntoView({ block: 'start' });
  });
  return link;
}

function fillPost(
  config: { url: string; key: string },
  item: HTMLElement,
  row: MessageRow,
  mark: { opener: true } | { number: number; reply?: boolean },
) {
  const meta = el('p', 'talk-meta');
  if ('opener' in mark) {
    item.id = 'op';
    item.setAttribute('aria-label', 'スレ主の書き込み');
    meta.append(postAnchor('op', 'talk-opener', 'スレ主'));
  } else {
    const number = mark.number;
    item.id = String(number);
    if (item instanceof HTMLLIElement) item.value = number;
    const spoken = mark.reply ? `返信 ${number}` : `感想 ${number}`;
    meta.append(postAnchor(String(number), 'talk-number', String(number), spoken));
  }
  meta.append(
    el('span', 'talk-name', row.nickname),
    el('time', undefined, formatWhen(row.created_at)),
  );
  const body = el('p', 'talk-body');
  addText(body, row.body);
  item.append(meta, body);
  if (row.voteType) {
    item.append(ratingBar(config, row.voteType, row.id, row.good_count ?? 0, row.bad_count ?? 0));
  }
  return item;
}

function messageList(
  config: { url: string; key: string },
  rows: MessageRow[],
  startAt = 1,
) {
  const list = el('ol', 'talk-posts');
  if (startAt !== 1) list.start = startAt;
  rows.forEach((row, index) => {
    const item = el('li', 'talk-post');
    list.append(fillPost(config, item, row, { number: startAt + index }));
  });
  return list;
}

function threadPosts(
  config: { url: string; key: string },
  opener: MessageRow,
  replies: MessageRow[],
) {
  const wrap = el('div', 'talk-thread');
  const head = el('div', 'talk-posts');
  head.append(fillPost(config, el('article', 'talk-post'), opener, { opener: true }));
  wrap.append(head);
  if (replies.length > 0) {
    const list = el('ol', 'talk-posts');
    list.setAttribute('aria-label', '返信');
    replies.forEach((row, index) => {
      const item = el('li', 'talk-post');
      list.append(fillPost(config, item, row, { number: index + 1, reply: true }));
    });
    wrap.append(list);
  }
  return wrap;
}

function scrollToPostHash() {
  const hash = decodeURIComponent(window.location.hash.replace(/^#/, ''));
  if (!hash) return;
  document.getElementById(hash)?.scrollIntoView({ block: 'start' });
}

function mountBoard(root: CommunityRoot) {
  const config = readyConfig(root);
  if (!config) return;
  let threadOrder: 'active' | 'rating' = 'active';

  const showList = async () => {
    root.replaceChildren();
    root.append(el('h1', 'page-title', '掲示板'));
    root.append(
      el('p', 'page-intro', 'スレッドを立てて、返信できます。名前はニックネームだけで大丈夫です。'),
    );
    const status = el('p', 'talk-status', '読み込んでいます…');
    root.append(status);
    try {
      const threads = await readRows<ThreadRow>(
        config,
        'threads_public?select=id,title,nickname,created_at,last_active_at,reply_count,good_count,bad_count&order=last_active_at.desc&limit=50',
      );
      if (threadOrder === 'rating') {
        threads.sort((a, b) => {
          const score = (b.good_count ?? 0) - (b.bad_count ?? 0) - ((a.good_count ?? 0) - (a.bad_count ?? 0));
          if (score !== 0) return score;
          return b.last_active_at.localeCompare(a.last_active_at);
        });
      }
      status.remove();
      const sortBar = el('div', 'sort-bar');
      for (const [mode, label] of [['active', '更新順'], ['rating', '評価順']] as const) {
        const button = el('button', 'sort-button', label);
        button.type = 'button';
        button.setAttribute('aria-pressed', threadOrder === mode ? 'true' : 'false');
        button.addEventListener('click', () => {
          threadOrder = mode;
          void showList();
        });
        sortBar.append(button);
      }
      root.append(sortBar);
      if (threads.length === 0) {
        root.append(el('p', 'empty', 'まだスレッドがありません。'));
      } else {
        const list = el('ul', 'thread-list');
        for (const thread of threads) {
          const item = el('li');
          const link = el('a', 'thread-link');
          link.href = `?thread=${encodeURIComponent(thread.id)}`;
          link.append(el('span', 'thread-title', thread.title));
          const meta = el('span', 'thread-meta');
          meta.textContent = `${thread.nickname} ・ レス ${thread.reply_count} ・ ${formatWhen(thread.last_active_at)}`;
          link.append(meta);
          item.append(link);
          item.append(ratingBar(config, 'thread', thread.id, thread.good_count ?? 0, thread.bad_count ?? 0));
          link.addEventListener('click', (event) => {
            event.preventDefault();
            const next = new URL(window.location.href);
            next.searchParams.set('thread', thread.id);
            history.pushState({}, '', next);
            void showThread(thread.id);
          });
          list.append(item);
        }
        root.append(list);
      }
    } catch {
      status.textContent = 'スレッドを読み込めませんでした。';
    }

    const opener = el('button', 'talk-submit', '新しいスレッド');
    opener.type = 'button';
    const slot = el('div');
    opener.addEventListener('click', () => {
      opener.hidden = true;
      mountForm(slot, config, {
        title: true,
        submitLabel: 'スレッドを立てる',
        onSubmit: async (values) => {
          const result = await sendPost(config, {
            kind: 'thread',
            nickname: values.nickname,
            title: values.title ?? '',
            body: values.body,
            turnstileToken: values.token,
          });
          if (!result.ok) return result.error;
          if (result.id) {
            const next = new URL(window.location.href);
            next.searchParams.set('thread', result.id);
            history.pushState({}, '', next);
            void showThread(result.id);
          } else {
            void showList();
          }
          return null;
        },
      });
    });
    root.append(opener, slot);
  };

  const showThread = async (id: string) => {
    if (!UUID.test(id)) {
      history.replaceState({}, '', window.location.pathname);
      await showList();
      return;
    }
    root.replaceChildren();
    const back = el('a', 'back-link', 'スレッド一覧へ');
    back.href = window.location.pathname;
    back.addEventListener('click', (event) => {
      event.preventDefault();
      history.pushState({}, '', window.location.pathname);
      void showList();
    });
    root.append(back);
    const status = el('p', 'talk-status', '読み込んでいます…');
    root.append(status);
    try {
      const threads = await readRows<ThreadRow>(
        config,
        `threads_public?id=eq.${id}&select=id,title,nickname,body,created_at,good_count,bad_count&limit=1`,
      );
      const thread = threads[0];
      if (!thread) {
        status.textContent = 'スレッドが見つかりません。';
        return;
      }
      const replies = await readRows<MessageRow>(
        config,
        `replies_public?thread_id=eq.${id}&select=id,nickname,body,created_at,good_count,bad_count&order=created_at.asc&limit=200`,
      );
      status.remove();
      root.append(el('h1', 'page-title', thread.title));
      root.append(
        threadPosts(
          config,
          {
            id: thread.id,
            nickname: thread.nickname,
            body: thread.body,
            created_at: thread.created_at,
            voteType: 'thread',
            good_count: thread.good_count,
            bad_count: thread.bad_count,
          },
          replies.map((reply) => ({ ...reply, voteType: 'reply' as const })),
        ),
      );
      scrollToPostHash();
      root.append(el('h2', 'talk-reply-heading', '返信する'));
      mountForm(root, config, {
        submitLabel: '返信する',
        onSubmit: async (values) => {
          const result = await sendPost(config, {
            kind: 'reply',
            threadId: id,
            nickname: values.nickname,
            body: values.body,
            turnstileToken: values.token,
          });
          if (!result.ok) return result.error;
          await showThread(id);
          return null;
        },
      });
    } catch {
      status.textContent = 'スレッドを読み込めませんでした。';
    }
  };

  const route = () => {
    const id = new URL(window.location.href).searchParams.get('thread');
    if (id) void showThread(id);
    else void showList();
  };
  window.addEventListener('popstate', route);
  route();
}

function mountStory(root: CommunityRoot) {
  const config = readyConfig(root);
  const storyId = root.dataset.storyId ?? '';
  const mount = root.querySelector('.community-mount');
  if (!config || !storyId || !(mount instanceof HTMLElement)) return;

  const load = async () => {
    mount.replaceChildren();
    const status = el('p', 'talk-status', '読み込んでいます…');
    mount.append(status);
    try {
      const rows = await readRows<MessageRow>(
        config,
        `story_comments_public?story_id=eq.${encodeURIComponent(storyId)}&select=id,nickname,body,created_at,good_count,bad_count&order=created_at.asc&limit=200`,
      );
      status.remove();
      if (rows.length === 0) mount.append(el('p', 'empty', 'まだ感想がありません。'));
      else mount.append(messageList(config, rows.map((row) => ({ ...row, voteType: 'story_comment' as const }))));
      mountForm(mount, config, {
        submitLabel: '感想を書く',
        onSubmit: async (values) => {
          const result = await sendPost(config, {
            kind: 'story',
            storyId,
            nickname: values.nickname,
            body: values.body,
            turnstileToken: values.token,
          });
          if (!result.ok) return result.error;
          await load();
          return null;
        },
      });
    } catch {
      status.textContent = '感想を読み込めませんでした。';
    }
  };
  void load();
}

function mountLooseRatings() {
  document.querySelectorAll<HTMLElement>('[data-rating-slot]').forEach((slot) => {
    if (slot.dataset.ready === '1') return;
    const host = slot.closest<CommunityRoot>('[data-supabase-url]');
    const config = host ? readyConfig(host) : null;
    const type = slot.dataset.ratingType;
    const id = slot.dataset.ratingId;
    if (!config || (type !== 'story' && type !== 'thread' && type !== 'reply' && type !== 'story_comment') || !id) {
      return;
    }
    slot.dataset.ready = '1';
    slot.replaceChildren(el('span', 'rating-status', '評価を読み込んでいます…'));
    const path = `vote_counts_public?target_type=eq.${type}&target_id=eq.${encodeURIComponent(id)}&select=good_count,bad_count&limit=1`;
    void readRows<{ good_count: number; bad_count: number }>(config, path)
      .then((rows) => {
        slot.replaceChildren(ratingBar(config, type, id, rows[0]?.good_count ?? 0, rows[0]?.bad_count ?? 0));
      })
      .catch(() => {
        slot.textContent = '評価を読み込めませんでした。';
      });
  });
}

function mountStorySort() {
  document.querySelectorAll<HTMLElement>('[data-story-sort]').forEach((bar) => {
    if (bar.dataset.ready === '1') return;
    const host = bar.closest<CommunityRoot>('[data-supabase-url]');
    const config = host ? readyConfig(host) : null;
    const list = host?.querySelector<HTMLElement>('.story-list');
    if (!config || !list) return;
    bar.dataset.ready = '1';
    const cards = [...list.querySelectorAll<HTMLElement>('[data-story-id]')];
    const ids = cards.map((card) => card.dataset.storyId).filter((id): id is string => Boolean(id));
    if (ids.length === 0) return;
    void readRows<{ target_id: string; good_count: number; bad_count: number }>(
      config,
      `vote_counts_public?target_type=eq.story&target_id=in.(${ids.join(',')})&select=target_id,good_count,bad_count`,
    ).then((rows) => {
      const scores = new Map(rows.map((row) => [row.target_id, row]));
      for (const card of cards) {
        const score = scores.get(card.dataset.storyId ?? '');
        card.dataset.good = String(score?.good_count ?? 0);
        card.dataset.bad = String(score?.bad_count ?? 0);
        const slot = card.querySelector('.rating-slot');
        if (slot) {
          slot.replaceChildren(
            ratingBar(config, 'story', card.dataset.storyId ?? '', score?.good_count ?? 0, score?.bad_count ?? 0),
          );
          slot.setAttribute('data-ready', '1');
        }
      }
    }).catch(() => {
      /* 件数がないときは、並びは新しい順のままです。 */
    });

    const apply = (mode: 'new' | 'rating') => {
      bar.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
        button.setAttribute('aria-pressed', button.dataset.sort === mode ? 'true' : 'false');
      });
      const ordered = [...cards];
      if (mode === 'rating') {
        ordered.sort((a, b) => {
          const scoreA = Number(a.dataset.good ?? 0) - Number(a.dataset.bad ?? 0);
          const scoreB = Number(b.dataset.good ?? 0) - Number(b.dataset.bad ?? 0);
          return scoreB - scoreA;
        });
      }
      for (const card of ordered) list.append(card);
    };
    bar.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
      button.addEventListener('click', () => {
        const mode = button.dataset.sort === 'rating' ? 'rating' : 'new';
        apply(mode);
      });
    });
  });
}

let communityStarted = false;

export function mountCommunity() {
  if (communityStarted) return;
  communityStarted = true;
  document.querySelectorAll<CommunityRoot>('[data-community-board]').forEach(mountBoard);
  document.querySelectorAll<CommunityRoot>('[data-community-story]').forEach(mountStory);
  mountStorySort();
  mountLooseRatings();
}
