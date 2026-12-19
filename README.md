![SushiSeedSearch](docs/banner.svg)

<div align="center">

**最初の4皿から、次の一手まで。**

『にぎって！おすし』の1人用スコアアタックで、注文からシードを照合し、<br>
再挑戦で届く局面を比較して、本番の動きを予習できる非公式ツールです。

[![Tests](https://github.com/pizzmash/SushiSeedSearch/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/pizzmash/SushiSeedSearch/actions/workflows/ci.yml)
[![WebGPU](https://img.shields.io/badge/WebGPU-WGSL-8c83ef?style=flat-square)](web/core/opening.wgsl)
[![WebAssembly](https://img.shields.io/badge/WebAssembly-C%2B%2B17-6552da?style=flat-square)](engine/)
[![Privacy](https://img.shields.io/badge/計算と画像認識-端末内で完結-22865d?style=flat-square)](#データの扱い)

[**起動する**](#ローカルで起動)　 · 　[見本で試す](#見本で試す)　 · 　[実機で使う](#実機で使う)　 · 　[開発と検証](#開発と検証)

</div>

![Foresightの探索結果。2皿と再挑戦1回で届く局面と、本番の初期注文を表示](docs/foresight.png)

## 見本で試す

ゲーム機が手元になくても、照合から本番までを一通り試せます。

1. **注文の照合** で「見本の注文を入れる」→「初戦を照合」。練習用の照合記録から候補が2件出ます。
2. **サーモン・サーモン・イワシ** で始まる行を選び、「乱数調整へ」を開きます。
3. **Foresight** で再挑戦 **1回**、合計 **2皿** を指定して「探索する」。5局面のうち、皿1を2回完成して1回再挑戦すると、基準 **8,580点** の局面に届きます。
4. **手順を予習** で追加注文を確認し、「本番」に切り替えます。矢印キーで一手ずつ進めます。

> [!TIP]
> 手順だけなら「予習の見本」を開くとすぐに始められます。予習を進めても、照合中の乱数位置は動きません。

## 実機で使う

<table>
  <tr>
    <th width="33%">1　注文を入力</th>
    <th width="33%">2　実機と照合</th>
    <th width="33%">3　本番を予習</th>
  </tr>
  <tr>
    <td><img alt="左からネタを選んで12貫を入力" src="docs/mobile-orders.png"></td>
    <td><img alt="再挑戦後の注文を確認する案内" src="docs/mobile-guide.png"></td>
    <td><img alt="皿の完成と次の注文を予習" src="docs/mobile-study.png"></td>
  </tr>
</table>

**起動直後**　初回ヘルプを終えた状態で、タイトルから1人用スコアアタックへ直接進みます。最初の4皿が揃ったら、何も作らずポーズ。左から12貫を入力します。紫の注文枠が4つ見えるスクリーンショットも使えます。読み取った絵を確認し、違うネタをタップして修正してください。

**候補が複数あるとき**　何も作らず同じモードで再挑戦し、次の注文と一致する行を選びます。候補が絞れたら「乱数調整」で、再挑戦できる回数と作ってもよい合計皿数を指定します。

**調整中**　指定の皿を完成させてから次の注文が出るまで待ち、絵が一致したら進みます。シャリ補充は届いた時点で記録します。目当ての4皿が出たら調整完了です。

### どんな局面を選ぶか

| | 暗記なし | Foresight |
|---|---|---|
| こんなときに | 目の前の注文を見て自由に遊ぶ | 提供順を予習して記録を狙う |
| 評価方法 | 判断時間を変えた3ペース | 12種類の探索設定と160通りの開始時計 |
| 再挑戦の上限 | 500回 | 30回 |
| 調整皿の合計上限 | 30皿 | 10皿 |

「暗記なし」では**最初のシャリ14貫を仕込みなしで使えるか**を優先できます。初期注文は12貫なので、追加注文の出方も重要です。マグロ・サーモン・イカを減らしたいときは、「切り身の少なさ」を「試合全体」または「初期4皿」に切り替えます。

<details>
<summary><b>探索例を見る</b>　再挑戦100回・合計20皿で7,863局面を比較</summary>

![最初の14貫と切り身の割合を比べる画面](docs/search.png)

この例では、3ペースとも仕込みなしで14貫に届いた局面が11件あります。緑が初期注文、紫が追加注文です。試合全体の比率には時間切れ時の未提供分も含みます。

</details>

### まな板の途中に入った注文も、ひと続きに

![マグロを6枚切る間に届く追加注文を示したタイムライン](docs/timeline.png)

**56.6秒からマグロを6枚。** 3枚目のあと、58.8秒に皿2が入れ替わります。まな板を離れる必要はありません。タイムラインでは6枚を一手にまとめ、途中の注文を同じ手に表示します。

<details>
<summary><b>変化表を見る</b>　切る前の在庫、切り身、シャリ、海苔を一手ごとに確認</summary>

![注文と在庫の変化。マグロは切る前が10から4、切り身が0から6に](docs/inventory.png)

「1動作ずつ」で切った枚数ごとに追えます。タイムラインと縦一覧を切り替えても、今見ている位置を保持します。

</details>

## よくある質問

<details>
<summary><b>本番の順番も覚える必要がありますか？</b></summary>

「暗記なし」では、調整中だけ案内どおりに進め、本番は自由に遊べます。シミュレーションでは同じネタを続け、残り1貫の皿を優先します。ペースは1回の判断に＋0.15秒、＋0.30秒、＋0.45秒の3通りです。すべての提供順を試しているわけではなく、皿を完成させる順や補充時刻で注文が変わることがあります。

</details>

<details>
<summary><b>プレイ後に乱数位置がずれたら？</b></summary>

ゲームを起動したまま次の試合を始め、「現在位置を再計算」に新しい初期4皿を入力します。直前の試合の操作記録は不要です。前回から進んだ1〜100試合を指定でき、最短の消費位置から65,536通りを調べます。複数の候補が残ったら、案内に沿ってもう一度再挑戦してください。

ゲームを起動し直したり別モードを経由したりした場合は、起動直後の手順から照合してください。

</details>

<details>
<summary><b>GPUがない端末でも使えますか？</b></summary>

初戦の照合は32ビット全域の4,294,967,296通りを調べます。WebGPUを利用できない場合はWebAssembly SIMDとWeb WorkerでCPU照合に切り替わります。端末によって数分かかる場合があります。照合を中止しても入力した12貫は残ります。

局面の探索と試合の採点はWebAssemblyで実行します。「ここまでで選ぶ」で採点済みの局面から選べます。

</details>

### データの扱い

スクリーンショットはブラウザのメモリ内で処理します。照合履歴・選んだ手順・探索設定はこのサイトの `localStorage` に保存します。画像やシードを計算サーバーに送信する処理はありません。履歴を消すには「最初から」を使います。

> [!NOTE]
> 基準はSteam版 build 18604436 の1人用スコアアタックです。Switch版での一致は実際の注文で確認してください。得点と時刻はシミュレータの試算で、操作の自動化や実機の得点保証はありません。

## ローカルで起動

Node.js 24、Bash、Linux x86-64 または WSL を使います。初回ビルドではWASI SDK 35の公式配布物を取得し、SHA-256を確認します。

```sh
git clone https://github.com/pizzmash/SushiSeedSearch.git
cd SushiSeedSearch
npm ci
npm run build
npm run dev
```

[127.0.0.1:4173](http://127.0.0.1:4173/) を開きます。ほかの環境では `WASI_SDK_PATH` にインストール済みのSDKを指定できます。ビルド後の `dist/` が配布用の静的ファイル一式です。

## 開発と検証

```sh
npx playwright install --with-deps --only-shell chromium firefox webkit
npm run check
npm run test:touch
```

- [照合](web/core/opening.js)　WebGPUとCPUを切り替え、検出したシードから注文を再生成します。
- [調整](web/core/frontier.js)　実際の皿完成と再挑戦で届く経路を探索します。
- [採点](engine/)　60 Hzのキッチン、在庫、補充と遅延加点をシミュレートします。
- [予習](web/core/study.js)　選んだ手順をもう一度再生し、注文と在庫を関連付けます。

PRでは[GitHub Actions](.github/workflows/ci.yml)で計算と画面操作をテストします。Chromiumで一連の操作を、FirefoxとWebKitでタッチ操作や画面幅ごとの表示を確認します。`main` へのマージ後は、テストに合格した同じ成果物をCloudflare Pagesへ公開します。[初回の設定と検証方法](docs/deployment.md)

---

<div align="center">

[不具合を報告](https://github.com/pizzmash/SushiSeedSearch/issues/new)　 · 　[テスト結果](https://github.com/pizzmash/SushiSeedSearch/actions)　 · 　[先頭へ戻る](#top)

</div>
