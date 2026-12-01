# やすらぎ文庫

眠れない夜に読む、短い物語を公開するためのサイトです。

作品は Markdown ファイルを1つ追加するだけで載せられます。サーバーの契約や、有料のサービスは使いません。公開先は GitHub Pages です。

今のサイト名 **「やすらぎ文庫」は仮の名前** です。あとから自分の名前に変えられます。変え方はこのページの後半に書いてあります。

公開されるアドレス（Pages を有効にしたあと）:

https://akitomo693-boop.github.io/relax-stories/

## 最初に一回だけやること（GitHub Pages）

この設定をしないと、サイトは公開されません。

1. このリポジトリの **Settings** を開く
2. 左のメニューで **Pages** を開く
3. **Build and deployment** の **Source** を **GitHub Actions** にする

これだけです。あとは `main` ブランチが更新されるたびに、自動でサイトが作り直されます。

## サイトに何があるか

- トップページ … サイトの紹介と、新しい作品。左にジャンルがあります
- 作品一覧 … タグを選んで絞り込めます
- 画面右上の検索 … タイトル、紹介文、タグ、本文から作品を探せます
- 掲示板 … タイトルを付けてスレッドを立て、返信できます。作品ページの末尾には、その作品だけの感想欄があります。設定するまでは出ません
- 作品ページ … 本文。連載には前の話・次の話へのリンクが付きます。本文を広く読むため、ジャンル欄は出しません
- 連載ページ … 同じシリーズを、第1話から順に並べます
- 文庫について
- プライバシーポリシー … あとでアフィリエイトを始めるときに必要なページです
- RSS … 作品の更新フィード（`/rss.xml`）

入っている作品は見本です。タイトルに「見本」と付いています。自分の作品を書いたら、削除してかまいません。

`src/content/stories/madobe-no-shokubutsu.md` は下書きの見本です。サイトには表示されません。

## 新しい作品を追加する

ブラウザの GitHub だけでできます。自分のパソコンにソフトを入れる必要はありません。

1. このリポジトリを開く
2. フォルダを順に開く: `src` → `content` → `stories`
3. 右上の **Add file**（または **+**）を押し、**Create new file** を選ぶ
4. ファイル名を付ける。例: `yoru-no-sampo.md`
   - 半角の英数字とハイフンだけにする
   - 最後は必ず `.md`
   - この名前がアドレスになります。上の例なら  
     `https://akitomo693-boop.github.io/relax-stories/stories/yoru-no-sampo/`
5. 下の「コピー用テンプレート」をすべてコピーして、貼り付ける
6. `title` や本文を、自分の作品に書き換える
7. 右上の **Commit changes** を押す
8. 説明文はそのままで大丈夫です。**Commit directly to the `main` branch** を選んで、もう一度 **Commit changes** を押す

`main` に入ると、**Actions** タブの「Deploy to GitHub Pages」が動きます。1〜数分でサイトに反映されます。

直接 `main` に入れるのが不安なときは、コミットの画面で **Create a new branch for this commit and start a pull request** を選びます。Pull request ができたら、自分で **Merge pull request** を押してください。マージされると、同じように公開されます。

### コピー用テンプレート

この枠の中を、`---` から最後までコピーしてください。

```markdown
---
title: 作品のタイトル
date: 2026-12-01
description: 一覧ページに出る、短い紹介文です。
genre: 短編
tags:
  - 眠れない夜に
  - 癒し
  - 短編
---

ここに本文を書きます。

空行を入れると、段落が分かれます。
```

各項目の意味:

