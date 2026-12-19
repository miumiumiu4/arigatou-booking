  // ---------- テスト版だけ：空きの○×（予約デスクと連動。設計書「空き表示とデスクの連動」作るもの5） ----------
  // build.mjs がこの部分を welcome-test/index.html に入れる。本番（welcome/）には入れない（1/5 の切替は三浦さんの一言のあと）。
  // AKI_URL（config.json）が空のあいだは「作りものの空き」（どこにも聞かない）。入れると、そのデスク（C999 など）の
  //   GET ?action=availability&zip=…（○×だけ）と POST {kind:"aki.hold"}（日付・枠・市区町村だけの席取りメモ）を使う。
  // 名前・電話・メール・住所は、デスクの窓口へ送らない（予約そのものは今までどおりの送り先へ）。
  // C999 で試す時は、config.json に書かずに、ページの URL の後ろに ?aki=<C999 のウェブアプリの URL> を付けて開く
  //   （ウェブアプリの番号をリポジトリに残さないため。本番の予約の受け口の番号は受け付けない）
  //   11/30：開いたらアドレスから ?aki= を外す（見えたまま共有されないように）。読み込み直しでも同じデスクにつながるよう、このタブの間だけ覚える
  var AKI_URL = __AKI_URL__ || (function () {
    var ok = function (q) { return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(q) && !__AKI_PROD_RE__.test(q); };
    try {
      var sp = new URLSearchParams(location.search), q = sp.get('aki') || '';
      if (sp.has('aki')) {
        sp.delete('aki');
        try { history.replaceState(null, '', location.pathname + (sp.toString() ? '?' + sp.toString() : '') + location.hash); } catch (_) {}
        if (ok(q)) { try { sessionStorage.setItem('akiUrl', q); } catch (_) {} return q; }
        try { sessionStorage.removeItem('akiUrl'); } catch (_) {}
        return '';
      }
      var saved = ''; try { saved = sessionStorage.getItem('akiUrl') || ''; } catch (_) {}
      return ok(saved) ? saved : '';
    } catch (e) { return ''; }
  })();
  var aki = { zip: '', need: 0, slots: null, areaLabel: '', page: 0, picked: null, picks: [], manual: false, loading: false, msg: '', seq: 0, memoId: '', demoTaken: {}, lastCheck: '' };
  var AKI_DEMO_LABELS = ['①8:00〜9:00', '②12:00〜14:00', '③15:00〜18:00'];
  var AKI_DOW = '日月火水木金土';
  function akiZipNow() { var z = ($('f_zip').value || '').replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/\D/g, ''); return z.length === 7 ? z : ''; }
  // 台数とお掃除機能付き（11/24 会議：台数で要る枠の数が変わる。天カセは何枠かの決定まで○×を出さない）
  function akiCounts() { var units = st.units || 0, auto = Math.min(units, st.auto || 0); return { units: units, auto: auto, tenkase: st.tenkase || 0 }; }
  function akiNeed() { var c = akiCounts(); if (!c.units) return 1; return Math.min(3, Math.max(1, Math.ceil((c.units - c.auto) / 2 + c.auto - 1e-9))); }
  function akiKey() { var c = akiCounts(); return [akiNeed(), c.units, c.auto ? 1 : 0, c.tenkase ? 1 : 0].join('|'); }
  function akiJsonp(url) {
    return new Promise(function (ok, ng) {
      var cb = 'akiCb' + Date.now() + Math.floor(Math.random() * 1e6), s = document.createElement('script'), done = false;
      var t = setTimeout(function () { if (!done) { done = true; cleanup(); ng(new Error('timeout')); } }, 25000);
      function cleanup() { try { delete window[cb]; } catch (_) { window[cb] = undefined; } s.remove(); clearTimeout(t); }
      window[cb] = function (o) { if (done) return; done = true; cleanup(); ok(o); };
      s.onerror = function () { if (done) return; done = true; cleanup(); ng(new Error('load')); };
      s.src = url + (url.indexOf('?') < 0 ? '?' : '&') + 'callback=' + cb;
      document.head.appendChild(s);
    });
  }
  // 11/26：まず同じ住所の中継（/aki-api、Cloudflare）に聞く。Google アカウントが複数ログインしているブラウザでも止まらない。
  //   中継が無い所（手元のファイル・GitHub Pages）や中継が失敗した時は、今までどおり直接聞く
  function akiRelayOk() { return /^https?:$/.test(location.protocol) && !/github\.io$/.test(location.hostname); }
  // 12/19 指示箱11番の3：Edge で○×が出なかった。<script> で読む形（JSONP）が止められても、ふつうの読み込み（fetch）でもう1回聞く
  function akiGetPlain(qs) {
    return fetch(AKI_URL + '?' + qs, { cache: 'no-store', credentials: 'omit' }).then(function (r) { return r.text(); }).then(function (t) {
      var j = JSON.parse(t); if (!j || typeof j !== 'object') throw new Error('plain'); return j;
    });
  }
  function akiGet(qs) {
    var direct = function () { return akiJsonp(AKI_URL + '?' + qs).catch(function (e) { aki.via = 'fetch'; return akiGetPlain(qs).catch(function () { throw e; }); }); };
    if (!akiRelayOk()) return direct();
    return fetch('/aki-api?u=' + encodeURIComponent(AKI_URL) + '&' + qs, { cache: 'no-store' })
      .then(function (r) { if (!/json/.test(r.headers.get('content-type') || '')) throw new Error('relay'); return r.json(); })
      .then(function (j) { if (!j || (j.ok === false && /^(bad_target|upstream|relay|method)$/.test(j.error || ''))) throw new Error('relay'); return j; })
      .catch(direct);
  }
  function akiPost(body) {
    var s = JSON.stringify(body);
    var direct = function () { return fetch(AKI_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: s }).then(function (r) { return r.text(); }); };
    if (!akiRelayOk()) return direct();
    return fetch('/aki-api?u=' + encodeURIComponent(AKI_URL), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: s })
      .then(function (r) { if (!/json/.test(r.headers.get('content-type') || '')) throw new Error('relay'); return r.text(); })
      .then(function (t) { var j = {}; try { j = JSON.parse(t); } catch (_) {} if (j.ok === false && /^(bad_target|upstream|relay|method|bad_kind|bad_body)$/.test(j.error || '')) throw new Error('relay'); return t; })
      .catch(direct);
  }
  // 作りものの空き：明後日から来月の終わりまで。日曜は×が多い。押した枠は×になる
  function akiDemo(zip, need) {
    return akiJsonp('https://zipcloud.ibsnet.co.jp/api/search?zipcode=' + zip).then(function (z) {
      var r = z && z.results && z.results[0];
      return r ? r.address1 + r.address2 : '';
    }, function () { return ''; }).then(function (label) {
      if (!label) return { ok: false, error: '郵便番号が見つかりませんでした。もう一度お確かめください' };
      var slots = [], now = new Date(Date.now() + 9 * 36e5), d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 2));
      var end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 0));
      for (; d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
        var ymd = d.toISOString().slice(0, 10), sun = d.getUTCDay() === 0;
        for (var k = 1; k <= 3; k++) {
          var h = 2166136261, key = zip + ymd + k; for (var i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h = h % 1000;
          var open = !aki.demoTaken[ymd + '|' + k] && (sun ? h < 250 : h < 620) && k + need - 1 <= 3;
          slots.push({ date: ymd, windowNo: k, label: AKI_DEMO_LABELS[k - 1], status: open ? '○' : '×' });
        }
      }
      return { ok: true, areaLabel: label, slots: slots, note: '【試し】作りものの空きです。本物のデスクとはまだつながっていません。' };
    });
  }
  function akiLoad() {
    var zip = akiZipNow(), need = akiNeed();
    if (!zip) { aki.zip = ''; aki.slots = null; aki.msg = ''; akiRender(); return; }
    if (zip === aki.zip && akiKey() === aki.key && aki.slots) return;
    var my = ++aki.seq, c = akiCounts();
    aki.zip = zip; aki.need = need; aki.key = akiKey(); aki.loading = true; aki.msg = ''; akiRender();
    var p = AKI_URL
      ? akiGet('action=availability&zip=' + zip + '&units=' + c.units + '&auto=' + c.auto + '&tenkase=' + c.tenkase + '&amount=' + total())
      : c.tenkase ? Promise.resolve({ ok: true, slots: [], note: '天井埋め込み（天カセ）は、担当が対応できるスタッフと日程を確かめてからご案内します。「ほかの日を相談する」からご希望日をお送りください。' })
      : akiDemo(zip, need);
    p.then(function (o) {
      if (my !== aki.seq) return;
      aki.loading = false;
      if (!o || !o.ok) { aki.slots = []; aki.msg = (o && o.error) || 'いま空きを読めません。「ほかの日を相談する」からご希望日をお送りください。'; }
      else { aki.slots = o.slots || []; aki.areaLabel = o.areaLabel || ''; aki.msg = o.note || ''; }
      // 12/19 指示箱11番の1：選んでいた○が×になった時（読み直し・送った時に埋まっていた）は、黙って外さず「埋まりました」と出し、その日を目立たせる
      var before = aki.picks.slice(); if (aki.forceLost) { before.unshift(aki.forceLost); }
      aki.picks = aki.picks.filter(function (p) { return aki.slots.some(function (s) { return s.date === p.date && s.windowNo === p.windowNo && s.status === '○'; }); });
      var lost = before.filter(function (p) { return !aki.picks.some(function (q) { return q.date === p.date && q.windowNo === p.windowNo; }); });
      aki.picked = aki.picks[0] || null;
      aki.page = 0;
      aki.lost = lost; aki.forceLost = null;
      if (lost.length) {
        var dates = []; aki.slots.forEach(function (s) { if (dates.indexOf(s.date) < 0) dates.push(s.date); });
        var at = dates.indexOf(lost[0].date); if (at >= 0) aki.page = Math.floor(at / 7);
        track('空き：選んでいた枠が埋まった', lost.map(function (p) { return p.date + ' 枠' + p.windowNo; }).join(' '));
      }
      akiRender();
      track('空き表示', (aki.slots.length ? '表あり' : '表なし') + ' 枠数:' + need);
    }, function () {
      if (my !== aki.seq) return;
      aki.loading = false; aki.slots = []; aki.msg = 'いま空きを読めません。「ほかの日を相談する」からご希望日をお送りください。'; akiRender();
    });
  }
  // 「②12:00〜14:00」→「12:00〜14:00 の間に到着」（作業の時間と思われないように。11/25 三浦さん）
  function akiArrive(label) { var t = String(label || '').replace(/^[①②③]\s*/, ''); return t ? t + ' の間に到着' : ''; }
  function akiPickIndex(d, k) { for (var i = 0; i < aki.picks.length; i++) if (aki.picks[i].date === d && aki.picks[i].windowNo === k) return i; return -1; }
  function akiUsingTable() { return !aki.manual && !!(aki.slots && aki.slots.length); }
  function akiDateLabel(ymd) { var d = new Date(ymd + 'T00:00:00Z'); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '（' + AKI_DOW.charAt(d.getUTCDay()) + '）'; }
  function akiRender() {
    var box = $('akiBox'); if (!box) return;
    var use = akiUsingTable();
    // 版17：年/月/日で選ぶ古い欄は、「ほかの日を相談する」を押した時だけ出す
    document.querySelectorAll('.bk .dateblk, .bk .datenote').forEach(function (b) { b.hidden = !aki.manual; });
    var h = '<div class="akihead">空いている日時から選ぶ</div>';
    if (aki.lost && aki.lost.length && !aki.loading) {
      h += '<div class="akilostmsg" role="alert"><b>選んでいた日時が埋まりました。選び直してください。</b><br>' + aki.lost.map(function (p) { return akiDateLabel(p.date) + ' ' + esc(akiArrive(p.label)); }).join('、') + ' は、ほかの方の予約が先に入りました（表で赤く囲んだ日です）。'
        + (aki.picks.length ? '<br>いまは、残っていた希望が上から順に第1希望になっています（' + aki.picks.map(function (p, i) { return '第' + (i + 1) + '：' + akiDateLabel(p.date); }).join('、') + '）。よければこのまま送るか、○を選び直してください。' : '<br>○を選び直してから、もう一度「この内容で予約する」を押してください（まだ予約は入っていません）。') + '</div>';
    }
    if (!AKI_URL) h += '<p class="akidemo">【試し】いまは作りものの空きです（本物のデスクとはまだつながっていません）</p>';
    if (!aki.zip) h += '<p class="akihint">郵便番号を入れると空きが出ます。</p>';
    else if (aki.loading) h += '<p class="akihint">空きを調べています…（10秒ほどかかることがあります）</p>';
    else if (!use) {
      if (aki.manual) {
        h += '<p class="akihint">下の欄に、ご希望の日を3つ書いてください。担当者よりご連絡します。</p>';
        if (aki.slots && aki.slots.length) h += '<button type="button" class="akilink" data-aki="back">○×の表にもどる</button>';
      } else {
        h += '<p class="akihint">' + esc(aki.msg || '') + '</p><p class="akihint">この地域・この内容は、○×の表でご案内できません。下の「ほかの日を相談する」からご希望日をお送りください。</p>';
        h += '<button type="button" class="akilink" data-aki="manual">ほかの日を相談する（希望日を3つ書く）</button>';
      }
    } else {
      var dates = []; aki.slots.forEach(function (s) { if (dates.indexOf(s.date) < 0) dates.push(s.date); });
      var per = 7, pages = Math.ceil(dates.length / per); if (aki.page >= pages) aki.page = pages - 1;
      var shown = dates.slice(aki.page * per, aki.page * per + per), labels = [1, 2, 3].map(function (k) { var s = aki.slots.find(function (x) { return x.windowNo === k; }); return s ? s.label : ''; });
      h += '<p class="akihint">' + esc(aki.areaLabel) + ' の空き（' + aki.need + '枠ぶんの作業）。○を押した順に、第1・第2・第3希望になります（第1希望だけでも送れます）。</p>';
      h += '<table class="akitbl"><thead><tr><th>日付</th>' + labels.map(function (l) { var m = String(l).match(/^([①②③])?\s*(.*)$/); var end = fx17EndLabel(l); return '<th><span class="akiarr">到着 ' + esc(fx17ArriveShort(l)) + '</span>' + (end ? '<span class="akiend">終了目安<br>' + esc(end) + '</span>' : '') + '</th>'; }).join('') + '</tr></thead><tbody>';
      shown.forEach(function (d) {
        var w = new Date(d + 'T00:00:00Z').getUTCDay();
        var lostDay = (aki.lost || []).some(function (p) { return p.date === d; });
        h += '<tr' + (lostDay ? ' class="akilostrow"' : '') + '><th class="' + (w === 0 ? 'sun' : w === 6 ? 'sat' : '') + '">' + akiDateLabel(d) + (lostDay ? '<br><small>埋まりました</small>' : '') + '</th>';
        [1, 2, 3].forEach(function (k) {
          var s = aki.slots.find(function (x) { return x.date === d && x.windowNo === k; });
          var at = akiPickIndex(d, k), sel = at >= 0;
          h += s && s.status === '○' ? '<td><button type="button" class="akio' + (sel ? ' on' : '') + '" data-d="' + d + '" data-k="' + k + '" aria-label="' + akiDateLabel(d) + ' ' + esc(akiArrive(s.label)) + ' 空きあり">' + (sel ? '第' + (at + 1) + '<br>希望' : '○') + '</button></td>' : '<td class="akix" aria-label="空きなし">×</td>';
        });
        h += '</tr>';
      });
      h += '</tbody></table><div class="akipager"><button type="button" data-aki="prev"' + (aki.page ? '' : ' disabled') + '>← 前の週</button><span>' + (aki.page + 1) + ' / ' + pages + '</span><button type="button" data-aki="next"' + (aki.page < pages - 1 ? '' : ' disabled') + '>次の週 →</button></div>';
      h += '<p class="akinote">○＝空きあり、×＝埋まり・お休み。担当が型番などを確かめてから、確定のご連絡をします。</p>';
      if (aki.picked && /15:00/.test(String(aki.picked.label || '')) && fx17EndLabel(aki.picked.label)) h += '<p class="akilate" id="akiLate">到着が18時近くになることがあります。終了の目安は' + esc(fx17EndLabel(aki.picked.label)) + 'です。</p>';
      if (aki.picks.length) h += '<div class="akipicked">' + aki.picks.map(function (p, i) { return '第' + (i + 1) + '希望：<b>' + akiDateLabel(p.date) + '</b> <span class="akiarr">' + esc(akiArrive(p.label)) + '</span>'; }).join('<br>') + (aki.picks.length < 3 ? '<br><small>第' + (aki.picks.length + 1) + '希望もあると、早く決まりやすくなります（任意）。もう一度押すと外れます。</small>' : '<br><small>もう一度押すと外れます。</small>') + '<br><small>第1希望の日時を、送ってから少しの間お取り置きします。第2・第3希望は、ほかの方が先に決まることがあります。</small></div>';
      h += '<button type="button" class="akilink" data-aki="manual">合う○が無い・ほかの日を相談する（希望日を3つ書く）</button>';
    }
    box.innerHTML = h;
  }
  // 画面の部品ができてから（build.mjs が $('f_nominate') の行の前で呼ぶ）
  function akiInit() {
    // 11/26：?aki= で試験用のデスクにつないでいる時は、帯の文を実際の動きに合わせる
    if (AKI_URL) { var bs = document.querySelector('.testband small'); if (bs) bs.textContent = '送ると、試験用の予約デスク（C999）の予約台帳に1件入ります（○を選んだ時は仮押さえ）。お名前・電話・メール・住所も入るので、作りもののお名前・電話でお試しください。本番の予約台帳には入りません。確認メールは、入れたアドレスではなく運営の試験用の受信箱に届きます。'; }
    $('akiBox').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.d) {
        var s = aki.slots.find(function (x) { return x.date === b.dataset.d && x.windowNo === Number(b.dataset.k); });
        var at = akiPickIndex(b.dataset.d, Number(b.dataset.k));
        if (at >= 0) aki.picks.splice(at, 1);
        else if (s && aki.picks.length < 3) aki.picks.push({ date: s.date, windowNo: s.windowNo, label: s.label });
        aki.picked = aki.picks[0] || null;
        aki.lost = [];
        $('formMsg').hidden = true;
        track('空き選択', (s ? s.date + ' 枠' + s.windowNo : '') + ' 選んだ数:' + aki.picks.length);
      } else if (b.dataset.aki === 'prev') aki.page--;
      else if (b.dataset.aki === 'next') aki.page++;
      else if (b.dataset.aki === 'manual') { aki.manual = true; aki.picked = null; aki.picks = []; track('空き：ほかの日を相談', ''); }
      else if (b.dataset.aki === 'back') aki.manual = false;
    akiRender();
  });
  // 11/30：入力の確かめの案内（「エリアを入力してください。」など）は、その欄を直したら消す・次の案内に変える。仮押さえの案内などは消さない
  function akiRecheckMsg() {
    var m = $('formMsg'); if (!m || m.hidden || !aki.lastCheck || m.textContent !== aki.lastCheck) return;
    var bad = formError();
    if (!bad) { m.hidden = true; aki.lastCheck = ''; }
    else if (bad.text !== m.textContent) { m.textContent = bad.text; aki.lastCheck = bad.text; }
  }
  $('form').addEventListener('change', akiRecheckMsg);
  $('form').addEventListener('input', akiRecheckMsg);
  var akiTimer = null;
  function akiSoon() { clearTimeout(akiTimer); akiTimer = setTimeout(akiLoad, 400); }
  $('f_zip').addEventListener('input', akiSoon);
  $('form').addEventListener('click', function () { if (aki.zip && akiKey() !== aki.key) akiSoon(); });
    akiRender();
  }
  // 表を使っている時：第2・第3希望は聞かない。○を選んでいなければ止める
  function akiSkip(id) { return !aki.manual && (id === 'date1' || id === 'date2' || id === 'date3'); }
  function akiFormError() {
    if (aki.manual || aki.picked) return null;
    return { el: $('akiBox'), text: akiUsingTable() ? '空いている日時の ○ を1つ以上選んでください（合う○が無ければ「ほかの日を相談する」）。' : '郵便番号を入れて空いている日時の○を選ぶか、「ほかの日を相談する」を押してください。' };
  }
  function akiApply(data) {
    if (!akiUsingTable() || !aki.picked) return;
    if (!aki.memoId) { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', m = 'AK-'; for (var i = 0; i < 8; i++) m += a.charAt(Math.floor(Math.random() * a.length)); aki.memoId = m; }
    var pk = aki.picks;
    data.date1 = pk[0].date + ' ' + akiArrive(pk[0].label); data.time1 = akiArrive(pk[0].label);
    data.date2 = pk[1] ? pk[1].date + ' ' + akiArrive(pk[1].label) : ''; data.date3 = pk[2] ? pk[2].date + ' ' + akiArrive(pk[2].label) : '';
    if (pk[1]) data.time2 = akiArrive(pk[1].label); else delete data.time2;
    if (pk[2]) data.time3 = akiArrive(pk[2].label); else delete data.time3;
  }
  function akiMark() { return '【空きから選択】' + aki.picked.date + ' ' + aki.picked.label.replace(/\s+/g, '') + ' ' + aki.areaLabel.replace(/\s+/g, '') + ' ' + aki.memoId; }
  // 送る直前：席取りメモ（日付・枠・郵便番号・台数だけ）。たった今ほかの方が取っていたら止めて選びなおしてもらう
  // 11/29 テストのあと：通信の失敗・返事が読めない・受付番号（C999-K-…）が返らない・混み合い（busy）の時は、
  //   「受け付けた」として先に進まない。少しあけて自動で1回だけ送り直し、それでもだめなら案内を出して送信ボタンを戻す。
  //   送り直しは同じ席取りメモ番号（memoId）で送るので、1回目が届いていても二重にはならない（デスクは同じ受付番号を返す）。
  var AKI_FAIL_MSG = '申し訳ございません。ただいま仮押さえができませんでした。1分ほどおいて、もう一度お試しいただけますでしょうか';
  var AKI_RETRY_WAIT = { fail: [2000, 4000], busy: [2000, 5000] };
  function akiWait(range) { var ms = range[0] + Math.floor(Math.random() * (range[1] - range[0] + 1)); return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function akiHoldOnce(body) {
    return akiPost(body).then(function (t) {
      var j = null; try { j = JSON.parse(t); } catch (_) {}
      return j && typeof j === 'object' ? j : { ok: false, error: 'unreadable' };
    }, function () { return { ok: false, error: 'network' }; });
  }
  // デスク（C999 のテスト）が仮押さえ行を作れた時だけ「受け付けた」
  function akiHoldDone(j) { return !!(j && j.ok && /^C999-K/.test(String(j.jobId || ''))); }
  function akiHoldRetryKind(j) {
    if (akiHoldDone(j)) return '';
    if (j && j.error === 'busy') return 'busy';
    if (!j || j.ok || /^(network|unreadable)$/.test(j.error || '')) return 'fail';   // 通信の失敗・読めない・番号なし
    return '';
  }
  // 11/30：送れたら、選んだ印と席取りメモ番号を消し、次に表を出す時はデスクに聞き直す（前に読んだ表を使い回さない）
  function akiAfterSent() {
    aki.picks = []; aki.picked = null; aki.memoId = ''; aki.slots = null; aki.zip = ''; aki.key = '';
    setTimeout(akiLoad, 0);
  }
  // 12/3 段階0：送信1回（kind=aki.book）で、予約の中身と選んだ○を一緒に C999 の窓口へ。予約台帳に R の受付番号（C999-R…）の行ができた時だけ完了。
  //   失敗の時は ■1 と同じく自動で1回だけ送り直す（同じ送信番号なので、1回目が届いていても二重の行はできない）。
  function akiNewMemoId() { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', m = 'AK-'; for (var i = 0; i < 8; i++) m += a.charAt(Math.floor(Math.random() * a.length)); return m; }
  function akiBookDone(j) { return !!(j && j.ok && /^C999-R\d{6}-\d{4}$/.test(String(j.jobId || ''))); }
  function akiBookRetryKind(j) {
    if (akiBookDone(j)) return '';
    if (j && j.error === 'busy') return 'busy';
    if (!j || j.ok || /^(network|unreadable)$/.test(j.error || '')) return 'fail';
    return '';
  }
  function akiBook(data) {
    var c = akiCounts(), pk = akiUsingTable() ? aki.picked : null;
    if (!aki.memoId) aki.memoId = akiNewMemoId();
    var body = {
      kind: 'aki.book', memoId: aki.memoId, name: data.name || '', phone: data.phone || '', email: data.email || '',
      zip: pk ? aki.zip : (akiZipNow() || ''), area: data.area || '', address: data.address || '',
      units: c.units, auto: c.auto, tenkase: c.tenkase, amount: total(), payment: data.payment || '',
      note: [data.parking ? '【駐車場】' + data.parking : '', data.note || ''].filter(Boolean).join('\n')
    };
    if (pk) { body.date = pk.date; body.slotNo = pk.windowNo; }
    return akiHoldOnce(body)
      .then(function (j) {
        var kind = akiBookRetryKind(j);
        if (!kind) return j;
        return akiWait(AKI_RETRY_WAIT[kind]).then(function () { return akiHoldOnce(body); });
      })
      .then(function (j) {
        if (akiBookDone(j)) { var id = String(j.jobId); akiAfterSent(); return id; }
        if (j && j.error === 'taken') {
          aki.forceLost = aki.picks.shift(); aki.picked = aki.picks[0] || null; aki.slots = null; aki.zip = ''; aki.memoId = ''; akiLoad(); $('akiBox').scrollIntoView({ block: 'center' });
          throw akiFail('選んでいた日時が埋まりました。選び直してください（まだ予約は入っていません）。');
        }
        if (j && /^(bad_zip|bad_input|off)$/.test(j.error || '') && j.message) throw akiFail(j.message);
        throw akiFail(AKI_FAIL_MSG);
      });
  }
  function akiFail(msg) { var e = new Error(msg || AKI_FAIL_MSG); e.akiMsg = true; return e; }
  function akiBeforeSend(data) {
    if (!akiUsingTable() || !aki.picked) return Promise.resolve();
    var c = akiCounts(), pk = aki.picked;
    if (!AKI_URL) { aki.demoTaken[pk.date + '|' + pk.windowNo] = 1; return Promise.resolve(); }
    var body = { kind: 'aki.hold', memoId: aki.memoId, zip: aki.zip, date: pk.date, slotNo: pk.windowNo, units: c.units, auto: c.auto, tenkase: c.tenkase, amount: total() };
    // テスト版だけ：試験用のデスク（C999）の仮押さえ行に、入れたお名前だけを渡す（電話・メール・住所は渡さない）。本番のページには入らない部分
    if (data && data.name) body.testName = String(data.name).slice(0, 20);
    aki.lastJobId = '';
    return akiHoldOnce(body)
      .then(function (j) {
        var kind = akiHoldRetryKind(j);
        if (!kind) return j;
        return akiWait(AKI_RETRY_WAIT[kind]).then(function () { return akiHoldOnce(body); });   // 自動で1回だけ送り直す
      })
      .then(function (j) {
        if (akiHoldDone(j)) { aki.lastJobId = String(j.jobId); akiAfterSent(); return; }
        if (j && j.error === 'taken') {
          aki.picks.shift(); aki.picked = aki.picks[0] || null; aki.slots = null; aki.zip = ''; akiLoad(); $('akiBox').scrollIntoView({ block: 'center' });
          throw akiFail(j.message || '選んだ日時を受け付けられませんでした');
        }
        // 郵便番号の誤りなど、お客様が直せるものはデスクの案内を出す。それ以外（通信・混み合い・番号なし・上限）は同じ案内
        if (j && /^(bad_zip|off)$/.test(j.error || '') && j.message) throw akiFail(j.message);
        throw akiFail(AKI_FAIL_MSG);
      });
  }
