import type { APIRoute } from 'astro';
import { storyPath } from '../lib/paths';
import { toPlainText } from '../lib/reading-time';
import { getPublishedStories } from '../lib/stories';

export const GET: APIRoute = async () => {
  const stories = await getPublishedStories();
  const items = stories.map((story) => ({
    title: story.data.title,
    description: story.data.description,
    genre: (story.data.genre ?? []).join(' · '),
    tags: story.data.tags,
    body: toPlainText(story.body ?? ''),
    url: storyPath(story.id),
  }));

  return new Response(JSON.stringify(items), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
