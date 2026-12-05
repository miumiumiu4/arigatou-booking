// welcome/index.html（本番）から welcome-test/index.html（テスト版）を作る。
//   node welcome-test/build.mjs          … 作り直す
//   node welcome-test/build.mjs --check  … 作り直した結果と今のファイルが同じか確かめる（違えば終了コード1）
// 本番のページは一切書き換えない。見た目と動きは本番と同じで、変えるのは下の「置き換え」だけ。
// 本番の形が変わって置き換えが当たらなくなったら、ここで止まって知らせる（黙って本番へ送る版を作らない）。
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '../welcome/index.html'), 'utf8');
const { TEST_GAS_URL, AKI_URL = '' } = JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'));
// 空きの○×（予約デスクと連動）の試し：AKI_URL は C999 などのデスクのウェブアプリ。本番の予約 GAS は入れられない
if (AKI_URL && (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(AKI_URL) || PROD_GAS_RE().test(AKI_URL))) {
  throw new Error('config.json の AKI_URL がおかしい: ' + AKI_URL);
}
function PROD_GAS_RE() { return /https:\/\/script\.google\.com\/macros\/s\/AKfycbwzgjuZ_[A-Za-z0-9_-]+\/exec/; }
const FIX_PART = readFileSync(join(here, 'fix1205-part.js'), 'utf8');
const AKI_PART = readFileSync(join(here, 'aki-part.js'), 'utf8').replace('__AKI_URL__', JSON.stringify(AKI_URL)).replace('__AKI_PROD_RE__', PROD_GAS_RE().toString());
const PROD_GAS = /https:\/\/script\.google\.com\/macros\/s\/AKfycbwzgjuZ_[A-Za-z0-9_-]+\/exec/;
if (TEST_GAS_URL && (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(TEST_GAS_URL) || PROD_GAS.test(TEST_GAS_URL))) {
  throw new Error('config.json の TEST_GAS_URL がおかしい（本番の受け口は入れられない）: ' + TEST_GAS_URL);
}

