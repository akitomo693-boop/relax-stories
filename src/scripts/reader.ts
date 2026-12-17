const KEY = 'yasuragi-reader';

type Theme = 'system' | 'light' | 'sepia' | 'dark';
type Size = 'sm' | 'md' | 'lg';
type Leading = 'tight' | 'relaxed' | 'loose';
type Face = 'mincho' | 'gothic';

interface ReaderSettings {
  theme: Theme;
  size: Size;
  leading: Leading;
  face: Face;
}

const THEMES = new Set<Theme>(['system', 'light', 'sepia', 'dark']);
const SIZES = new Set<Size>(['sm', 'md', 'lg']);
const LEADINGS = new Set<Leading>(['tight', 'relaxed', 'loose']);
const FACES = new Set<Face>(['mincho', 'gothic']);

const DEFAULTS: ReaderSettings = {
  theme: 'system',
  size: 'md',
  leading: 'relaxed',
  face: 'mincho',
};

function readSettings(): ReaderSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<ReaderSettings>;
    return {
      theme: parsed.theme && THEMES.has(parsed.theme) ? parsed.theme : DEFAULTS.theme,
      size: parsed.size && SIZES.has(parsed.size) ? parsed.size : DEFAULTS.size,
      leading: parsed.leading && LEADINGS.has(parsed.leading) ? parsed.leading : DEFAULTS.leading,
      face: parsed.face && FACES.has(parsed.face) ? parsed.face : DEFAULTS.face,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

function themeColor(theme: Theme): string | null {
  if (theme === 'dark') return '#111317';
  if (theme === 'sepia') return '#f8efdd';
  if (theme === 'light') return '#ffffff';
  return null;
}

function assign(root: HTMLElement, name: string, value: string, fallback: string): void {
  if (value === fallback) delete root.dataset[name];
  else root.dataset[name] = value;
}

export function applyReader(settings: ReaderSettings): void {
  const root = document.documentElement;
  // system のときは data-theme を外す。サイト全体のライト／ダーク（data-site-theme）に従う。
  assign(root, 'theme', settings.theme, 'system');
  assign(root, 'size', settings.size, 'md');
  assign(root, 'leading', settings.leading, 'relaxed');
  assign(root, 'face', settings.face, 'mincho');

  const color = themeColor(settings.theme);
  let meta = document.querySelector<HTMLMetaElement>('meta[data-reader-color]');
  if (color) {
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.dataset.readerColor = 'true';
      document.head.append(meta);
    }
    meta.content = color;
  } else {
    meta?.remove();
  }
}

function paint(settings: ReaderSettings): void {
  document.querySelectorAll<HTMLButtonElement>('[data-reader-size]').forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.readerSize === settings.size ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-reader-leading]').forEach((button) => {
    button.setAttribute(
      'aria-pressed',
      button.dataset.readerLeading === settings.leading ? 'true' : 'false',
      );
  });
  document.querySelectorAll<HTMLButtonElement>('[data-reader-face]').forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.readerFace === settings.face ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-reader-theme]').forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.readerTheme === settings.theme ? 'true' : 'false');
  });
}

function save(settings: ReaderSettings): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
  applyReader(settings);
  paint(settings);
}

let started = false;

export function mountReader(): void {
  if (started || !document.querySelector('[data-reader]')) return;
  started = true;
  const settings = readSettings();
  applyReader(settings);
  paint(settings);

  const toggle = document.querySelector<HTMLButtonElement>('[data-reader-toggle]');
  const panel = document.querySelector<HTMLElement>('#reader-panel');
  toggle?.addEventListener('click', () => {
    if (!panel || !toggle) return;
    const open = panel.hidden;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    const next = { ...readSettings() };
    if (target.dataset.readerSize && SIZES.has(target.dataset.readerSize as Size)) {
      next.size = target.dataset.readerSize as Size;
    } else if (target.dataset.readerLeading && LEADINGS.has(target.dataset.readerLeading as Leading)) {
      next.leading = target.dataset.readerLeading as Leading;
    } else if (target.dataset.readerFace && FACES.has(target.dataset.readerFace as Face)) {
      next.face = target.dataset.readerFace as Face;
    } else if (target.dataset.readerTheme && THEMES.has(target.dataset.readerTheme as Theme)) {
      next.theme = target.dataset.readerTheme as Theme;
    } else {
      return;
    }
    save(next);
  });

  const copy = document.querySelector<HTMLButtonElement>('[data-copy-link]');
  copy?.addEventListener('click', async () => {
    const url = copy.dataset.copyLink;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const field = document.createElement('textarea');
      field.value = url;
      document.body.append(field);
      field.select();
      document.execCommand('copy');
      field.remove();
    }
    const previous = copy.textContent;
    copy.textContent = 'コピーしました';
    window.setTimeout(() => {
      copy.textContent = previous;
    }, 1600);
  });
}
