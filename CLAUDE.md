# daily net.art（daily-net-art）

遊び心があり、Webの特性を活かしたアート作品（Rafaël Rozendaal 的なもの）を、毎日1つずつ紹介するページ。
Art Blocks や fxhash 的なジェネラティブアートは対象外。雰囲気の参考は Are.na、Tumblr、vvv.so。
この先は「絵画のように飾っておけるWebサイトのコレクションサイト」に育てる予定。

Next.js 16（App Router）+ Drizzle + Neon Postgres。公開先は Vercel（https://daily-net-art.vercel.app ）。セットアップと公開の手順は README.md を参照。

## 構成

- `src/app/(site)` … 公開ページ。`/`＝今日、`/d/YYYY-MM-DD`＝その日、`/w/ID`＝作品。`/random` は `src/app/random`
- `src/app/admin` … 管理画面。作品・出典の追加/編集/削除と、日付を指定した表示予定
- `src/db` … スキーマとクエリ。関数は `db` を引数で受け取る（テストでは PGlite を渡す）
- `src/lib` … 日付、認証、入力チェックなど。`src/lib/thumbnail` はサムネイルの撮影と画像のチェック
- `src/app/thumb/[id]` … サムネイル画像の配信
- `drizzle/` … マイグレーション。`src/db/schema.ts` を変えたら `npm run db:generate` で作る

## 日替わりのしくみ

- 日付は日本時間。初日は `START_DATE`（2026-12-22、作品は Silk）
- その日が最初に表示されたとき、公開中の作品から「最後に表示した日が最も古いもの（未表示が最優先）」を選び、`daily_picks` に保存する。一度決まった日は、作品を増やしても変わらない
- 作品を非公開にすると、今日以降の予定からは外れて選び直される。過去の日の記録は残るが、リンクは出ない
- 作品を削除すると、過去の日は「作品なし」になる。別の作品には置き換わらない
- 追加から14日以内の作品には「新着」が付く

## サムネイル

- 作品のサムネイルはサイトの画面キャプチャー。管理画面で任意の画像に変更できる。画像は `thumbnails` テーブル（`origin` が `capture` か `upload`）に入れる
- 作品の追加時と、URL の変更時に自動で撮る（`after()` で保存の後ろに実行）。自動の撮影は、アップロードした画像を置き換えない。編集画面の「撮り直す」だけが置き換える
- 画像がない作品は、これまでどおり色と図形の絵（`cardArt`）を表示する
- まとめて撮るときは `npm run capture`（`--retake` で自動キャプチャーも撮り直す）
- ブラウザは、手元では Google Chrome、Vercel 上では `@sparticuz/chromium`（Vercel 上での動作は、デプロイして「撮り直す」で確認する。手元では確認できない）
- 撮影用ブラウザの通信は、すべて `src/lib/thumbnail/guard-proxy.ts` の中継を通す。公開されたアドレスにしか接続させないので、撮影先のサイトがリダイレクトや名前解決で手元やサーバー内のアドレスを写させることはできない。この中継を外さない
- 画像のURLは `/thumb/ID?v=更新時刻`。画像を変えるとURLが変わるので、長期キャッシュしてよい。版が違うURLは今のURLへ転送する
- 公開中の作品と、過去に表示した作品の画像だけを誰でも見られる。それ以外（下書きなど）の画像は管理者だけ
- URL を変えた作品の古いキャプチャーは、保存時に消す（撮り直しに失敗しても、別のサイトの画像が残らないように）

## 認証

- 管理者は1人。`ADMIN_PASSWORD` でログインし、署名付き Cookie（7日間）で管理する。パスワードを変えると全セッションが切れる。ログアウトはそのブラウザの Cookie を消すだけ
- 管理画面のページと Server Action は、必ず先頭で `requireAdmin()` を呼ぶ
- ログインは同じIP（IPv6 は /64 単位）から15分に5回まで

## 旧版（claude.ai のアーティファクト）

- https://claude.ai/artifact/5paz9beemCX84ma85EjHsY （slug: `270974bd-fe38-472c-b6ef-e517e3dcc4d3`、オーナーのみ閲覧可）
- 新版には連動しない

## 既知の課題

- neal.fun の4件はボット対策の画面が出るため、自動では表示を確認できない（人がブラウザで見る）
- Tiny Awards の作品の多くは説明文が空
- サムネイルがない作品では、カード内のタイトルと右側の見出しで、作品名が重複して表示される
- ボット対策の画面や同意バナーが、そのままキャプチャーに写る作品がある（画像をアップロードして差し替える）

## 初期データ（`src/db/seed-data.json`）の方針

- 実際にブラウザで開いて、作品が見られると確認できたものだけを入れる。見られなくなったものは削除する
- 1人の作家は4件まで（テストで確認している）。Rozendaal に偏らないようにする
- 出典は、実際に作品を選んだものだけを `src/db/seed.ts` の `SEED_SOURCES` に足す

## 改善アイデア

- リンク切れの定期チェック
- 作品ごとの説明文、作者、年の補完
- 「飾る」ための常時表示版。iframe で全画面表示し、日替わりで切り替える

## 新着の追加（週1回の定期タスク）

- Claude アプリの定期タスク `weekly-net-art-drafts`（毎週土曜の朝、手元の Mac で動く）が、下記のソースから候補を探し、非公開の下書きとして登録する。公開するかどうかは管理者が決める
- 登録は必ず `npm run drafts -- add`（`scripts/drafts.ts`）で行う。このスクリプトは公開の状態では登録できない。この制限を外さない
- 履歴（確認済みの号、見送ったサイト）は `.drafts/history.md`。Git には入れない

## 作品を探すソース

- 小さく詩的なWeb: Tiny Awards（tinyawards.net）、Gossip's Web、Internet Phone Book、The HTML Review / Game Poems、HTML Energy、Neocities、Hotline Webring、XXIIVV webring、Are.na のチャンネル
- **Web Curios（webcurios.co.uk）を優先して見る**。毎週の記事の「Misc」の2節で、面白いサイトを1号に40件前後紹介している。記事そのものではなく、紹介されているサイトを作品として登録する
  - `https://webcurios.co.uk/feed/` に直近10号の全文が入っている。確認済みの号は `.drafts/history.md` に記録する
  - ツール、記事、写真賞、ゲームの移植、データ可視化も多いので、作品として成り立つものだけを選ぶ
- ニュースレター・投稿型メディア: Naive Weekly、Kottke.org、Waxy.org Links、MetaFilter、r/InternetIsBeautiful、Hacker News の Show HN
- 発見系サービス: The Useless Web、Cloudhiker、Wiby、Marginalia、Kagi Small Web
- 機関・アーカイブ: Rhizome Net Art Anthology / ArtBase、Whitney Artport（Sunrise/Sunset）、arebyte On Screen、The Wrong Biennale、Monoskop の Netart ページ
- 作家: Rozendaal（newrafael.com/websites/）、JODI、Olia Lialina、Jan Robert Leegte、Constant Dullaart、Evan Roth、Lynn Fisher、Neal Agarwal、Laurel Schwulst、Elliott Cost、Studio Moniker、Pippin Barr、エキソニモ / IDPW、谷口暁彦
- 注意: Glitch（glitch.me）は2025年7月にホスティングを終了しているため、そこにあった作品はWayback Machineで探す
