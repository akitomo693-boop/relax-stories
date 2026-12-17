import { genreOrder } from '../config';

/**
 * 作品の frontmatter と links.json の genre を、文字列の配列に揃えます。
 * 1つの文字列でも、文字列の配列でも受けます。
 */
export function normalizeGenreInput(value: unknown): unknown {
  if (value == null) return undefined;
  if (typeof value === 'string') {
    const name = value.trim();
    return name ? [name] : undefined;
  }
  if (!Array.isArray(value)) return value;
  if (value.length === 0) return undefined;

  const seen = new Set<string>();
  const genres: unknown[] = [];
  for (const item of value) {
    if (typeof item !== 'string') {
      genres.push(item);
      continue;
    }
    const name = item.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    genres.push(name);
  }
  return genres.length > 0 ? genres : undefined;
}

export function countGenres(groups: string[][]): { genre: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const genres of groups) {
    for (const genre of genres) {
      counts.set(genre, (counts.get(genre) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => compareByPreferredOrder(a.genre, b.genre, genreOrder, a.count, b.count));
}

/**
 * 指定した並びを先に、それ以外は件数の多い順、同数なら五十音順にします。
 */
export function compareByPreferredOrder(
  aName: string,
  bName: string,
  order: readonly string[],
  aCount = 0,
  bCount = 0,
): number {
  const rank = (name: string) => {
    const index = order.indexOf(name);
    return index === -1 ? order.length : index;
  };
  const delta = rank(aName) - rank(bName);
  if (delta !== 0) return delta;
  return bCount - aCount || aName.localeCompare(bName, 'ja');
}
