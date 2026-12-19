# SushiSeedSearch

[![CI](https://github.com/pizzmash/SushiSeedSearch/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/pizzmash/SushiSeedSearch/actions/workflows/ci.yml)

[『にぎって！お寿司』](https://store.steampowered.com/app/3738720/Make_it_Sushi/?l=japanese)のスコアアタック用シード検索・乱数調整ツールです。

![乱数調整の検索結果](docs/opening.png)

[使い方](docs/guide.md) · [テスト](docs/deployment.md#ローカルテスト) · [デプロイ](docs/deployment.md)

## ローカル起動

Linux x86-64（WSL 可） / Node.js 24

```sh
git clone https://github.com/pizzmash/SushiSeedSearch.git
cd SushiSeedSearch
npm ci
npm run build
npm run dev
```

[http://127.0.0.1:4173](http://127.0.0.1:4173)
