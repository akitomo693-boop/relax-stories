import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { siteConfig } from './src/config.ts';

// 公開先は https://akitomo693-boop.github.io/relax-stories/
// ドメインと base は src/config.ts に書いてあります。
export default defineConfig({
  site: siteConfig.siteOrigin,
  base: siteConfig.base,
  trailingSlash: 'always',
  integrations: [
    sitemap({
      filter: (page) =>
        !/\/(404\/|rss\.xml|robots\.txt|search-index\.json|library\.json|manifest\.webmanifest)$/.test(
          page,
        ),
    }),
  ],
});
