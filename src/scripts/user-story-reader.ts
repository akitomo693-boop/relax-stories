import { genrePath, tagPath } from '../lib/paths';
import {
  formatStoryDate,
  isUserStoryId,
  readingMinutesFromText,
  storyDescription,
} from '../lib/user-story';
import { mountCommunity } from './community';
import { paintGoods } from './goods';
import { mountReader } from './reader';
import { resumeShelf } from './shelf';
import { loadUserStory } from './user-stories';

function setText(selector: string, value: string): void {
  const node = document.querySelector(selector);
  if (node) node.textContent = value;
}

function renderBody(body: string, container: HTMLElement): void {
  container.replaceChildren();
  const blocks = body.split(/\n{2,}/);
  for (const block of blocks) {
    const paragraph = document.createElement('p');
    const lines = block.split('\n');
    lines.forEach((line, index) => {
      if (index > 0) paragraph.append(document.createElement('br'));
      paragraph.append(document.createTextNode(line));
    });
    container.append(paragraph);
  }
}

function shareUrl(): string {
  return window.location.href;
}

function paintShare(title: string): void {
  const url = shareUrl();
  const x = document.querySelector<HTMLAnchorElement>('[data-share-x]');
  const line = document.querySelector<HTMLAnchorElement>('[data-share-line]');
  const copy = document.querySelector<HTMLButtonElement>('[data-copy-link]');
  if (x) {
    const next = new URL('https://twitter.com/intent/tweet');
    next.searchParams.set('text', title);
    next.searchParams.set('url', url);
    x.href = next.href;
  }
  if (line) {
    const next = new URL('https://social-plugins.line.me/lineit/share');
    next.searchParams.set('url', url);
    line.href = next.href;
  }
  if (copy) copy.dataset.copyLink = url;
}

let started = false;

export function mountUserStoryReader(): void {
  if (started) return;
  const root = document.querySelector('[data-user-story-reader]');
  if (!(root instanceof HTMLElement)) return;
  started = true;

  const status = root.querySelector<HTMLElement>('[data-reader-status]');
  const article = root.querySelector<HTMLElement>('[data-reading-id]');
  const id = new URL(window.location.href).searchParams.get('id') ?? '';

  const heading = root.querySelector<HTMLElement>('[data-reader-heading]');
  const fallback = root.querySelector<HTMLElement>('[data-reader-fallback]');
  const showMissing = (message: string) => {
    if (heading) heading.textContent = '作品が見つかりません';
    if (status) status.textContent = message;
  };

  if (!isUserStoryId(id)) {
    showMissing('アドレスが違うか、作品の指定がありません。');
    return;
  }

  void loadUserStory(id)
    .then((story) => {
      if (!story || !article) {
        showMissing('消されたか、まだ準備中かもしれません。');
        return;
      }
      const when = formatStoryDate(story.created_at);
      const minutes = readingMinutesFromText(story.body ?? '');
      document.title = `${story.title}｜${document.title.split('｜').slice(1).join('｜') || 'やすらぎ文庫'}`;
      article.dataset.readingId = story.id;
      article.hidden = false;
      if (fallback) fallback.hidden = true;

      setText('[data-story-title]', story.title);
      setText('[data-story-author]', story.author);
      setText('[data-story-dek]', storyDescription(story));
      setText('[data-story-minutes]', `約${minutes}分`);
      const time = document.querySelector<HTMLTimeElement>('[data-story-date]');
      if (time) {
        time.dateTime = when.isoDate;
        time.textContent = when.label;
      }
      const genre = document.querySelector<HTMLAnchorElement>('[data-story-genre]');
      if (genre) {
        genre.href = genrePath(story.genre);
        genre.textContent = story.genre;
        genre.hidden = !story.genre;
      }

      const tags = document.querySelector<HTMLElement>('[data-story-tags]');
      if (tags) {
        tags.replaceChildren();
        const labels = story.tags.filter((tag) => tag.trim() !== '');
        for (const tag of labels) {
          const item = document.createElement('li');
          const link = document.createElement('a');
          link.href = tagPath(tag);
          link.textContent = tag;
          item.append(link);
          tags.append(item);
        }
        tags.hidden = labels.length === 0;
      }

      const body = document.querySelector<HTMLElement>('[data-story-body]');
      if (body) renderBody(story.body ?? '', body);

      document.querySelectorAll<HTMLElement>('[data-favorite]').forEach((button) => {
        button.dataset.favorite = story.id;
      });
      document.querySelectorAll<HTMLElement>('[data-good-button]').forEach((button) => {
        button.dataset.goodButton = story.id;
      });
      document.querySelectorAll<HTMLElement>('[data-good-for]').forEach((node) => {
        node.dataset.goodFor = story.id;
      });
      const comments = document.querySelector<HTMLElement>('[data-community-story]');
      if (comments) comments.dataset.storyId = story.id;

      paintShare(story.title);
      mountReader();
      resumeShelf();
      paintGoods();
      mountCommunity();
    })
    .catch(() => {
      showMissing('作品を読み込めませんでした。時間をおいてもう一度どうぞ。');
    });
}
