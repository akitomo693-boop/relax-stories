/**
 * サイトの設定は、このファイルだけを編集します。
 *
 * - name / tagline / description / author … サイト名と紹介文
 * - allowSearchIndexing … false のあいだ、検索エンジンに載せません。本格公開するとき true にします
 * - siteOrigin / base … 公開先の URL。GitHub Pages のアドレスが変わったときだけ触ります
 * - affiliate … 広告・アフィリエイト。enabled が false のあいだは、ページに何も出ません
 * - analytics … アクセス解析。トークンが空のあいだは、計測のプログラムを出しません
 */

export const siteConfig = {
  /** 仮のサイト名です。好きな名前に書き換えてください。 */
  name: 'やすらぎ文庫',
  /** トップページの小さな見出しです。 */
  tagline: '耳かき・背中かきのSS',
  /** トップページの紹介文と、検索結果の説明文に使います。 */
  description:
    '耳かきと背中かきのSS・小説を中心に置いています。マッサージは、ときどき。',
  /**
   * 著者名（ペンネームで大丈夫です）。
   * プライバシーポリシーの運営者名にも、この文字列が出ます。
   */
  author: 'やすらぎ文庫',
  /**
   * false のあいだ、全ページに noindex を出し、robots.txt は Disallow: / です。
   * 本格公開するときは、この false を true に変えるだけで解除できます。
   */
  allowSearchIndexing: false,
  lang: 'ja',
  locale: 'ja_JP',
  /** プロトコルからドメインまで。末尾のスラッシュは付けません。 */
  siteOrigin: 'https://akitomo693-boop.github.io',
  /** リポジトリ名。先頭のスラッシュは必要です。末尾には付けません。 */
  base: '/relax-stories',
} as const;

export interface AffiliateItem {
  /** 枠の見出し */
  title: string;
  /** ひとことの紹介 */
  text: string;
  /** リンク先。https:// から書きます。 */
  url: string;
  /** リンクの文言。省略すると「詳しく見る」になります。 */
  linkLabel?: string;
}

export const affiliate = {
  /**
   * true にすると、トップページと作品ページの末尾に紹介枠が出ます。
   * 本物のリンクを書くまでは false のままにしてください。
   */
  enabled: false,
  /** 枠の上に出す表示です。広告だと分かる言葉にしてください。 */
  prLabel: 'PR',
  /** 枠の下に出す説明です。 */
  disclosure:
    'この枠には広告（アフィリエイトリンク）が含まれます。リンク経由で購入されると、当サイトが紹介料を受け取ることがあります。',
  /**
   * Amazonアソシエイトに参加してから true にすると、定められた一文を枠に出します。
   * 参加前は false のままにしてください。
   */
  amazonAssociate: false,
  items: [
    // 空の url や、example.com、REPLACE_ で始まる仮のアドレスは、画面に出ません。
    // {
    //   title: '竹の耳かき',
    //   text: '紹介したい理由を、ひとことで書きます。',
    //   url: 'https://example.com/item',
    //   linkLabel: '見てみる',
    // },
  ] as AffiliateItem[],
};

/**
 * ナビと絞り込みでのジャンルの並びです。
 * 作品に、ここへ書いていない言葉を付けても公開できます。そのジャンルは、この並びのあとに続きます。
 */
export const genreOrder = ['耳かき', '背中かき', 'マッサージ', 'その他'] as const;

/**
 * 気分（タグ）の並びです。作品の tags に、ここへ書いていない言葉を付けても公開できます。
 */
export const tagOrder = ['まったり', 'うとうと', 'じっくり', '日常'] as const;

/**
 * アクセス解析（Cloudflare Web Analytics）です。
 * トークンが空のあいだは、計測のプログラムを読み込みません。
 * 手順は README の「アクセス解析を有効にする」です。
 *
 * トークンは次のどちらかで渡します。
 * - 下の空文字に直接書く（こちらを優先します）
 * - 空のまま、環境変数 PUBLIC_CF_BEACON_TOKEN を渡す
 */
const cloudflareBeaconTokenFromFile = '';

function readCloudflareBeaconToken(): string {
  const fromFile = cloudflareBeaconTokenFromFile.trim();
  if (fromFile !== '') return fromFile;

  // ファイルが空のときのフォールバックです。未設定なら空文字（オフ）のままです。
  const fromMeta = (import.meta.env && import.meta.env.PUBLIC_CF_BEACON_TOKEN) ?? '';
  if (typeof fromMeta === 'string' && fromMeta.trim() !== '') return fromMeta.trim();

  const fromProcess =
    (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
      ?.PUBLIC_CF_BEACON_TOKEN ?? '';
  return fromProcess.trim();
}

export const analytics = {
  /**
   * 計測に使うトークンです。空文字のときはオフです。
   * ページを書き出すときに読みます。公開前に空文字で確定させないためです。
   */
  get cloudflareBeaconToken(): string {
    return readCloudflareBeaconToken();
  },
};

/**
 * 感想欄と掲示板です。Supabase と Cloudflare Turnstile を使います。
 * enabled が false、またはキーが空のあいだは、外部サービスを読み込みません。
 * service_role キー（秘密）は、ここに書かず Supabase の中だけに置きます。
 * 手順は README の「コメントと掲示板」です。
 */
export const community = {
  enabled: true,
  /** Project URL。https://xxxx.supabase.co */
  supabaseUrl: 'https://nzioapiclxeomzntqprf.supabase.co',
  /** anon public キー。service_role は書かないでください。 */
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im56aW9hcGljbHhlb216bnRxcHJmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1MzUzMjcsImV4cCI6MjExMzExMTMyN30.jHtO3PWW1k92F5CTNCCogPs1JtA5-n_W8Eh_S_RO1KY',
  /** Cloudflare Turnstile のサイトキー（公開してよいほう）。 */
  turnstileSiteKey: '0x4AAAAAAG1OVM9UTeA9OYkS',
};
