/*
  作品ごとの「表紙」を、画像なしで作るための小さな関数です。
  作品の id（ファイル名）から、色と模様が自動で決まります。同じ作品はいつも同じ表紙になります。
*/
const HUES = [215, 168, 38, 345, 268, 195, 18];
const PATTERNS = 5;

export function coverSeed(key: string): { hue: number; pattern: number } {
  let hash = 5381;
  for (const char of key) hash = ((hash << 5) + hash + char.codePointAt(0)!) >>> 0;
  return { hue: HUES[hash % HUES.length], pattern: (hash >>> 8) % PATTERNS };
}
