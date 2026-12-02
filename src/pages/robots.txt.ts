import type { APIRoute } from 'astro';
import { siteConfig } from '../config';

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL(siteConfig.siteOrigin);
  const sitemap = new URL(`${import.meta.env.BASE_URL}sitemap-index.xml`, origin);
  const body = `User-agent: *\nAllow: /\n\nSitemap: ${sitemap.href}\n`;
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
