# daily net.art（daily-net-art）

遊び心のあるウェブアート作品を、毎日1つずつ紹介するサイト。Next.js + Neon（Postgres）で作り、Vercel で公開する。

## ローカルで動かす

Node.js 22 以上と Postgres（Neon の開発用ブランチか、ローカルの Postgres）が必要。

```bash
npm install
cp .env.example .env.local   # 値を入れる
npm run db:migrate           # テーブルを作る
npm run db:seed              # 作品134件を入れる（空のDBのときだけ動く）
npm run capture              # サムネイルがない作品の画面キャプチャーを撮る（Google Chrome が必要）
npm run dev
```

`.env.local` に本番DBの接続文字列を入れると、ローカルの管理画面での変更も本番に反映される。試すときは Neon の開発用ブランチを使う。

管理画面は `/admin`。パスワードは `ADMIN_PASSWORD` の値。

## サムネイル

作品のサムネイルは、サイトの画面キャプチャー（1280×800 の JPEG）。画像は Postgres の `thumbnails` テーブルに入り、`/thumb/作品ID` で配信する。

- 管理画面で作品を追加したとき、URL を変えたときに、自動で撮る。保存の後ろで動くので、表示されるまで少し時間がかかる
- 作品の編集画面の「サムネイル」で、撮り直しと、任意の画像（PNG・JPEG・WebP・GIF、2MBまで。大きい画像はブラウザで縮小してから送る）への変更ができる
- `npm run capture` は、サムネイルがない作品をまとめて撮る。`npm run capture -- --retake` は、自動で撮ったものも撮り直す。どちらも、アップロードした画像は置き換えない
- ボット対策の画面や同意バナーが写った作品は、編集画面から画像をアップロードして差し替える
- キャプチャーには、手元では Google Chrome、Vercel 上では `@sparticuz/chromium` を使う
- 撮影用のブラウザは、公開されたアドレスにしか接続できない（手元のネットワークやサーバー内部の画面が写るのを防ぐため）
- 非公開で、まだ一度も表示していない作品の画像は、管理者にしか見えない

## 作品の候補を下書きで追加する

`npm run drafts` は、見つけた作品を**非公開の下書き**として登録するスクリプト。公開は、管理画面で内容を見てから手で行う。

```bash
npm run drafts -- list               # 登録済みの作品の一覧（重複の確認用）
npm run drafts -- preview URL URL…   # 画面キャプチャーを .drafts/previews に撮る（DBは変えない）
npm run drafts -- add FILE.json      # 下書きとして登録し、サムネイルを撮る
```

- 1回に10件まで。登録済みのURLと、すでに4件ある作家の作品は飛ばす。入力の形は `src/lib/drafts.ts` を参照
- 接続先は `.env.local` のDB
- 毎週土曜の朝に、Claude アプリの定期タスク `weekly-net-art-drafts` がこれを使って候補を登録する。タスクは手元の Mac で動き、確認済みの号などの履歴は `.drafts/history.md`（Git の対象外）に残す

## Vercel に公開する

公開先は https://daily-net-art.vercel.app （Vercel の `r21nomi` チーム、DB は `daily-web-art-db`、シンガポール）。
旧URL（daily-web-art.vercel.app）は新しいURLへ転送される。
GitHub のリポジトリ（`r21nomi/daily-net-art`）と連携していて、`main` にマージすると本番に自動でデプロイされる。プルリクエストにはプレビューのデプロイが作られる。
手元から直接デプロイするときは `vercel --prod`。以下は最初から作り直すときの手順。

1. `vercel link` でプロジェクトを作る（または GitHub リポジトリを Vercel に読み込む）
2. Vercel の Storage から Neon を追加する。`DATABASE_URL` と `DATABASE_URL_UNPOOLED` が自動で入る
3. `ADMIN_PASSWORD` と `SESSION_SECRET` を Vercel の環境変数に登録する
4. 本番の接続文字列を使って `npm run db:migrate`、`npm run db:seed`、`npm run capture` を1回ずつ実行する
5. `vercel --prod`

マイグレーションはビルド時には動かない。スキーマを変えたら、`main` へのマージ（＝本番へのデプロイ）の前に `npm run db:migrate` を実行する。

## テスト

```bash
npm run lint
npm run typecheck
npm test
E2E_DATABASE_URL=postgres://... npm run test:e2e
```

E2E はデータを書き換えるので、`E2E_DATABASE_URL` には空の使い捨てDBを指定する。Google Chrome が必要。
