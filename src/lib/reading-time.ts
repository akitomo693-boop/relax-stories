/** 検索用に、Markdown の記号を除いた本文を返します。 */
export function toPlainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`\n]*)`/g, '$1')
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 日本語の目安。1分あたりおよそ500字。 */
const CHARACTERS_PER_MINUTE = 500;

export function countReadingCharacters(markdown: string): number {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]*`/g, '')
    .replace(/!\[[^\]]*]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, '');
  return plain.length;
}

export function readingMinutes(markdown: string, override?: number): number {
  if (typeof override === 'number' && override > 0) return override;
  const count = countReadingCharacters(markdown);
  return Math.max(1, Math.ceil(count / CHARACTERS_PER_MINUTE));
}
