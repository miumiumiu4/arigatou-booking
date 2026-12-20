/* 12/21 指示箱19番「ありがとう現場」の計算だけ（画面に触らない）。ページと試験（tools/genba-app-test.cjs）の両方が読む。 */
(function (root) {
  var G = {};
  function ymd(d) { return new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10); }
  G.ymd = ymd;
  function addDays(s, n) { var d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  G.addDays = addDays;

  /** 前に見た中身と今の中身を比べて、お知らせにする変化を出す。prev が無い（初めて）なら何も出さない */
  G.diff = function (prev, next) {
    if (!prev || !prev.jobs || !next || !next.jobs) return [];
    var up = function (o) { var m = {}; (o.jobs.today || []).concat(o.jobs.week || []).forEach(function (c) { m[c.jobId] = c; }); return m; };
    var all = function (o) { var m = {}; ['today', 'week', 'done'].forEach(function (k) { (o.jobs[k] || []).forEach(function (c) { m[c.jobId] = c; }); }); return m; };
    var a = up(prev), b = up(next), bAll = all(next), out = [];
    Object.keys(b).forEach(function (id) {
      if (!a[id]) out.push({ kind: 'new', job: b[id] });
      else if (a[id].sig !== b[id].sig) out.push({ kind: 'changed', job: b[id], before: a[id] });
    });
    Object.keys(a).forEach(function (id) {
      if (b[id]) return;
      if (bAll[id] && bAll[id].status === '完了') return;          // 終わっただけ
      if (a[id].date < next.today) return;                          // 日が過ぎただけ
      out.push({ kind: 'gone', job: a[id] });                       // 取消か、担当が変わった
    });
    return out;
  };

  G.text = function (ch) {
    var j = ch.job, when = (j.date || '').slice(5).replace('-', '/') + ' ' + (j.slotLabel || '');
    if (ch.kind === 'new') return { title: '新しい案件が入りました', body: when + '　' + (j.customerName || '') + ' 様（' + (j.city || '') + '）' };
    if (ch.kind === 'changed') {
      var b = ch.before || {}, was = (b.date || '').slice(5).replace('-', '/') + ' ' + (b.slotLabel || '');
      return { title: b.status !== j.status && b.date === j.date && b.slotNo === j.slotNo ? '案件の状態が「' + j.status + '」になりました' : '案件の日時が変わりました', body: (was !== when ? was + ' → ' : '') + when + '　' + (j.customerName || '') + ' 様' };
    }
    return { title: '案件が取消になったか、担当が変わりました', body: when + '　' + (j.customerName || '') + ' 様（予約デスクに確かめてください）' };
  };

  /** 同じお知らせを2回出さない（この端末の中で）。key＝番号|種類|中身 */
  G.keyOf = function (ch) { return ch.job.jobId + '|' + ch.kind + '|' + (ch.job.sig || ''); };

  /** 見本データ（デモ）：開いた日を「今日」にして作る。名前・電話・住所は全部作りもの */
  G.demo = function (now, variant) {
    var t = ymd(now || new Date()), n = 0, tel = ['090', '0000', '0000'].join('');
    var S = ['①8:00〜9:00', '②12:00〜14:00', '③15:00〜18:00'];
    var names = ['テスト 花子', 'テスト 太郎', 'テスト 次郎', 'テスト 桜', 'テスト 一郎', 'テスト 梅子', 'テスト 三郎'];
    function J(st, d, slot) {
      var i = n++, c = { jobId: 'DEMO-R' + (100 + i), date: d, slotNo: slot, slotLabel: S[slot - 1], status: st, city: '○○市', customerName: names[i % names.length], phone: tel,
        address: '○○県○○市テスト町' + (i + 1) + '丁目（テスト住所）', units: 1 + i % 3, auto: i % 2, normal: 1 + i % 3 - i % 2, models: 'テスト機', menu: i % 3 === 0 ? '室外機' : '', pet: i % 4 === 0 ? 'ペット あり（テスト）' : '', note: '【見本】デモ用の作りものの予約です', other: false };
      c.sig = [c.date, c.slotNo, c.status].join('|'); return c;
    }
    var today = [J('確定', t, 1), J('確定', t, 2), J('仮押さえ', t, 3)];
    var week = today.concat([J('確定', addDays(t, 1), 1), J('確定', addDays(t, 2), 3), J('受付', addDays(t, 4), 2)]);
    var done = [J('完了', addDays(t, -2), 1), J('完了', addDays(t, -5), 2)];
    if (variant === 'changed') {   // 「お知らせを試す」：1件増える・1件の日時が変わる・1件なくなる
      week = week.filter(function (c) { return c.jobId !== 'DEMO-R105'; });
      var moved = week.find(function (c) { return c.jobId === 'DEMO-R103'; }); moved.date = addDays(t, 3); moved.slotNo = 2; moved.slotLabel = S[1]; moved.sig = [moved.date, 2, moved.status].join('|');
      week.push(J('確定', addDays(t, 2), 1));
      week.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.slotNo - b.slotNo; });
    }
    return { ok: true, demo: true, staffId: 'DEMO-S01', staffName: 'スタッフA', today: t, at: t + ' ' + new Date(now.getTime() + 9 * 3600e3).toISOString().slice(11, 16), jobs: { today: today, week: week, done: done } };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = G; else root.GenbaCore = G;
})(this);
