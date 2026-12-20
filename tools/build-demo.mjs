#!/usr/bin/env node
// 12/20 指示箱17番：現場・オーナー・予約デスク・予約を足す の4画面を「見本データだけ」で見るデモ版にする。
// 使い方：node tools/build-demo.mjs <arigatou の apps/company/src> <出力フォルダ>
// ・中身は全部作りもの（テスト 花子・090-0000-0000・○○県○○市（テスト住所））。C999 や本番の台帳は読まない。
// ・画面の部品は C999 版38 と同じ関数（fieldBody_・ownerBody_・deskPageBody_・DESK_ADD_HTML）で作る。
// ・ボタンは google.script.run の代わりの「デモ用の返事」につなぐ。どこにも送らない・何も書かない。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const [SRC, OUT] = process.argv.slice(2);
if (!SRC || !OUT) { console.error('使い方：node tools/build-demo.mjs <src> <out>'); process.exit(1); }
const ctx = vm.createContext({ console, Date, JSON, Math, encodeURIComponent });
for (const f of ['CompanyPure.gs', 'AkiPure.gs', 'HoldPure.gs', 'DeskPure.gs', 'FieldPure.gs', 'Field.gs', 'OwnerPure.gs', 'Owner.gs', 'DeskPagePure.gs', 'DeskPage.gs', 'DeskAddPure.gs', 'DeskAdd.gs'])
  vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
vm.runInContext(`esc_ = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));`, ctx);
const g = n => vm.runInContext(n, ctx);

// ---- 日付（作った日を「今日」にする） ----
const now = new Date(Date.now() + 9 * 3600e3);
const ymd = d => d.toISOString().slice(0, 10);
const day = n => ymd(new Date(now.getTime() + n * 86400e3));
const TODAY = day(0);
const AT = (now.getUTCMonth() + 1) + '/' + now.getUTCDate() + ' ' + String(now.getUTCHours()).padStart(2, '0') + ':' + String(now.getUTCMinutes()).padStart(2, '0');

// ---- 見本データ（実在の人・電話・住所は1つも入れない） ----
const TEL = ['090', '0000', '0000'].join('');
const TEL2 = ['090', '0000', '0001'].join('');
const SLOTS = [{ no: 1, label: '①8:00〜9:00' }, { no: 2, label: '②12:00〜14:00' }, { no: 3, label: '③15:00〜18:00' }];
const NAMES = ['テスト 花子', 'テスト 太郎', 'テスト 次郎', 'テスト 桜', 'テスト 一郎', 'テスト 梅子', 'テスト 三郎', 'テスト 松子', 'テスト 四郎', 'テスト 菊子', 'テスト 五郎', 'テスト 藤子'];
let n = 0;
const J = (status, date, slot, staff, extra = {}) => {
  const i = n++;
  return Object.assign({
    _row: 3 + i, jobId: 'DEMO-R' + String(100 + i), status, date, slotNo: slot, assignedStaffId: staff,
    customerName: NAMES[i % NAMES.length], phone: "'" + TEL, zip: "'0000000", address: '○○県○○市テスト町' + (i + 1) + '丁目（テスト住所）', city: '○○市',
    units: 1 + (i % 3), autoUnits: i % 2, models: 'テスト機', options: i % 4 === 0 ? '室外機' : '', receivedAt: new Date(Date.now() - (i + 1) * 3600e3).toISOString(), holdUntil: '',
    note: '【見本】デモ用の作りものの予約です' + (i % 3 === 0 ? '\n【ペット】あり（テスト）' : ''),
  }, extra);
};
const STAFF_ID = 'DEMO-S01';
const jobs = [
  J('確定', TODAY, 1, STAFF_ID), J('確定', TODAY, 2, STAFF_ID), J('仮押さえ', TODAY, 3, STAFF_ID, { holdUntil: new Date(Date.now() + 20 * 3600e3).toISOString() }),
  J('確定', day(1), 1, STAFF_ID), J('確定', day(2), 3, STAFF_ID), J('受付', day(4), 2, STAFF_ID),
  J('完了', day(-2), 1, STAFF_ID), J('完了', day(-5), 2, STAFF_ID), J('取消', day(3), 1, STAFF_ID),
  J('確定', day(1), 2, 'DEMO-S02'), J('受付', day(5), 1, ''),
  J('仮押さえ', day(6), 2, '', { holdUntil: new Date(Date.now() - 3 * 3600e3).toISOString() }),   // 期限切れ（橙）
  J('仮押さえ', day(-1), 3, '', { holdUntil: new Date(Date.now() + 30 * 3600e3).toISOString() }), // 作業日過ぎ（紫）
  J('仮押さえ', day(7), 1, '', { phone: TEL2, holdUntil: new Date(Date.now() + 30 * 3600e3).toISOString() }),
  J('仮押さえ', day(8), 2, '', { phone: TEL2, holdUntil: new Date(Date.now() + 30 * 3600e3).toISOString() }),
  J('仮押さえ', day(9), 3, '', { phone: TEL2, holdUntil: new Date(Date.now() + 30 * 3600e3).toISOString() }),   // 同じ電話の3件目（青）
];
const ROUTE = [{ prefix: '000', companyId: '9999', companyName: 'テスト店' }];
const STAFF = [{ staffId: STAFF_ID, staffName: 'スタッフA', store: '9999', areas: '○○市（テスト）', active: true }, { staffId: 'DEMO-S02', staffName: 'スタッフB', store: '9999', areas: '△△市（テスト）', active: true }];