const BAND_CSS = `
  .testband { background: #ffd400; color: #1f2328; font-weight: 700; font-size: 14px; line-height: 1.5; padding: 8px 16px; text-align: center; }
  .testband small { display: block; font-weight: 400; font-size: 12px; }
  .testsent { margin-top: 12px; text-align: left; font-size: 12px; }
  .testsent pre { white-space: pre-wrap; word-break: break-all; background: #f6f8fa; padding: 8px; border-radius: 8px; max-height: 50vh; overflow: auto; }
  /* 空きの○×（予約デスクと連動・テスト版だけ） */
  .bk .akibox { background: #eef7ff; border: 2px solid #4a90d9; border-radius: 12px; padding: 4px 12px 12px; margin-top: 12px; }
  .bk .akihead { font-weight: 800; font-size: 16px; margin: 8px 0 4px; }
  .bk .akidemo { background: #ffd400; border-radius: 8px; padding: 4px 8px; font-size: 12px; font-weight: 700; margin: 4px 0; }
  .bk .akihint, .bk .akinote { font-size: 13px; color: var(--muted); margin: 6px 0; }
  .bk .akitbl { width: 100%; border-collapse: collapse; table-layout: fixed; background: #fff; border-radius: 8px; overflow: hidden; }
  .bk .akitbl th, .bk .akitbl td { border: 1px solid var(--line); text-align: center; padding: 4px 2px; font-size: 13px; }
  .bk .akitbl thead th { background: #f3f6fa; font-weight: 700; font-size: 12px; line-height: 1.3; }
  .bk .akitbl thead th small { font-weight: 400; color: var(--muted); }
  .bk .akitbl tbody th { font-weight: 700; white-space: nowrap; }
  .bk .akitbl th.sun { color: #e03131; } .bk .akitbl th.sat { color: #1c7ed6; }
  .bk .akio { width: 100%; min-height: 40px; border: 2px solid #e8590c; background: #fff; color: #e8590c; font-weight: 900; font-size: 18px; border-radius: 8px; cursor: pointer; padding: 0; }
  .bk .akio.on { background: #e8590c; color: #fff; font-size: 13px; }
  .bk .akix { color: #adb5bd; background: #f8f9fa; }
  .bk .akipager { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; gap: 8px; }
  .bk .akipager button { border: 1px solid #c5ccd4; background: #fff; border-radius: 8px; padding: 6px 10px; font-size: 13px; }
  .bk .akipager button:disabled { opacity: .35; }
  .bk .akiarrnote { background: #fff4e6; border-left: 4px solid #c2410c; padding: 6px 8px; margin: 6px 0; font-size: 14px; }
  .bk .akiarr { font-weight: 800; color: #c2410c; font-size: 15px; }
  .bk .akitbl thead th .akiarr { font-size: 12px; }
  .bk .akipicked { background: #fdeee2; border-radius: 8px; padding: 8px 10px; margin-top: 8px; font-size: 14px; }
  .bk .akilink { display: block; width: 100%; margin-top: 8px; background: none; border: 1px dashed #4a90d9; color: #1c5fa8; border-radius: 8px; padding: 8px; font-size: 13px; }
  /* 12/5 テストの意見：必須の色・入力ミスの出し方（テスト版だけ） */
  .bk .fxmust { background: #fffbe0; }
  .bk .fxmustbox { background: #fffbe0; border-radius: 10px; padding: 8px 10px; }
  .bk label small.req { margin-left: 2px; }
  .bk .fxbad, .bk .fxmust.fxbad { border: 2px solid #e03131 !important; background: #fff5f5; }
  .bk .radios.fxbad, .bk .row-item.fxbad { border-radius: 10px; padding: 6px 8px; }
  .bk .fxerr { color: #e03131; font-weight: 700; font-size: 14px; margin: 4px 0 0; }
  @keyframes fxblink { 0%, 100% { box-shadow: 0 0 0 0 rgba(224,49,49,0); } 50% { box-shadow: 0 0 0 5px rgba(224,49,49,.75); } }
  .bk .fxblink { animation: fxblink .6s ease-in-out 3; }
  .bk .unknownrow { display: flex; align-items: flex-start; gap: 8px; margin: 8px 0 0; padding: 10px 12px; border: 2px solid #e8590c; border-radius: 10px; background: #fff7f0; font-weight: 700; font-size: 15px; }
  .bk .unknownrow input { width: 22px; height: 22px; padding: 0; flex: 0 0 auto; margin-top: 1px; accent-color: #e8590c; }
  .bk .unknownnote { background: #fff4e6; border-left: 4px solid #c2410c; padding: 8px 10px; margin: 6px 0 0; font-size: 14px; }
  .bk .mailnote { margin-top: 4px; }
  .donemsg .mail2note { display: block; margin-top: 10px; padding: 10px 12px; background: #fff4e6; border-left: 4px solid #c2410c; border-radius: 6px; font-size: 14px; text-align: left; line-height: 1.7; }
  .bk .unknownhint { font-size: 13px; color: var(--muted); margin: 6px 0 10px; }
`;
const MODE = TEST_GAS_URL ? '送った内容は【テスト】のシートに入ります。本番の予約台帳には入りません。' : '送っても、どこにも保存されません（画面で確かめるだけ）。本番の予約台帳には入りません。';
const BAND = `<div class="testband" role="note">テスト用のページです<small>${MODE}確認メールも届きません。</small></div>\n  `;

const FAKE = `
  // ---------- テスト版だけ：送り先 ----------
  // TEST_GAS_URL が空なら、どこにも送らずに受付番号 T…-TEST を返す（画面だけで確かめる）
  var testSeq = 0;
  function testSend(data) {
    window.__lastTestBooking = data;
    // 12/3 段階0：C999 の窓口があれば、送信は aki.book の1回だけ（予約台帳に C999-R… の行。ほかへは送らない）
    if (AKI_URL) return akiBook(data).then(function (id) {
      return { text: function () { return Promise.resolve(JSON.stringify({ ok: true, id: id })); } };
    });
    // 空きの○を選んでいれば、先に席取りメモ（aki-part.js）
    return akiBeforeSend(data).then(function () {
      if (CONFIG.GAS_URL) return fetch(CONFIG.GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) });
      var d = new Date(), id = 'T' + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-TEST' + (++testSeq);
      // 試験用のデスク（C999）に仮押さえが入った時は、その受付番号（C999-K-…）を出す（11/26 テスト）
      if (aki.lastJobId) { id = aki.lastJobId; aki.lastJobId = ''; }
      return new Promise(function (ok) { setTimeout(function () { ok({ text: function () { return Promise.resolve(JSON.stringify({ ok: true, id: id })); } }); }, 400); });
    });
  }
  function testShowSent() {
    var box = document.createElement('details');
    box.className = 'testsent';
    box.innerHTML = '<summary>【テスト】送った中身を見る</summary><pre></pre>';
    box.querySelector('pre').textContent = JSON.stringify(window.__lastTestBooking, null, 2);
    $('doneMsg').appendChild(box);
  }
`;

