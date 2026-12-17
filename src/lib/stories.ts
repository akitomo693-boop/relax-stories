import { getCollection, type CollectionEntry } from 'astro:content';
import { tagOrder } from '../config';
import { compareByPreferredOrder, countGenres } from './genres';

export type Story = CollectionEntry<'stories'>;

export interface SeriesGroup {
  name: string;
  episodes: Story[];
}

function compareByDateDesc(a: Story, b: Story): number {
  const delta = b.data.date.valueOf() - a.data.date.valueOf();
  if (delta !== 0) return delta;
  return a.id.localeCompare(b.id);
}

function compareByEpisode(a: Story, b: Story): number {
  const delta = (a.data.episode ?? 0) - (b.data.episode ?? 0);
  if (delta !== 0) return delta;
  return a.id.localeCompare(b.id);
}

/**
 * 掲載する作品です。日付の新しい順。
 * `npm run dev` のあいだは下書きも含まれます。`npm run build` では下書きを除きます。
 */
export async function getPublishedStories(): Promise<Story[]> {
  const stories = await getCollection('stories', ({ data }) => {
    return import.meta.env.DEV || data.draft !== true;
  });
  return stories.sort(compareByDateDesc);
}

export function groupSeries(stories: Story[]): SeriesGroup[] {
  const map = new Map<string, Story[]>();
  for (const story of stories) {
    const name = story.data.series;
    if (!name) continue;
    const list = map.get(name);
    if (list) list.push(story);
    else map.set(name, [story]);
  }

  return [...map.entries()]
    .map(([name, episodes]) => ({
      name,
      episodes: [...episodes].sort(compareByEpisode),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ja'));
}

export function seriesNeighbors(
  story: Story,
  stories: Story[],
): { prev?: Story; next?: Story } {
  if (!story.data.series) return {};
  const episodes = stories
    .filter((item) => item.data.series === story.data.series)
    .sort(compareByEpisode);
  const index = episodes.findIndex((item) => item.id === story.id);
  if (index < 0) return {};
  return {
    prev: index > 0 ? episodes[index - 1] : undefined,
    next: episodes[index + 1],
  };
}

export function storyGenres(story: Story): string[] {
  return story.data.genre ?? [];
}

/** 公開日から14日以内なら「新しい」と出します。 */
export function isFresh(date: Date, now = new Date(), days = 14): boolean {
  const age = now.getTime() - date.getTime();
  return age >= 0 && age <= days * 24 * 60 * 60 * 1000;
}

export function latestEpisodeDate(episodes: Story[]): Date {
  return episodes.reduce(
    (latest, episode) => (episode.data.date > latest ? episode.data.date : latest),
    episodes[0].data.date,
  );
}

/** 同じジャンル、または同じタグの作品です。 */
export function relatedStories(story: Story, stories: Story[], limit = 3): Story[] {
  const genres = new Set(storyGenres(story));
  const tags = new Set(story.data.tags);
  return stories
    .filter((item) => item.id !== story.id)
    .map((item) => {
      let score = 0;
      for (const genre of storyGenres(item)) if (genres.has(genre)) score += 2;
      for (const tag of item.data.tags) if (tags.has(tag)) score += 1;
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || compareByDateDesc(a.item, b.item))
    .slice(0, limit)
    .map((entry) => entry.item);
}

export function nextRead(
  story: Story,
  stories: Story[],
  nextEpisode?: Story,
): { story: Story; reason: string } | undefined {
  if (nextEpisode) return { story: nextEpisode, reason: 'この連載の次の話です。' };
  const related = relatedStories(story, stories, 1)[0];
  if (related) return { story: related, reason: 'ジャンルかタグが近い作品です。' };
  const ordered = [...stories].sort(compareByDateDesc);
  const index = ordered.findIndex((item) => item.id === story.id);
  const earlier = ordered[index + 1];
  if (earlier) return { story: earlier, reason: 'その少し前に公開した作品です。' };
  return undefined;
}

export function collectGenres(stories: Story[]): { genre: string; count: number }[] {
  return countGenres(stories.map((story) => storyGenres(story)));
}

export function collectTags(stories: Story[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const story of stories) {
    for (const tag of story.data.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => compareByPreferredOrder(a.tag, b.tag, tagOrder, a.count, b.count));
}
