import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { siteConfig } from '../config';
import { getPublishedStories } from '../lib/stories';

export const GET: APIRoute = async (context) => {
  const stories = await getPublishedStories();
  const site = new URL(import.meta.env.BASE_URL, context.site ?? siteConfig.siteOrigin);

  return rss({
    title: siteConfig.name,
    description: siteConfig.description,
    site: site.href,
    customData: '<language>ja</language>',
    items: stories.map((story) => ({
      title: story.data.title,
      description: story.data.description,
      pubDate: story.data.date,
      categories: [...story.data.tags],
      link: `stories/${story.id}/`,
    })),
  });
};