// [何を, 何に, 何回当たるはずか]
const R = [
  ['<title>', '<title>【テスト】', 1],
  // 空きの○×（予約デスクと連動）：表の置き場所・入力の確かめ・送る中身・席取りメモ
  ['<div class="dateblk">\n          <label for="date1">', '<div id="akiBox" class="akibox" aria-live="polite"></div>\n        <div class="dateblk">\n          <label for="date1">', 1],
  ["      var el = $(id), v = (el.value || '').trim();", "      if (akiSkip(id)) continue;\n      var el = $(id), v = (el.value || '').trim();", 1],
  ["    if (!document.querySelector('input[name=housing]:checked'))", "    var akiE = akiFormError(); if (akiE) return akiE;\n    if (!document.querySelector('input[name=housing]:checked'))", 1],
  ["  $('f_nominate').addEventListener('change',", "  akiInit();\n  $('f_nominate').addEventListener('change',", 1],
  ["    data.time = '各希望日に記載';", "    akiApply(data);\n    data.time = '各希望日に記載';", 1],
  ["    note = '【希望日】第1 ' + data.date1", "    if (aki.picked && akiUsingTable()) note = akiMark() + '\\n' + note;\n    note = '【希望日】第1 ' + data.date1", 1],
  ['<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex,nofollow">', 1],
  ['</style>', BAND_CSS + '</style>', 1],
  ['<body>\n  <header>', '<body>\n  ' + BAND + '<header>', 1],
  ['<span class="name">ありがとうエアコン</span>', '<span class="name">【テスト】ありがとうエアコン</span>', 1],
  [PROD_GAS, JSON.stringify(TEST_GAS_URL).slice(1, -1), 1],
  ["test: q.get('test') || 'hp-chat', page: 'welcome',", "test: q.get('test') || 'hp-chat-test', page: 'welcome-test',", 1],
  ["src: 'welcome' + (cfg.source", "src: 'welcome-test' + (cfg.source", 1],
  ["fetch(CONFIG.GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) })", 'testSend(data)', 1],
  ["$('waitPanel').hidden = false;", "testShowSent();\n        $('waitPanel').hidden = false;", 1],
  ["  // ---------- 画面 ----------", FAKE + AKI_PART + FIX_PART + "\n  // ---------- 画面 ----------", 1],
  // テストの受付番号（T…）でも、本番と同じく紹介リンクの箱を出す
  ['if (/^R\\d{4}-\\d+$/.test(String(j.id)))', 'if (/^[RT]\\d{4}-(TEST)?\\d+$/.test(String(j.id)))', 1],
  ["<br>確認メールをお送りしました。作業日", "<br>（今のテスト版では、確認メールはまだ届きません。下の案内は本番で出す文の見本です）<br>作業日", 1],
  ['送信後すぐに確認メールが届き、', '（テスト版は確認メールが届きません）', 1],
  // 入力の確かめの案内を覚えておき、その欄を直したら消す（aki-part.js の akiRecheckMsg。11/30）
  ["$('formMsg').textContent = bad.text; $('formMsg').hidden = false;", "$('formMsg').textContent = bad.text; $('formMsg').hidden = false; aki.lastCheck = bad.text;", 1],
  // 仮押さえ（aki-part.js）が失敗した時は、その案内だけを出す（電話番号の文に混ぜない）。送信ボタンは今までどおり戻る
  ["$('formMsg').textContent = '送信できませんでした。☎080-4177-2272 までご連絡ください。（' + err.message + '）';",
   "$('formMsg').textContent = err && err.akiMsg ? err.message : '送信できませんでした。☎080-4177-2272 までご連絡ください。（' + err.message + '）';", 1],
  // ---- 12/5 テストで出た意見の直し（テスト版だけ。本番 welcome/ は変えない） ----
  // 1. 名前と電話を横に並べない（電話の欄に下の名前を入れた方がいた）。お名前→ふりがな→電話→メールを1行に1つずつ
  ['        <div class="g2">\n          <div><label for="f_name">お名前 <small>必須</small></label><input type="text" id="f_name" name="name" autocomplete="off"></div>\n          <div><label for="f_phone">電話番号 <small>必須</small></label><input type="tel" id="f_phone" name="phone" autocomplete="off"></div>\n        </div>\n        <label for="f_kana">ふりがな <small>必須</small></label><input type="text" id="f_kana" name="kana" autocomplete="off">\n',
   '        <label for="f_name">お名前（名字と名前） <small>必須</small></label><input type="text" id="f_name" name="name" autocomplete="off" placeholder="例：山田 太郎">\n        <label for="f_kana">ふりがな <small>必須</small></label><input type="text" id="f_kana" name="kana" autocomplete="off" placeholder="例：やまだ たろう">\n        <label for="f_phone">電話番号 <small>必須</small></label><input type="tel" id="f_phone" name="phone" inputmode="tel" autocomplete="off" placeholder="例：09012345678">\n', 1],
  ['<div><label for="f_zip">郵便番号</label><input type="text" id="f_zip" name="zip" inputmode="numeric" autocomplete="off"></div>', '<div><label for="f_zip">郵便番号 <small>数字7けた</small></label><input type="text" id="f_zip" name="zip" inputmode="numeric" autocomplete="off" placeholder="例：1234567"></div>', 1],
  ["  akiInit();\n  $('f_nominate')", "  akiInit(); fxInit();\n  $('f_nominate')", 1],
  // 3. 入力ミス：いちばん上のミスの欄を点滅（調べ方は fix1205-part.js）
  ["      bad.el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });", "      fxBlink(bad.el);\n      bad.el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });", 1],
  // 4. 連絡の目安（48時間以内）。日程の再調整の文も同じ目安にそろえる
  ['作業日はご予約から5営業日以内に担当者よりご連絡し確定します。ご希望日での対応が難しい場合は、1〜2日以内に日程再調整のご連絡をいたします。', 'ご予約から48時間以内に、担当者より作業日のご連絡をいたします。ご希望日での対応が難しい場合も、同じ48時間以内のご連絡のなかで、別の日程をご相談いたします。', 1],
  ['<p class="note">※ご希望日での対応が難しい場合は、1〜2日以内に日程再調整のご連絡をいたします。</p>', '<p class="note">※ご希望日での対応が難しい場合は、ご予約から48時間以内に、別の日程をご相談するご連絡をいたします。</p>', 1],
  // 5. お掃除機能付きかわからない
  ['aria-label="うち、お掃除機能付きを増やす">＋</button></div></div>\n', 'aria-label="うち、お掃除機能付きを増やす">＋</button></div></div>\n        <label class="unknownrow" for="f_autoUnknown"><input type="checkbox" id="f_autoUnknown" name="auto_unknown" value="1">お掃除機能付きかわからない</label>\n        <div class="unknownnote" id="autoUnknownNote" hidden>概算は、高い方（お掃除機能付き）で出しています。当日、通常タイプとわかったら料金は下がります。</div>\n        <p class="unknownhint">見分け方：エアコン本体の側面か下の面に貼ってあるシールに、型式番号（例：AN22XXX）が書いてあります。下の「メーカー名と型式番号」の欄に書いていただければ、担当者がお調べします。リモコンに「フィルターお掃除」「手動お掃除」のボタンがあれば、お掃除機能付きです。</p>\n', 1],
  ["    note = fromLine() + '\\n' + note;", "    note = fxUnknownNote() + fromLine() + '\\n' + note;", 1],
  // ---- 12/5 テストの意見その2：確認メールが届かない時の案内（テスト版だけ） ----
  ['        <input type="email" id="f_email" name="email" autocomplete="off">\n', '        <input type="email" id="f_email" name="email" autocomplete="off">\n        <p class="note mailnote">docomo・au・ソフトバンクのアドレスは届かないことがあります。Gmail・Yahoo!メールなどがおすすめです。</p>\n', 1],
  ["作業日は担当者よりご連絡のうえ確定します。';", "作業日は担当者よりご連絡のうえ確定します。' + fxMailNote();", 1],
];

let out = src;
for (const [from, to, n] of R) {
  const hits = typeof from === 'string' ? out.split(from).length - 1 : (out.match(new RegExp(from.source, 'g')) || []).length;
  if (hits !== n) throw new Error(`置き換えが ${hits} 回当たった（${n} 回のはず）: ${String(from).slice(0, 80)}`);
  out = typeof from === 'string' ? out.split(from).join(to) : out.replace(from, to);
}
out = '<!-- このファイルは welcome-test/build.mjs が welcome/index.html から作る。直接直さない。 -->\n' + out;
if (PROD_GAS.test(out)) throw new Error('本番の受け口の URL が残っている');

const dest = join(here, 'index.html');
if (process.argv.includes('--check')) {
  let cur = '';
  try { cur = readFileSync(dest, 'utf8'); } catch {}
  if (cur !== out) { console.error('welcome-test/index.html が welcome/index.html と合っていない。node welcome-test/build.mjs で作り直す'); process.exit(1); }
  console.log('OK: welcome-test は welcome と合っている');
} else {
  writeFileSync(dest, out);
  console.log('作った: welcome-test/index.html（送り先: ' + (TEST_GAS_URL || '画面だけ') + '）');
}
