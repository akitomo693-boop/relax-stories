import rawLinks from '../data/links.json';
import { z } from 'astro/zod';
import { collectGenres, getPublishedStories } from './stories';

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
    genre: z
      .string({ error: 'genre（ジャンル）を書いてください。' })
      .trim()
      .min(1, 'genre（ジャンル）を空にしないでください。'),
  })
  .strict();

export interface ExternalLink {
  title: string;
  url: string;
  genre: string;
}

const allowedKeys = new Set(['title', 'url', 'genre']);

/** src/data/links.json を読み、作品と同じジャンルだけを通します。 */
export async function getLinks(): Promise<ExternalLink[]> {
  if (!Array.isArray(rawLinks)) {
    throw new Error('src/data/links.json は [ ] で囲んだ一覧にしてください。');
  }

  rawLinks.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`src/data/links.json の ${index + 1} 件目が、項目の形になっていません。`);
    }
    const extra = Object.keys(item).filter((key) => !allowedKeys.has(key));
    if (extra.length > 0) {
      throw new Error(
        `src/data/links.json の ${index + 1} 件目に、使えない項目があります: ${extra.join(', ')}。書けるのは title, url, genre だけです。`,
      );
    }
  });

  const parsed = z.array(linkSchema).parse(rawLinks);
  const genres = collectGenres(await getPublishedStories());
  const known = new Set(genres.map((item) => item.genre));
  for (const link of parsed) {
    if (!known.has(link.genre)) {
      const list = [...known].join('、') || '（まだありません）';
      throw new Error(
        `リンク「${link.title}」の genre「${link.genre}」は、作品で使っているジャンルにありません。今あるジャンル: ${list}`,
      );
    }
  }
  return parsed;
}

export async function linksInGenre(genre: string): Promise<ExternalLink[]> {
  return (await getLinks()).filter((link) => link.genre === genre);
}
