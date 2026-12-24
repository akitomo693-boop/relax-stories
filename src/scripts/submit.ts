import { userStoryPath } from '../lib/paths';
import {
  USER_STORY_LIMITS,
  forgetMyPost,
  formatStoryDate,
  readMyPosts,
  readPenName,
  rememberMyPost,
  writePenName,
} from '../lib/user-story';
import { communityClientConfig, sendCommunity } from './user-stories';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string;
      reset: (id: string) => void;
      getResponse: (id: string) => string;
    };
  }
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

function countChars(value: string): number {
  return [...value.normalize('NFKC').trim()].length;
}

function selectedTags(form: HTMLFormElement): string[] {
  return [...form.querySelectorAll<HTMLInputElement>('input[name="tag"]:checked')].map((input) => input.value);
}

function paintMyPosts(): void {
  const nameField = document.querySelector<HTMLInputElement>('[data-pen-name]');
  const list = document.querySelector<HTMLElement>('[data-my-posts]');
  const empty = document.querySelector<HTMLElement>('[data-my-posts-empty]');
  if (nameField && !nameField.value) nameField.value = readPenName();
  if (!list) return;
  const posts = readMyPosts();
  list.replaceChildren();
  for (const post of posts) {
    const item = document.createElement('li');
    item.className = 'my-post';
    const title = document.createElement('a');
    title.href = userStoryPath(post.id);
    title.textContent = post.title;
    const when = document.createElement('time');
    when.dateTime = post.createdAt;
    when.textContent = formatStoryDate(post.createdAt).label;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'my-post-delete';
    remove.dataset.deleteStory = post.id;
    remove.textContent = '削除';
    item.append(title, when, remove);
    list.append(item);
  }
  if (empty) empty.hidden = posts.length > 0;
}

async function deletePost(id: string): Promise<void> {
  const config = communityClientConfig();
  const post = readMyPosts().find((item) => item.id === id);
  const status = document.querySelector<HTMLElement>('[data-my-posts-status]');
  if (!config || !post) {
    if (status) status.textContent = 'このブラウザからは削除できません。';
    return;
  }
  if (!window.confirm(`「${post.title}」を削除しますか？`)) return;
  if (status) status.textContent = '削除しています…';
  const result = await sendCommunity(config, {
    kind: 'user_story_delete',
    storyId: post.id,
    deleteToken: post.deleteToken,
  });
  if (!result.ok) {
    if (status) status.textContent = result.error ?? '削除できませんでした。';
    return;
  }
  forgetMyPost(id);
  paintMyPosts();
  if (status) status.textContent = '削除しました。';
}

let started = false;

export function mountSubmit(): void {
  if (started) return;
  const root = document.querySelector('[data-submit-page]');
  if (!(root instanceof HTMLElement)) return;
  started = true;

  const form = root.querySelector<HTMLFormElement>('[data-story-form]');
  const author = root.querySelector<HTMLInputElement>('[name="author"]');
  const body = root.querySelector<HTMLTextAreaElement>('[name="body"]');
  const counter = root.querySelector<HTMLElement>('[data-body-count]');
  const status = root.querySelector<HTMLElement>('[data-story-status]');
  const captcha = root.querySelector<HTMLElement>('[data-story-captcha]');
  const config = communityClientConfig();

  if (author) author.value = readPenName();
  paintMyPosts();

  const penSave = root.querySelector<HTMLButtonElement>('[data-pen-save]');
  const penName = root.querySelector<HTMLInputElement>('[data-pen-name]');
  penSave?.addEventListener('click', () => {
    const previous = readPenName();
    const name = penName?.value.trim() ?? '';
    writePenName(name);
    if (author && (author.value.trim() === '' || author.value.trim() === previous)) {
      author.value = name;
    }
    const note = root.querySelector<HTMLElement>('[data-pen-status]');
    if (note) note.textContent = name ? 'ユーザー名を保存しました。' : 'ユーザー名を空にしました。';
  });

  root.querySelector('[data-my-posts]')?.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('[data-delete-story]');
    if (button?.dataset.deleteStory) void deletePost(button.dataset.deleteStory);
  });

  const paintCount = () => {
    if (!body || !counter) return;
    const length = countChars(body.value);
    counter.textContent = `${length} / ${USER_STORY_LIMITS.bodyMax}字`;
  };
  body?.addEventListener('input', paintCount);
  paintCount();

  if (!form || !config || !config.siteKey) return;

  let widgetId = '';
  if (captcha) {
    void loadTurnstile()
      .then(
        () =>
          new Promise<string>((resolve, reject) => {
            const widget = window.turnstile?.render(captcha, {
              sitekey: config.siteKey,
              theme: document.documentElement.dataset.siteTheme === 'dark'
                || document.documentElement.dataset.theme === 'dark'
                || (window.matchMedia('(prefers-color-scheme: dark)').matches
                  && document.documentElement.dataset.siteTheme !== 'light'
                  && document.documentElement.dataset.theme !== 'light'
                  && document.documentElement.dataset.theme !== 'sepia')
                ? 'dark'
                : 'light',
              language: 'ja',
            });
            if (!widget) reject(new Error('turnstile'));
            else resolve(widget);
          }),
      )
      .then((id) => {
        widgetId = id;
      })
      .catch(() => {
        if (status) status.textContent = '確認の読み込みに失敗しました。';
      });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const token = widgetId && window.turnstile ? window.turnstile.getResponse(widgetId) : '';
    if (!token) {
      if (status) status.textContent = '「私はロボットではありません」の確認を終えてください。';
      return;
    }
    const data = new FormData(form);
    const authorName = String(data.get('author') ?? '').trim();
    const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (button) button.disabled = true;
    if (status) status.textContent = '投稿しています…';
    void sendCommunity(config, {
      kind: 'user_story',
      author: authorName,
      title: String(data.get('title') ?? ''),
      genre: String(data.get('genre') ?? ''),
      tags: selectedTags(form),
      summary: String(data.get('summary') ?? ''),
      body: String(data.get('body') ?? ''),
      turnstileToken: token,
    }).then((result) => {
      if (!result.ok) {
        if (status) status.textContent = result.error ?? '投稿できませんでした。';
        return;
      }
      const id = typeof result.id === 'string' ? result.id : '';
      const title = typeof result.title === 'string' ? result.title : String(data.get('title') ?? '');
      const createdAt = typeof result.created_at === 'string' ? result.created_at : new Date().toISOString();
      const deleteToken = typeof result.delete_token === 'string' ? result.delete_token : '';
      writePenName(authorName);
      if (id && deleteToken) rememberMyPost({ id, title, createdAt, deleteToken });
      form.reset();
      if (author) author.value = authorName;
      paintCount();
      paintMyPosts();
      if (widgetId && window.turnstile) window.turnstile.reset(widgetId);
      if (status) {
        status.replaceChildren();
        status.append('投稿しました。');
        if (id) {
          const link = document.createElement('a');
          link.href = userStoryPath(id);
          link.textContent = '作品を読む';
          status.append(' ', link);
        }
      }
    }).finally(() => {
      if (button) button.disabled = false;
    });
  });
}
