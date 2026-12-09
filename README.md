# Dance zone VIVACE — スタイルC 改造版2（dinggao フル活用）

`plainfield-dev/dance-zone-vivace-mature2`（スタイルC 改造版）を土台に、Isaac 配色（Gesso 50 / 白 / Gesso 100 / Linen 100 / Carbon 950 / 単一アクセント Cobalt 600・黒ピル決定ボタン・パステルバッジ）と文言・写真・音9種＋BGM・Zen Maru Gothic・アーチ写真＆コラージュを完全継承しつつ、**dinggao（定稿）の質感と動きを全面適用**した第3版です。

- 公開URL（GitHub Pages）: https://plainfield-dev.github.io/dance-zone-vivace-mature3/
- 土台リポジトリ（無改変）: https://plainfield-dev.github.io/dance-zone-vivace-mature2/
- 元のスタイルC（無改変）: https://plainfield-dev.github.io/dance-zone-vivace-mature/

## 適用した dinggao 設計言語の主な要素

- **指数減衰・不足減衰バネ・イージング**: `damp(k, dt) = 1 - exp(-k * min(dt, 0.05))`、減衰比 ζ ≈ 0.60〜0.68 の不足減衰スプリング、`cubic-bezier(0.22, 1, 0.36, 1)` と `smootherstep`
- **速度連動ストレッチ**: 移動速度に応じて最大 +24% / −8.5% まで伸縮（ドックレンズ・グーイータブ・カードデッキ・磁気CTA）
- **光学ガラス（外部ライブラリ不使用）**: `backdrop-filter` + 縁の屈折ベゼル + RGB色収差フリンジ（1.14 / 1.00 / 0.86 分散） + 鏡面ハイライト + 冷色の透過影
- **モバイル下部ドック型凸レンズ**: アイコン上を1個の凸レンズがスプリング横移動（レンズ内約11.5%拡大、縁の屈折幅約25.5px相当、タップ＆横スライド対応）
- **偏光透かし（Polarized Glass Reveal）**: ヒーローおよびセクション背景の超低コントラスト透かしが、ポインター／スクロール／5.6秒周期のガラスレンズ越しに鮮明に浮かび上がる演出
- **グーイー（液体）タブ**: ページ内ナビ・料金カテゴリ切替・月間カレンダー・イベント切替で、選択ピルが液体のように伸びて移動
- **磁気CTA**: 体験予約・電話などの主要ボタンがガウス減衰でポインターに吸着し、表面に鏡面光が5.4秒周期で流れる
- **オドメーター式数字カウンター**: 料金・口コミ評価/件数・体験時間などを桁ごと60ms遅延の縦回転ドラムで表示
- **スプリングカードデッキ**: 実在のGoogle口コミ5件を重ねたカードデッキ化（スワイプ／タップ／キーボード／一覧切替対応）
- **屈折進捗リング**: スクロール位置とセクション到達ノッチを光学ガラスリングで表示

## 構成

```text
index.html    ホーム
lesson.html   レッスンと料金・ご新規様割・スケジュール・月間カレンダー・ルーティーン・体験の流れ・FAQ
trial.html    体験レッスンの流れ
events.html   イベント情報
access.html   アクセス・道順マップ・ご予約
css/          tokens.css → base.css → components.css → pages.css
js/           dinggao.js / main.js / calendar.js / back.js / sound.js
assets/       写真・ロゴ・SVG・BGM
```

`noindex` を設定しています。
