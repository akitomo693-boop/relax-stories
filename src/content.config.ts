import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { normalizeGenreInput } from './lib/genres';

const text = (label: string) =>
  z
    .string({ error: `${label}を書いてください。` })
    .trim()
    .min(1, `${label}を空にしないでください。`);

/**
 * 作品（src/content/stories/*.md）の先頭に書く項目です。
 * 足りない項目があると、ビルドが止まって、どのファイルかがログに出ます。
 */
const stories = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './src/content/stories',
  }),
  schema: z
    .object({
      title: text('title（タイトル）'),
      date: z.coerce.date({ error: 'date は 2026-12-01 のように書いてください。' }),
      description: text('description（紹介文）'),
      /**
       * 気分。見本では まったり、うとうと、じっくり、日常。
       * ここに無い言葉も、そのままタグになります。
       */
      tags: z.preprocess(
        (value) => (typeof value === 'string' ? [value] : value),
        z.array(text('タグ')).default([]),
      ),
      /**
       * ジャンル。1つでも複数でも書けます。
       * 並びの目安は 耳かき、背中かき、マッサージ、その他（src/config.ts の genreOrder）。
       * ここに無い言葉も、そのままジャンルになります。
       */
      genre: z.preprocess(
        normalizeGenreInput,
        z.array(text('genre（ジャンル）')).optional(),
      ),
      series: text('series（シリーズ名）').optional(),
      episode: z
        .number({ error: 'episode（話数）は 1 のような数字にしてください。' })
        .int('episode（話数）は整数にしてください。')
        .positive('episode（話数）は 1 以上にしてください。')
        .optional(),
      readingTime: z
        .number({ error: 'readingTime は分の数字にしてください。' })
        .int('readingTime は整数にしてください。')
        .positive('readingTime は 1 以上にしてください。')
        .optional(),
      featured: z
        .boolean({ error: 'featured は true か false にしてください。' })
        .default(false),
      draft: z.boolean({ error: 'draft は true か false にしてください。' }).default(false),
    })
    .superRefine((data, ctx) => {
      const hasSeries = Boolean(data.series);
      const hasEpisode = data.episode != null;
      if (hasSeries !== hasEpisode) {
        ctx.addIssue({
          code: 'custom',
          message:
            '連載にするときは series（シリーズ名）と episode（話数）を両方書いてください。単発の作品では、その2行とも削除してください。',
          path: [hasSeries ? 'episode' : 'series'],
        });
      }
    }),
});

export const collections = { stories };
