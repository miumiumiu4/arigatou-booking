// 12/21 指示箱19番：ありがとう現場の計算（genba-app/core.js）の試験。node tools/genba-app-test.cjs
const G = require('../genba-app/core.js');
let failed = 0; const ok = (n, c, i = '') => { console.log((c ? 'ok ' : 'not ok ') + n + (c ? '' : '  ' + i)); if (!c) failed++; };
const now = new Date('2026-12-21T01:00:00Z');
const a = G.demo(now), b = G.demo(now, 'changed');
ok('はじめて開いた時はお知らせを出さない', G.diff(null, a).length === 0);
ok('同じ中身ならお知らせ0', G.diff(a, G.demo(now)).length === 0);
const ch = G.diff(a, b), kinds = ch.map(c => c.kind + ':' + c.job.jobId).sort().join(',');
ok('新しい1・日時が変わった1・なくなった1', kinds === 'changed:DEMO-R103,gone:DEMO-R105,new:DEMO-R108', kinds);
ok('お知らせの文（名前は見本・日時の前後）', G.text(ch.find(c => c.kind === 'changed')).body.includes('→'));
// 完了になった・日が過ぎただけはお知らせしない
const c1 = JSON.parse(JSON.stringify(a)); const d0 = c1.jobs.today.shift(); c1.jobs.week = c1.jobs.week.filter(c => c.jobId !== d0.jobId); d0.status = '完了'; c1.jobs.done.push(d0);
ok('完了になっただけはお知らせしない', G.diff(a, c1).filter(c => c.kind === 'gone').length === 0);
const tomorrow = JSON.parse(JSON.stringify(a)); tomorrow.today = G.addDays(a.today, 1); tomorrow.jobs.today = []; tomorrow.jobs.week = tomorrow.jobs.week.filter(c => c.date >= tomorrow.today);
ok('日が過ぎただけはお知らせしない', G.diff(a, tomorrow).length === 0, JSON.stringify(G.diff(a, tomorrow).map(c => c.kind)));
// 同じお知らせは1回（キーが同じ）・状態が変わればもう一度
const k1 = ch.map(G.keyOf); ok('同じ変化は同じキー（2回出さない）', JSON.stringify(G.diff(a, b).map(G.keyOf)) === JSON.stringify(k1));
// 古い中身を新しく見せない：途中で切れた（読めない）時は前の中身を変えない＝diff の相手にしない
ok('読めなかった回（ok:false）は比べない', G.diff(a, { ok: false }).length === 0);
ok('見本に実在の電話・名前が無い', !JSON.stringify(a).match(/0[789]0-?[1-9]\d{3}/) && JSON.stringify(a).includes('テスト'));
if (failed) { console.error(failed + ' failed'); process.exit(1); } console.log('all ok');
