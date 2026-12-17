/**
 * サイト全体のライト／ダークです。
 * 未設定のあいだは、端末の prefers-color-scheme に従います。
 * 作品ページの「読み方」が明・セピア・暗のときは、そちらを優先します。
 * ヘッダーのボタンを押すと、読み方の色は「自動」に戻り、サイト全体の色に揃います。
 */

const SITE_KEY = 'yasuragi-site-theme';
const READER_KEY = 'yasuragi-reader';

type Mode = 'light' | 'dark';
type ReaderChoice = 'system' | 'light' | 'sepia' | 'dark';

function readSite(): Mode | null {
  try {
    const value = localStorage.getItem(SITE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function systemMode(): Mode {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readerChoice(): ReaderChoice {
  try {
    const parsed = JSON.parse(localStorage.getItem(READER_KEY) || 'null') as { theme?: string } | null;
    if (parsed?.theme === 'light' || parsed?.theme === 'sepia' || parsed?.theme === 'dark') {
      return parsed.theme;
    }
  } catch {
    /* 壊れていても、サイトの色はそのまま使います。 */
  }
  return 'system';
}

function effective(): Mode {
  const reader = readerChoice();
  if (reader === 'dark') return 'dark';
  if (reader === 'light' || reader === 'sepia') return 'light';
  return readSite() ?? systemMode();
}

function syncChrome(saved: Mode | null): void {
  const existing = document.querySelector<HTMLMetaElement>('meta[data-site-color]');
  if (!saved) {
    existing?.remove();
    return;
  }
  const meta = existing ?? document.createElement('meta');
  meta.name = 'theme-color';
  meta.dataset.siteColor = 'true';
  meta.content = saved === 'dark' ? '#111317' : '#ffffff';
  if (!existing) document.head.append(meta);
}

function paint(button: HTMLButtonElement): void {
  const saved = readSite();
  if (saved) document.documentElement.dataset.siteTheme = saved;
  else delete document.documentElement.dataset.siteTheme;
  const mode = effective();
  button.setAttribute('aria-pressed', mode === 'dark' ? 'true' : 'false');
  button.setAttribute(
    'aria-label',
    mode === 'dark' ? 'ライトモードに切り替える' : 'ダークモードに切り替える',
  );
  syncChrome(saved);
}

function releaseReaderOverride(): void {
  if (readerChoice() === 'system') return;
  try {
    const parsed = JSON.parse(localStorage.getItem(READER_KEY) || '{}') as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      parsed.theme = 'system';
      localStorage.setItem(READER_KEY, JSON.stringify(parsed));
    }
  } catch {
    /* 保存できなくても、このページの見た目は切り替えます。 */
  }
  delete document.documentElement.dataset.theme;
  document.querySelector('meta[data-reader-color]')?.remove();
  document.querySelectorAll<HTMLButtonElement>('[data-reader-theme]').forEach((item) => {
    item.setAttribute('aria-pressed', item.dataset.readerTheme === 'system' ? 'true' : 'false');
  });
}

let started = false;

export function mountTheme(): void {
  if (started) return;
  const button = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
  if (!button) return;
  started = true;
  paint(button);

  button.addEventListener('click', () => {
    const next: Mode = effective() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.siteTheme = next;
    try {
      localStorage.setItem(SITE_KEY, next);
    } catch {
      /* 保存できないブラウザでも、このページでは切り替えます。 */
    }
    releaseReaderOverride();
    paint(button);
  });

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('[data-reader-theme]')) return;
    queueMicrotask(() => paint(button));
  });

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!readSite() && readerChoice() === 'system') paint(button);
  });

  window.addEventListener('storage', (event) => {
    if (event.key === SITE_KEY || event.key === READER_KEY) paint(button);
  });
}