| 項目 | 必須 | 書き方 |
| --- | --- | --- |
| `title` | 必須 | 作品のタイトル |
| `date` | 必須 | `2026-12-01` のように、年-月-日。新しい日付が上に来ます |
| `description` | 必須 | 一覧と検索結果に出る、短い紹介文 |
| `genre` | 任意 | ジャンル。1作品につき1つ。例: `短編` `連載` `幻想`。新しい言葉を書くと、左の一覧にジャンルが増えます |
| `tags` | 任意 | タグ。上の例のように、`-` を付けて1行に1つ。例: `眠れない夜に` `癒し` `短編` |
| `series` | 連載だけ | シリーズ名。同じ名前の作品が1つの連載ページにまとまります |
| `episode` | 連載だけ | 話数。`1` `2` のような数字。`series` とセットで書きます |
| `readingTime` | 任意 | 読了の目安（分）。書かなければ、本文の文字数から自動で計算します（およそ500字で1分） |
| `draft` | 任意 | `true` にすると下書き。公開サイトに出ません |

連載の第2話なら、テンプレートの `tags:` のあとに、この2行を足します。

```yaml
series: 月灯りのバス停
episode: 2
```

`series` と `episode` は、両方書くか、両方ないか、どちらかにしてください。片方だけだと公開処理が失敗します。

読む時間を自分で指定したいときだけ、次の行を足します。

```yaml
readingTime: 5
```

## ジャンル

ジャンルは、作品の種類です。左の「ジャンル」を押すと、その種類の作品だけが表示されます。

パソコンでは画面の左に常に出ます。スマホでは、ページ上部の「ジャンル」をタップすると開きます。作品を読んでいるページでは、本文が狭くならないようにジャンル欄は出しません。ヘッダーの「作品」から一覧に戻れます。

新しいジャンルを作るのに、設定ファイルは要りません。作品の先頭に、次の1行を書くだけです。

```yaml
genre: 幻想
```

`幻想` の部分は、好きな言葉に変えてください。同じ言葉を書いた作品が、自動で一つのジャンルにまとまります。この行を書かなくても作品は公開されます。その作品は「すべて」には出ますが、個別のジャンルには入りません。

見本では、`幻想`、`日常`、`連載` の3つが入っています。

## 検索

画面右上の検索欄に言葉を入れると、タイトル、紹介文、タグ、本文のどれかにその言葉がある作品が出ます。日本語のまま検索できます。

例: `雨` で「雨音の部屋」、`湯船` で「湯気のむこう」（本文にその言葉があります）。

検索は、サイトを作るときに用意した一覧をブラウザの中で探しているだけです。別のサーバーは使いません。GitHub Pages のままで動きます。

## コメントと掲示板

作品ページのいちばん下は、その作品だけの感想です。ヘッダーの「掲示板」は、タイトルを付けてスレッドを立て、その中に返信する場所です。画面の言葉は日本語です。読む人はアカウントを作らず、ニックネームだけで書けます。

