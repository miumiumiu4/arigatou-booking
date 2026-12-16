// お店ごとの予約ページを作る（12/18 全体テスト用）。
//   node shop-kata/build.mjs   →  shop/<slug>/index.html（8社）と shop/index.html（一覧）
// 土台は welcome-test/index.html（○×・仮押さえ・C999 の aki.book が入った試しページ）。
// 中の仕組みは全店共通のまま、表（店名・写真・紹介・エリア）だけをお店ごとに差し替える。
// 予約は今までどおり C999 の台帳1か所に入り、メモの先頭に【受付店】が付く（どのお店のページから来たか分かる）。
// 本番の welcome/ には何もしない。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHOPS } from './shops.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = readFileSync(join(ROOT, 'welcome-test/index.html'), 'utf8');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsq = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

// 1か所だけ当たることを確かめてから差し替える（土台が変わったら止まる）
function swap(html, from, to, label) {
  const n = html.split(from).length - 1;
  if (n !== 1) throw new Error(`[${label}] ${n} か所に当たった（1か所のはず）: ${from.slice(0, 60)}`);
  return html.replace(from, () => to);
}

const CSS = `
  .shopcard { background: #fff; border-radius: 14px; overflow: hidden; margin: 12px 12px 4px; box-shadow: 0 1px 4px rgba(0,0,0,.12); }
  .shopcard .shopimg { display: block; width: 100%; height: auto; }
  .shopcard .shopthumbs { display: flex; gap: 6px; padding: 6px 6px 0; }
  .shopcard .shopthumbs img { flex: 1; min-width: 0; height: 90px; object-fit: cover; border-radius: 8px; }
  .shopcard .shopbody { padding: 14px 16px 16px; }
  .shopcard .shopcatch { margin: 0 0 4px; color: var(--accent-dark); font-weight: 700; font-size: 15px; line-height: 1.5; }
  .shopcard h1 { margin: 0 0 8px; font-size: 21px; line-height: 1.35; }
  .shopcard .shopintro { margin: 0 0 10px; font-size: 15px; line-height: 1.75; }
  .shopcard .shopfeat { margin: 0 0 12px; padding: 0; list-style: none; }
  .shopcard .shopfeat li { position: relative; padding: 0 0 4px 22px; font-size: 14px; line-height: 1.6; }
  .shopcard .shopfeat li::before { content: '✓'; position: absolute; left: 2px; color: var(--accent-dark); font-weight: 700; }
  .shopcard dl { display: grid; grid-template-columns: 5.5em 1fr; gap: 4px 8px; margin: 0 0 10px; font-size: 14px; line-height: 1.6; }
  .shopcard dt { color: var(--muted); }
  .shopcard dd { margin: 0; }
  .shopcard .shopnote { margin: 0 0 4px; padding: 8px 10px; background: #fff8e6; border-radius: 8px; font-size: 13px; line-height: 1.6; }
  .shopcard .shopsrc { margin: 6px 0 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
`;

function card(s) {
  const [hero, ...rest] = s.photos;
  const thumbs = rest.length
    ? `<div class="shopthumbs">${rest.map((p) => `<img src="img/${esc(p.file)}" alt="${esc(p.alt)}" loading="lazy">`).join('')}</div>`
    : '';
  return `
    <!-- お店の紹介（shop-kata/shops.mjs から。テスト用） -->
    <section class="shopcard" aria-label="${esc(s.name)}のご紹介">
      <img class="shopimg" src="img/${esc(hero.file)}" alt="${esc(hero.alt)}">
      ${thumbs}
      <div class="shopbody">
        <p class="shopcatch">${esc(s.catch)}</p>
        <h1>${esc(s.name)}</h1>
        <p class="shopintro">${esc(s.intro)}</p>
        <ul class="shopfeat">${s.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
        <dl>
          <dt>対応エリア</dt><dd>${esc(s.area)}</dd>
          <dt>拠点</dt><dd>${esc(s.base)}</dd>
          <dt>受付時間</dt><dd>${esc(s.hours)}</dd>
        </dl>
        <p class="shopnote">料金は下のご予約フォームの金額で承ります。ご予約の受付とご連絡は、ありがとうシステムの予約デスクが行います。</p>
        <p class="shopsrc">写真・紹介：${esc(s.source)}より（テスト用の仮ページです）</p>
      </div>
    </section>
`;
}

