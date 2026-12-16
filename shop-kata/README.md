# お店ごとの予約ページ（12/18 全体テスト用）

- 作り方：`node shop-kata/build.mjs`（`welcome-test/index.html` を土台に、`shop/<slug>/index.html` を8社分と一覧 `shop/index.html` を作る）
- 中身：`shop-kata/shops.mjs`（店名・紹介・エリア・写真のファイル名）。写真は `shop/<slug>/img/` に直接置く。
- 仕組みは全店共通（○×・仮押さえ・C999 の aki.book）。予約メモの先頭に `【受付店】店名（店舗コード）／お店ページ` が付く。
- 料金は全店共通の表（8,900円〜）。各社の掲載料金は使っていない。
- `test` という名前のフォルダは Cloudflare の組み立て（tools/cf-build.sh）で落とされるので使わない。
- noindex（ページ内＋ `_headers` の `/shop/*`）。写真と紹介文は各社のホームページ等から借りた仮のもの。公開前に各店の了承が要る。

## 写真の出どころ
| お店 | ファイル | 出どころ |
|---|---|---|
| cleaning-base | hero.png | https://i7lqv.hp.peraichi.com/ トップ画像 |
| cleaning-base | work1.png | https://i7lqv.hp.peraichi.com/ エアコン洗浄画像 |
| cleaning-base | work2.png | https://i7lqv.hp.peraichi.com/ エアコン分解画像 |
| acy | hero.png | https://acy-lp1.hp.peraichi.com/ (トップ画像) |
| seikatsu-kukan | hero.png | https://peraichi.com/landing_pages/view/seikatsukukan/ (トップ画像) |
| arigatou | hero.png | https://peraichi.com/landing_pages/view/arigatouacosouji1m/ (トップ画像) |
| taskal | hero.png | https://meetsmore.com/p/XwMR215qrnEycVMo (ミツモアのプロフィール写真1枚目) |
| micchan | hero.png | https://meetsmore.com/p/aX4FDwy8E8F5ppuo (ミツモアのプロフィール写真1枚目) |
| hotline | hero.png | https://meetsmore.com/p/ZzcWJIXhJfJPLZih (ミツモアのプロフィール写真) |
| plus-alpha | hero.png | https://meetsmore.com/p/ZyKajTMsuQf389My (ミツモアのプロフィール写真1枚目。くらしのマーケットは人間確認画面で止まったので未取得) |
