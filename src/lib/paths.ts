/** GitHub Pages の /relax-stories/ を付けたサイト内パスを返します。 */
export function withBase(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  if (path === '/' || path === '') return `${base}/`;
  const prefixed = path.startsWith('/') ? path : `/${path}`;
  return `${base}${prefixed}`;
}

export function storiesQuery(params: Record<string, string>): string {
  const query = new URLSearchParams(params).toString();
  const path = withBase('/stories/');
  return query ? `${path}?${query}` : path;
}

export function storyPath(id: string): string {
  return withBase(`/stories/${id}/`);
}

export function tagPath(tag: string): string {
  return withBase(`/tags/${encodeURIComponent(tag)}/`);
}

export function genrePath(genre: string): string {
  return withBase(`/genres/${encodeURIComponent(genre)}/`);
}

export function seriesPath(series: string): string {
  return withBase(`/series/${encodeURIComponent(series)}/`);
}

export function linksPath(): string {
  return withBase('/links/');
}

export function linkGenrePath(genre: string): string {
  return withBase(`/links/${encodeURIComponent(genre)}/`);
}
