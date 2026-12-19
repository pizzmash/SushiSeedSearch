# Cloudflare Pages への公開

SushiSeedSearch は静的サイトです。Cloudflare Pages の Direct Upload を使い、[GitHub Actions](../.github/workflows/ci.yml) が検証した `dist/` をそのまま公開します。Cloudflare 側で Git 連携やビルド設定を追加する必要はありません。

## 初回セットアップ

1. 公開に使う Cloudflare アカウントの [Account ID](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/) を確認します。
2. [Cloudflare のトークン作成画面](https://dash.cloudflare.com/profile/api-tokens) でカスタムトークンを作成します。権限は **Account → Cloudflare Pages → Edit**、対象は公開先のアカウントだけにします。
3. [GitHub の Actions secrets](https://github.com/pizzmash/SushiSeedSearch/settings/secrets/actions) で次の2つを **Repository secrets** に登録します。値はコードやログ、Issue に書かないでください。

| 名前 | 値 |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | 公開先の Account ID |
| `CLOUDFLARE_API_TOKEN` | Pages の編集トークン |

4. `main` にマージします。すでにマージ済みなら、[Test and publish](https://github.com/pizzmash/SushiSeedSearch/actions/workflows/ci.yml) の **Run workflow** で `main` を選びます。
5. 初回は [scripts/pages.js](../scripts/pages.js) が `sushiseedsearch` プロジェクトを用意します。公開先の URL は **Cloudflare Pages** ジョブのログで確認します。プロジェクト名と割り当てられたサブドメインが異なる場合があります。

## ワークフロー

| イベント | テスト | 本番公開 |
|---|---|---|
| `main` 宛ての PR | 実行 | なし |
| `main` の更新 | 実行 | 成功後のみ |
| 手動実行 | 実行 | `main` の成功後のみ |

PR では認証情報を使いません。本番用の権限は公開ステップだけに渡します。シークレットが不足している場合は設定確認ジョブが警告を出し、公開ジョブはスキップされます。テストの成功と公開の完了は個別に確認できます。

## ローカルテスト

[ローカル起動の準備](../README.md#ローカル起動)を済ませてから実行します。初回ビルドで WASI SDK 35 を取得します。インストール済みの SDK を使う場合は `WASI_SDK_PATH` を指定します。

```sh
npx playwright install --with-deps --only-shell chromium firefox webkit
npm run check
npm run test:touch
```

`npm run check` でシミュレータと Chromium、`npm run test:touch` で Firefox と WebKit をテストします。

## 検証

- **Simulator and browser** でシード照合・再挑戦・目標到達・在庫・再読込を確認します。WebGPU のコードは Chromium のソフトウェアアダプターで、符号境界や再抽選を含む小さな区間を CPU 版と比較します。
- **Cloudflare Pages** が完了したら、公開 URL の「予習の見本」を開き、画面に 8,580 点と出ることを確認します。
- 本番で機器の GPU を試す場合は、見本のボタンを使わず12貫を入力します。「照合の詳細」で WebGPU と CPU のどちらで照合したかを確認できます。
- 追加のローカル検証は `SUSHI_CHECK_MORE=1 SUSHI_CHECK_SIZES=1 npm run test:browser` で実行できます。ゲームの画像はテストに同梱していません。

## トラブルシューティング

- **403**　トークンの有効期限、対象アカウントと Pages の編集権限を確認します。
- **既存プロジェクトとの競合**　同名の Git 連携プロジェクトや別の本番ブランチを見つけると停止します。公開先を変える場合は初期化スクリプトとワークフローのプロジェクト名を揃えます。
- **Wasm の読み込み失敗**　`dist/` 全体と `_headers` を配信し、`.wasm` のレスポンスが `application/wasm` になっていることを確認します。

[Cloudflare 公式の Direct Upload 手順](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/) ・ [静的アセットのヘッダー設定](https://developers.cloudflare.com/pages/configuration/headers/)
