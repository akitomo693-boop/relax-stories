import type { APIRoute } from 'astro';
import { formatDate } from '../lib/dates';
import { storyPath } from '../lib/paths';
import { readingMinutes } from '../lib/reading-time';
import { getPublishedStories, storyGenres } from '../lib/stories';

export const GET: APIRoute = async () => {
  const stories = await getPublishedStories();
  const items = stories.map((story) => ({
    id: story.id,
    title: story.data.title,
    description: story.data.description,
    url: storyPath(story.id),
    minutes: readingMinutes(story.body ?? '', story.data.readingTime),
    genres: storyGenres(story),
    dateLabel: formatDate(story.data.date),
    series: story.data.series,
    episode: story.data.episode,
  }));

  return new Response(JSON.stringify(items), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
