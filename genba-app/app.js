/* 12/21 指示箱19番「ありがとう現場」（試験）。
 * ・URL に ?src=<C999の窓口>&staff=<番号>&t=<合言葉> があれば、C999 の page=jobsjson から自分の担当だけを読む（URL はさとぴーが発行。Claude は合言葉を見ない）。
 * ・無ければ見本データのデモ。
 * ・読めた中身は「読めた時刻」と一緒にこの端末に置く。読めない時は、置いてある分を赤い帯つき（古いかもしれない）で出す。古い分を新しいとは見せない。
 * ・前に見た中身と比べて、新しい案件・日時の変更・取消（か担当替え）があれば、画面の上とスマホのお知らせに出す（同じお知らせは1回だけ）。
 */
(function () {
  var G = window.GenbaCore, q = new URLSearchParams(location.search);
  // URL の中身（窓口・番号・合言葉）は、ホーム画面から開いた時のためにこの端末に覚える（ホーム画面のアイコンは ./ から開くため）
  var saved = (function () { try { return JSON.parse(localStorage.getItem('genba:url') || 'null'); } catch (e) { return null; } })();
  if (q.get('src') && q.get('staff') && q.get('t')) { saved = { src: q.get('src'), staff: q.get('staff'), t: q.get('t') }; try { localStorage.setItem('genba:url', JSON.stringify(saved)); } catch (e) {} try { history.replaceState(null, '', location.pathname); } catch (e) {} }
  if (q.get('demo') === '1') saved = null;
  var SRC = (saved && saved.src) || '', STAFF = (saved && saved.staff) || '', T = (saved && saved.t) || '';
  var LIVE = !!(SRC && STAFF && T && /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(SRC));
  var KEY = 'genba:' + (LIVE ? STAFF : 'demo'), NKEY = KEY + ':notified';
  var $ = function (id) { return document.getElementById(id); };
  var tab = 'today', cur = null, loading = false, demoVariant = '';
  function get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var WD = ['日', '月', '火', '水', '木', '金', '土'];
  function md(d) { if (!d) return ''; var x = new Date(d + 'T00:00:00Z'); return (x.getUTCMonth() + 1) + '/' + x.getUTCDate() + '（' + WD[x.getUTCDay()] + '）'; }

  if (!LIVE) $('demoBar').hidden = false, $('tryNotify').hidden = false;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});

  function card(c) {
    var units = c.units ? c.units + '台' + (c.auto ? '（お掃除機能付き ' + c.auto + '）' : '') : '';
    var rows = [['受付番号', c.jobId], ['住所', c.address], ['電話', c.phone ? '<a class="tel" href="tel:' + esc(c.phone) + '">' + esc(c.phone) + '</a>' : ''], ['台数', units], ['機種', c.models], ['メニュー', c.menu], ['ペット', c.pet], ['メモ', c.note]];
    return '<details class="card"><summary><span class="when">' + esc(md(c.date)) + ' ' + esc(c.slotLabel) + '</span><span class="st st-' + esc(c.status) + '">' + esc(c.status) + '</span>' +
      '<span class="who">' + esc(c.customerName) + (c.customerName ? ' 様' : '') + '</span><span class="sub">' + esc(c.city) + (units ? '　' + esc(units) : '') + '</span></summary>' +
      '<div class="bd"><dl>' + rows.filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + (r[0] === '電話' ? r[1] : esc(r[1])) + '</dd>'; }).join('') + '</dl></div></details>';
  }
  function draw() {
    if (!cur) return;
    $('me').textContent = (cur.staffId || '') + '　' + (cur.staffName || '') + ' さん';
    var j = cur.jobs || {};
    document.querySelectorAll('.tabs button').forEach(function (b) { var k = b.dataset.k; b.classList.toggle('on', k === tab); b.querySelector('span').textContent = (j[k] || []).length; });
    var list = j[tab] || [];
    $('list').innerHTML = list.length ? list.map(card).join('') : '<p class="empty">' + (tab === 'today' ? '今日の案件はありません' : tab === 'week' ? '今週の案件はありません' : '終わった分はありません') + '</p>';
  }
  function stateBar(kind, text) { $('state').innerHTML = text ? '<p class="bar ' + kind + '">' + text + '</p>' : ''; }
  function atText(o) { return (o.at || '').replace(/^\d{4}-(\d\d)-(\d\d)/, function (_, m, d) { return Number(m) + '/' + Number(d); }); }

  function notifyChanges(changes) {
    if (!changes.length) return;
    var done = get(NKEY) || [], fresh = changes.filter(function (c) { return done.indexOf(G.keyOf(c)) < 0; });
    if (!fresh.length) return;
    $('news').innerHTML = '<div class="bar news"><b>前に開いた時から変わったこと（' + fresh.length + '件）</b><ul>' + fresh.map(function (c) { var t = G.text(c); return '<li>' + esc(t.title) + '：' + esc(t.body) + '</li>'; }).join('') + '</ul></div>';
    if (window.Notification && Notification.permission === 'granted' && navigator.serviceWorker) {
      navigator.serviceWorker.ready.then(function (reg) {
        fresh.forEach(function (c) { var t = G.text(c); reg.showNotification(t.title, { body: t.body, tag: G.keyOf(c), icon: 'icon-192.png', badge: 'icon-192.png', data: { url: location.href } }); });
      }).catch(function () {});
    }
    put(NKEY, done.concat(fresh.map(G.keyOf)).slice(-300));
  }

  function got(o) {
    loading = false;
    if (!o || !o.ok) return failed(o && o.error === 'url' ? 'URLが正しくありません。事務所に聞いてください。' : '');
    var prev = get(KEY);
    cur = o; put(KEY, o);
    stateBar('', ''); $('at').textContent = atText(o) + ' に台帳から読みました。';
    draw();
    notifyChanges(G.diff(prev, o));
  }
  function failed(msg) {
    loading = false;
    var old = get(KEY);
    if (msg) { stateBar('old', esc(msg)); return; }
    if (old) {
      cur = old; draw();
      $('at').textContent = '';
      stateBar('old', '電波が弱く、新しく読めませんでした。下は ' + esc(atText(old)) + ' に読んだ内容です（そのあとの変更は入っていません）。電波の良い所で「新しく読む」を押してください。');
    } else {
      $('list').innerHTML = '<p class="empty">読み込めませんでした。電波の良い所で「新しく読む」を押してください。</p>';
      stateBar('old', '読み込めませんでした（古い一覧も、途中までの一覧も出していません）。');
    }
  }
  function load() {
    if (loading) return; loading = true;
    var old = get(KEY);
    stateBar('load', old ? '読み込み中…（いま見えているのは ' + esc(atText(old)) + ' に読んだ内容です）' : '読み込み中…');
    if (old && !cur) { cur = old; draw(); }
    if (!LIVE) { setTimeout(function () { got(G.demo(new Date(), demoVariant)); }, 600); return; }
    var cb = 'genbaCb' + Date.now(), s = document.createElement('script'), done = false;
    var timer = setTimeout(function () { if (done) return; done = true; cleanup(); failed(''); }, 15000);
    function cleanup() { try { delete window[cb]; } catch (e) { window[cb] = undefined; } if (s.parentNode) s.parentNode.removeChild(s); }
    window[cb] = function (o) { if (done) return; done = true; clearTimeout(timer); cleanup(); got(o); };
    s.onerror = function () { if (done) return; done = true; clearTimeout(timer); cleanup(); failed(''); };
    s.src = SRC + '?page=jobsjson&staff=' + encodeURIComponent(STAFF) + '&t=' + encodeURIComponent(T) + '&callback=' + cb + '&_=' + Date.now();
    document.head.appendChild(s);
  }

  document.querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { tab = b.dataset.k; draw(); }; });
  $('reload').onclick = load;
  $('notifyOn').onclick = function () {
    if (!window.Notification) { alert('この端末・この開き方では、お知らせが使えません。iPhone はホーム画面に置いたアイコンから開いてください（iOS 16.4 以上）。'); return; }
    Notification.requestPermission().then(function (p) { $('notifyOn').textContent = p === 'granted' ? 'お知らせはオンです' : 'お知らせはオフです（設定で変えられます）'; });
  };
  if (window.Notification && Notification.permission === 'granted') $('notifyOn').textContent = 'お知らせはオンです';
  $('tryNotify').onclick = function () { demoVariant = demoVariant ? '' : 'changed'; load(); };
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') load(); });
  setInterval(function () { if (document.visibilityState === 'visible') load(); }, 5 * 60 * 1000);   // 開いている間は5分ごと
  load();
})();