文章の保存には [Supabase](https://supabase.com/) の無料プラン、ロボット対策には [Cloudflare Turnstile](https://www.cloudflare.com/application-services/products/turnstile/) を使います。物語のサイト自体は、今までどおり GitHub Pages のままです。

入れた直後は、感想も掲示板も出ません。`src/config.ts` の `community.enabled` が `false` で、キーも空だからです。3つとも入れて `enabled` を `true` にするまで、外部のプログラムは読み込まれません。

秘密の鍵は、サイトのファイルに書きません。Supabase の **service_role** と、Turnstile の **シークレットキー** は、Supabase の中だけに置きます。`src/config.ts` に書くのは、公開してよい URL と anon キーと、Turnstile のサイトキーです。

### 無料で使える範囲

2026年12月時点の公式の説明です。変わることがあるので、登録前に各サイトの料金ページも見てください。

Supabase の Free プラン:

- 料金は 0 円。プロジェクトは 2 つまで
- データベース 500 MB、外への通信 5 GB、Edge Functions は月 50 万回まで
- 広告はありません
- 1週間ほど誰もデータベースを使わないと、プロジェクトが一時停止します。停止の前にメールが来ます。ダッシュボードで **Resume project** を押すと戻ります。停止したままにできるのは、止まってから1年です

Cloudflare Turnstile:

- 料金は 0 円で、回数の上限はありません
- ウィジェットは 20 個まで。このサイトでは 1 個で足ります
- 無料の確認画面には、Cloudflare の小さな表示が付きます

### 1. Supabase を作る

1. [supabase.com](https://supabase.com/) で無料アカウントを作ります。GitHub のアカウントで入れます
2. **New project** を押します。名前は `yasuragi` などで大丈夫です
3. 地域は **Northeast Asia (Tokyo)** を選びます。データベースのパスワードは、あとで管理画面に入るときに使うので、自分のメモに残します。このパスワードは `src/config.ts` には書きません
4. プロジェクトができたあと、左の **SQL Editor** → **New query** を開きます
5. このリポジトリの `supabase/schema.sql` を開き、中身をすべてコピーして貼り付け、**Run** を押します。Success と出れば成功です

### 2. Turnstile を作る

1. [Cloudflare のダッシュボード](https://dash.cloudflare.com/) で無料アカウントを作ります
2. **Turnstile** → **Add widget** を開きます
3. ホスト名に `akitomo693-boop.github.io` を入れます。手元で試すときは `localhost` も追加します
4. ウィジェットの種類は **Managed** のままで大丈夫です
5. **サイトキー**（Site key）と **シークレットキー**（Secret key）が表示されます。サイトキーはあとで `src/config.ts` に書きます。シークレットキーは次の手順で Supabase にだけ入れます

### 3. 投稿を受け取る関数を置く

1. Supabase の左メニュー **Edge Functions** を開きます
2. **Deploy a new function** で、関数の名前を `community-post` にします。この名前でないと動きません
3. `supabase/functions/community-post/validate.ts` と `index.ts` の2ファイルを、同じ名前で置きます。画面からファイルを足せるときは、リポジトリの中身をそのままコピーします。1ファイルしか置けないときは、[Supabase CLI](https://supabase.com/docs/guides/functions) で `supabase functions deploy community-post` を使います
4. **Secrets**（または Edge Functions の Secrets）に、次の2つを追加します
   - `TURNSTILE_SECRET_KEY` … Turnstile のシークレットキー
   - `IP_HASH_SALT` … 自分で決めた長いランダムな文字列。例はパスワード生成サイトで20文字以上
5. 関数の **Verify JWT** はオンのままで大丈夫です

### 4. サイトに公開用のキーを書く

1. Supabase の **Project Settings** → **API** を開きます
2. **Project URL** をコピーします
3. **anon** / **public** と書いてあるキーをコピーします。**service_role** はコピーしないでください
4. `src/config.ts` の `community` を、次のように書き換えます

```ts
export const community = {
  enabled: true,
  supabaseUrl: 'https://xxxx.supabase.co',
  supabaseAnonKey: 'ここに anon キー',
  turnstileSiteKey: 'ここに Turnstile のサイトキー',
};
```

5. Commit します。`main` に入ると、数分で感想欄と掲示板が開きます

### 書き込みを消す

1. Supabase にログインし、自分のプロジェクトを開きます
2. 左の **Table Editor** を開きます
3. 消したい場所の表を選びます
   - スレッドごと消す … `threads`。返信も一緒に消えます
   - 返信だけ消す … `replies`
   - 作品の感想を消す … `story_comments`
4. 行の右側のメニューから **Delete** を押します

禁止したい言葉は、`ng_words` の表に行を足します。`word` の列に、含められたら投稿を断る言葉を書きます。最初から、カジノや副業の語が少し入っています。不要ならその行を消してかまいません。

同じ人から短時間に続く投稿は、自動で断ります。リンクを3つ以上入れた本文も断ります。

## 下書きとして保存する

まだ公開したくないときは、先頭の `---` で囲まれた部分に、次の1行を足します。

```yaml
draft: true
```

この状態で `main` に入れても、サイトの一覧にも作品ページにも出ません。

公開したくなったら、`draft: true` の行を削除するか、`draft: false` に書き換えて、もう一度コミットします。

手元で `npm run dev` しているときだけ、下書きも表示されます。ページの上に「下書き」と出ます。`npm run build` で作る公開サイトには含まれません。

下書きの見本が `src/content/stories/madobe-no-shokubutsu.md` に入っています。開いて、先頭の書き方を見てください。

## 作品を直す、削除する

- 直す: `stories` フォルダのファイルを開き、鉛筆アイコン（Edit）を押して保存し、Commit する
- 削除する: ファイルを開き、ゴミ箱アイコン（Delete）を押して Commit する

見本作品（`ame-no-heya.md`、`yuge-no-mukou.md`、`tsukiakari-01.md`、`tsukiakari-02.md`）も、同じ手順で削除できます。

## 公開が失敗したとき

**Actions** タブに赤い×が付いていたら、そのログを開きます。どのファイルの、どの項目が足りないかが出ます。多いのは次のどれかです。

- `title` や `date` や `description` を書き忘れている
- `series` と `episode` の片方だけを書いている
- `date` が `2026-12-01` の形になっていない

直して、もう一度 Commit すれば、公開をもう一度試みます。

## サイト名を変える

1. `src/config.ts` を開く
2. 鉛筆アイコンで編集する
3. `name`（サイト名）、`tagline`（小さな見出し）、`description`（紹介文）、`author`（著者名）を書き換える
4. Commit する

`author` はプライバシーポリシーの運営者名にも出ます。ペンネームで大丈夫です。

色味を変えたくなったときは、`src/styles/global.css` の先頭にある色の値を編集します。暗い画面用の色は、その少し下の `prefers-color-scheme: dark` にあります。サイトは、読んでいる人の OS がダークモードなら暗い色になります。

## 広告・アフィリエイト（あとから）

まだ何も表示されません。リンクを用意してから、次の手順で出します。

1. `src/config.ts` の下のほう、`affiliate` を開く
2. `enabled: false` を `enabled: true` に変える
3. `items` の中のコメント（`//` で始まる行）を外して、`title` と `text` と `url` を書く
4. Commit する

`enabled` が `false` のあいだ、または `items` が空のあいだは、ページのどこにも枠が出ません。出したあとは、作品ページとトップページの末尾に表示されます。

プライバシーポリシーには、アフィリエイトリンクと Cookie・アクセス解析についての下書きを入れてあります。実際にリンクや解析を置くときは、`src/pages/privacy.astro` の文章を、使っているサービスに合わせて書き換えてください。運営者の連絡先を求められたときも、このページに足します。

## 手元でプレビューする（やらなくても大丈夫）

GitHub の画面だけで作品は追加できます。文章の見え方を、公開前に自分のパソコンで確認したいときだけ、この手順を使います。

[Node.js 22 以上](https://nodejs.org/) をインストールしてから、ターミナルで次を実行します。

```bash
git clone https://github.com/akitomo693-boop/relax-stories.git
cd relax-stories
npm install
npm run dev
```

ブラウザで次のアドレスを開きます。

http://localhost:4321/relax-stories/

止めるときは、ターミナルで Ctrl + C を押します。

公開と同じ結果を確認したいときは、`npm run build` のあと `npm run preview` です。下書きは、この公開用のビルドには含まれません。

## フォルダの見方

普段いじるのは、上の2つだけです。

| 場所 | 中身 |
| --- | --- |
| `src/content/stories/` | 作品。1ファイルが1作品 |
| `src/config.ts` | サイト名、紹介文、著者名、広告のオンオフ |
| `src/pages/` | トップや「文庫について」などのページ |
| `src/styles/global.css` | 色と文字の大きさ |
| `.github/workflows/deploy.yml` | GitHub Pages へ公開する設定。通常は変更しません |