// ---- 共通：上の帯・スマホの幅・デモ用の google.script.run ----
const BANNER = '<div id="demoBar" style="position:sticky;top:0;z-index:99;background:#c2410c;color:#fff;font-weight:700;text-align:center;padding:8px 10px;font-size:15px;font-family:sans-serif">見本データのデモです（本物の予約・お客様は出ていません。押しても何も保存されません）</div>';
const DEMO_JS = `<script>
// デモ用：本物の google.script.run の代わり。どこにも送らず、少し待って「デモです」と返す。
(function(){var D={
 deskPageCancel:function(){return {ok:true,msg:"デモです：取消はしていません（本物の台帳には何も書いていません）"}},
 deskPageMemo:function(){return {ok:true,msg:"デモです：メモは保存していません"}},
 deskAddPhoneCheck:function(){return {count:0,jobIds:[]}},
 deskAddFind:function(){return {found:false}},
 deskAddSubmit:function(){return {ok:false,message:"デモです：台帳には入れていません（本物の予約は作られません）"}},
 deskAddAvail:function(){return window.__demoAvail()}
};
function runner(ok,ng){var r={};r.withSuccessHandler=function(f){return runner(f,ng)};r.withFailureHandler=function(f){return runner(ok,f)};
 Object.keys(D).forEach(function(k){r[k]=function(){var a=arguments;setTimeout(function(){try{ok&&ok(D[k].apply(null,a))}catch(e){ng&&ng(e)}},700)}});return r}
window.google={script:{run:runner(null,null)}};})();
</script>`;
function demoAvail() {
  const slots = [];
  for (let i = 1; i <= 14; i++) for (const s of SLOTS) slots.push({ date: day(i), windowNo: s.no, status: (i * 7 + s.no * 3) % 5 === 0 ? '×' : '○' });
  return { ok: true, areaLabel: '○○県○○市（テスト）', updated: now.toISOString().replace('Z', ''), slots };
}
const AVAIL_JS = `<script>window.__demoAvail=function(){return ${JSON.stringify(demoAvail())}};</script>`;
function finish(html, title) {
  return html
    .replace(/<head>/, '<head><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + title + '（見本データのデモ）</title>' + (html.includes('<meta name="robots"') ? '' : '<meta name="robots" content="noindex,nofollow">'))
    .replace(/<body([^>]*)>/, '<body$1>' + BANNER + AVAIL_JS + DEMO_JS);
}

fs.mkdirSync(OUT, { recursive: true });
// 13番 現場
const field = g('fieldJobsFor_')(jobs, STAFF_ID, TODAY, SLOTS);
fs.writeFileSync(path.join(OUT, 'genba.html'), finish(g('fieldShell_')(g('fieldBody_')(field, STAFF_ID, 'スタッフA', AT)), '自分の予約'));
// 14番 オーナー
const owner = g('ownerDataFor_')(jobs, '9999', TODAY, SLOTS, ROUTE, STAFF);
fs.writeFileSync(path.join(OUT, 'owner.html'), finish(g('fieldShell_')(g('ownerBody_')(owner, '9999', AT, TODAY), g('OWNER_CSS')), 'お店の予約'));
// 15番 予約デスク
const desk = g('deskPageData_')(jobs, TODAY, Date.now(), SLOTS, ROUTE);
fs.writeFileSync(path.join(OUT, 'desk.html'), finish(g('fieldShell_')(g('deskPageBody_')(desk, AT, 'demo', 'add.html'), g('OWNER_CSS') + g('DESK_PAGE_CSS')), '予約デスク'));
// 9番 予約を足す
const add = g('DESK_ADD_HTML').replace('__SLOTS__', JSON.stringify(SLOTS));
fs.writeFileSync(path.join(OUT, 'add.html'), finish(add, '予約を足す'));
// 目次
fs.writeFileSync(path.join(OUT, 'index.html'), `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>見本データのデモ</title>
<style>body{font-family:"Hiragino Sans","Noto Sans JP",sans-serif;margin:0;background:#f4f7fb;color:#1d2a3a}main{max-width:560px;margin:0 auto;padding:16px}a{display:block;background:#fff;border:1px solid #d6e0ec;border-radius:12px;padding:14px 16px;margin:10px 0;color:#0a5cc2;font-weight:700;text-decoration:none;font-size:18px}small{display:block;color:#5b6b80;font-weight:400;font-size:13px}</style></head><body>${BANNER}<main>
<h1 style="font-size:20px">ありがとうシステム 画面のデモ（見本データ）</h1>
<a href="genba.html">現場の画面（13番）<small>職人さんが自分の予約を見る：今日／今週／終わった分</small></a>
<a href="owner.html">オーナーの画面（14番）<small>お店の予約・月で見る・スタッフと地域</small></a>
<a href="desk.html">予約デスクの画面（15番）<small>気をつける予約から並ぶ・取消とメモ（デモでは保存しません）</small></a>
<a href="add.html">予約を足す画面（9番）<small>電話の予約を入れる・○×の空き（デモでは台帳に入れません）</small></a>
<p style="color:#5b6b80;font-size:13px">作った日：${TODAY}。名前・電話・住所は全部作りものです。</p></main></body></html>`);
console.log('ok', OUT, TODAY);
