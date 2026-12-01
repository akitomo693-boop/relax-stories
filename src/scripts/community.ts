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
}

interface MessageRow {
  id: string;
  nickname: string;
  body: string;
  created_at: string;
  thread_id?: string;
}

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
  body: Record<string, string>,
): Promise<{ ok: true; id?: string } | { ok: false; error: string }> {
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
  return { ok: true, id: result.id };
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

function messageList(rows: MessageRow[], startAt = 1) {
  const list = el('ol', 'talk-posts');
  rows.forEach((row, index) => {
    const item = el('li', 'talk-post');
    const meta = el('p', 'talk-meta');
    meta.append(
      el('span', 'talk-number', String(startAt + index)),
      el('span', 'talk-name', row.nickname),
      el('time', undefined, formatWhen(row.created_at)),
    );
    const body = el('p', 'talk-body');
    addText(body, row.body);
    item.append(meta, body);
    list.append(item);
  });
  return list;
}

function mountBoard(root: CommunityRoot) {
  const config = readyConfig(root);
  if (!config) return;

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
        'threads_public?select=id,title,nickname,created_at,last_active_at,reply_count&order=last_active_at.desc&limit=50',
      );
      status.remove();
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
          link.addEventListener('click', (event) => {
            event.preventDefault();
            const next = new URL(window.location.href);
            next.searchParams.set('thread', thread.id);
            history.pushState({}, '', next);
            void showThread(thread.id);
          });
          item.append(link);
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
        `threads_public?id=eq.${id}&select=id,title,nickname,body,created_at&limit=1`,
      );
      const thread = threads[0];
      if (!thread) {
        status.textContent = 'スレッドが見つかりません。';
        return;
      }
      const replies = await readRows<MessageRow>(
        config,
        `replies_public?thread_id=eq.${id}&select=id,nickname,body,created_at&order=created_at.asc&limit=200`,
      );
      status.remove();
      root.append(el('h1', 'page-title', thread.title));
      root.append(
        messageList([
          { id: thread.id, nickname: thread.nickname, body: thread.body, created_at: thread.created_at },
          ...replies,
        ]),
      );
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
        `story_comments_public?story_id=eq.${encodeURIComponent(storyId)}&select=id,nickname,body,created_at&order=created_at.asc&limit=200`,
      );
      status.remove();
      if (rows.length === 0) mount.append(el('p', 'empty', 'まだ感想がありません。'));
      else mount.append(messageList(rows));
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

export function mountCommunity() {
  document.querySelectorAll<CommunityRoot>('[data-community-board]').forEach(mountBoard);
  document.querySelectorAll<CommunityRoot>('[data-community-story]').forEach(mountStory);
}