function build(s) {
  let h = BASE;
  const L = s.slug;
  h = swap(h, '<!-- このファイルは welcome-test/build.mjs が welcome/index.html から作る。直接直さない。 -->',
    '<!-- このファイルは shop-kata/build.mjs が welcome-test/index.html から作る。直接直さない。 -->', L);
  h = swap(h, '<title>【テスト】エアコンクリーニングのご予約｜ありがとうエアコンお掃除専門店</title>',
    `<title>【テスト】エアコンクリーニングのご予約｜${esc(s.name)}</title>`, L);
  h = swap(h, '<meta name="description" content="ありがとうエアコンお掃除専門店のご予約ページ。',
    `<meta name="description" content="${esc(s.name)}のご予約ページ。`, L);
  h = swap(h, '</style>\n</head>', CSS + '</style>\n</head>', L);
  h = swap(h, /<div class="testband" role="note">[^\n]*<\/div>/.exec(h)[0],
    `<div class="testband" role="note">テスト用のページです（${esc(s.short)}）<small>12/18 の全体テスト用です。本番の予約台帳には入りません。C999 につないだ時だけ、テスト用の台帳に入り、確認メールが届きます。</small></div>`, L);
  h = swap(h, '<span class="name">【テスト】ありがとうエアコン</span>', `<span class="name">【テスト】${esc(s.short)}</span>`, L);
  h = swap(h, '<main>\n    <div class="chat" id="chat"', '<main>\n' + card(s) + '    <div class="chat" id="chat"', L);
  h = swap(h, '<footer>ありがとうエアコンお掃除専門店 ☎ <a href="tel:08041772272">080-4177-2272</a><br>',
    `<footer>${esc(s.name)}<br>ご予約の受付：ありがとうシステム予約デスク ☎ <a href="tel:08041772272">080-4177-2272</a><br>`, L);
  h = swap(h, '<!-- welcome-test/ からも同じ部品を読むので ../welcome/ から -->\n<script src="../welcome/thanks-data.js"></script>\n<script src="../welcome/thanks.js"></script>',
    '<!-- shop/<お店>/ からも同じ部品を読むので /welcome/ から -->\n<script src="/welcome/thanks-data.js"></script>\n<script src="/welcome/thanks.js"></script>', L);
  h = swap(h, "page: 'welcome-test', source:", `page: 'shop-${jsq(L)}', source:`, L);
  h = swap(h, "'ご覧いただきありがとうございます。エアコンクリーニングのご予約でよろしいですか？'",
    `'ご覧いただきありがとうございます。${jsq(s.name)}です。エアコンクリーニングのご予約でよろしいですか？'`, L);
  // どのお店のページから来たかを、台帳のメモの先頭に残す（C999 は変えない）
  const mark = `【受付店】${s.name}（${s.code}）／お店ページ`;
  h = swap(h, "    note = '【希望日】第1 ' + data.date1 + ' ／ 第2 ' + data.date2 + ' ／ 第3 ' + data.date3 + '\\n' + note;\n",
    "    note = '【希望日】第1 ' + data.date1 + ' ／ 第2 ' + data.date2 + ' ／ 第3 ' + data.date3 + '\\n' + note;\n" +
    `    note = '${jsq(mark)}' + '\\n' + note;\n`, L);
  h = swap(h, "src: 'welcome-test' + (cfg.source ? '?' + cfg.source : '')",
    `src: 'shop-${jsq(L)}' + (cfg.source ? '?' + cfg.source : '')`, L);
  return h;
}

for (const s of SHOPS) {
  for (const p of s.photos) {
    if (!existsSync(join(ROOT, 'shop', s.slug, 'img', p.file))) throw new Error(`写真がない: shop/${s.slug}/img/${p.file}`);
  }
  mkdirSync(join(ROOT, 'shop', s.slug), { recursive: true });
  writeFileSync(join(ROOT, 'shop', s.slug, 'index.html'), build(s));
  console.log('作った: shop/' + s.slug + '/index.html');
}

// 一覧（テストの案内用。?aki= は各自が付ける：ウェブアプリのIDはリポジトリに置かない）
const list = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex,nofollow">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>【テスト】お店ごとの予約ページ一覧</title>
<style>body{font-family:system-ui,sans-serif;max-width:640px;margin:24px auto;padding:0 16px;line-height:1.7;color:#1f2328}a{color:#0969da}li{margin:6px 0}small{color:#5b6470}</style>
</head>
<body>
<h1>【テスト】お店ごとの予約ページ</h1>
<p>12/18 の全体テスト用です。本番の予約台帳には入りません。○×（空き）は、案内のリンク（末尾に ?aki=… が付いたもの）から開いた時だけ出ます。</p>
<ul>
${SHOPS.map((s) => `<li><a href="/shop/${s.slug}/">${esc(s.name)}</a> <small>（${s.code}）</small></li>`).join('\n')}
</ul>
</body>
</html>
`;
writeFileSync(join(ROOT, 'shop', 'index.html'), list);
console.log('作った: shop/index.html');
