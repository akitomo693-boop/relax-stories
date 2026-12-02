import rawLinks from '../data/links.json';
import { z } from 'astro/zod';
import { countGenres, normalizeGenreInput } from './genres';

const linkSchema = z
  .object({
    title: z
      .string({ error: 'title（作品名）を書いてください。' })
      .trim()
      .min(1, 'title（作品名）を空にしないでください。'),
    url: z
      .string({ error: 'url（リンク）を書いてください。' })
      .trim()
      .url('url は https://example.com/… のように書いてください。'),
    genre: z.preprocess(
      normalizeGenreInput,
      z
        .array(
          z
            .string({ error: 'genre（ジャンル）は言葉で書いてください。' })
            .trim()
            .min(1, 'genre（ジャンル）を空にしないでください。'),
        )
        .min(1, 'genre（ジャンル）を1つ以上書いてください。'),
    ),
  })
  .strict();

export interface ExternalLink {
  title: string;
  url: string;
  genres: string[];
}

const allowedKeys = new Set(['title', 'url', 'genre']);

/** src/data/links.json を読みます。ジャンルは作品とは別で、いくつでも書けます。 */
export function getLinks(): ExternalLink[] {
  if (!Array.isArray(rawLinks)) {
    throw new Error('src/data/links.json は [ ] で囲んだ一覧にしてください。');
  }

  rawLinks.forEach((item, index) => {
    const where = `src/data/links.json の ${index + 1} 件目`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`${where}が、項目の形になっていません。`);
    }
    const extra = Object.keys(item).filter((key) => !allowedKeys.has(key));
    if (extra.length > 0) {
      throw new Error(
        `${where}に、使えない項目があります: ${extra.join(', ')}。書けるのは title, url, genre だけです。`,
      );
    }
    const genre = 'genre' in item ? item.genre : undefined;
    if (
      genre == null ||
      genre === '' ||
      (Array.isArray(genre) && (genre.length === 0 || genre.every((name) => name === '')))
    ) {
      throw new Error(`${where}の genre（ジャンル）を1つ以上書いてください。`);
    }
  });

  return linkSchema.array().parse(rawLinks).map((link) => ({
    title: link.title,
    url: link.url,
    genres: link.genre,
  }));
}

export function collectLinkGenres(links: ExternalLink[]): { genre: string; count: number }[] {
  return countGenres(links.map((link) => link.genres));
}

export function linksInGenre(genre: string): ExternalLink[] {
  return getLinks().filter((link) => link.genres.includes(genre));
}
