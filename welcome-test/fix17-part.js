
  // ---------- テスト版だけ：版17（12/5 テストの直し。郵便番号から住所・送信中の表示・完了画面・作業の目安時間） ----------
  // 設定の値。送り元のアドレスはまだ決まっていないので空（空のあいだは、その行を出さない）。
  // 目安の分数は仮の値（三浦さんに確認中）。いまは送信後の質問コーナー（welcome/thanks.js の A02）と同じ数字にしてある
  var FX17 = {
    MAIL_FROM: '',
    WORK_MIN: { normal: [60, 90], auto: [90, 120], set3: 15, omatome: 10, coat: 10, outdoor: 10, drain: 10 },
    ARRIVE: { '9時〜12時': [480, 540], '12時〜15時': [720, 840], '15時〜18時': [900, 1080] }
  };
  var fx17 = { zipDone: '', auto: '', t0: 0, timer: null, lastSec: 0 };
  // 4. 郵便番号7けた → 都道府県・市区町村・町名まで自動で入れる（空きの表は aki-part.js が同じ入力で出す）
  function fx17Zip() {
    var z = akiZipNow(), note = $('zipNote');
    if (!z) { fx17.zipDone = ''; fx17.addr = null; if (note) note.textContent = '郵便番号を入れると、ご住所の途中までと、空いている日時が出ます。'; return; }
    if (z === fx17.zipDone) return;
    fx17.zipDone = z; fx17.addr = null;
    akiJsonp('https://zipcloud.ibsnet.co.jp/api/search?zipcode=' + z).then(function (o) {
      if (akiZipNow() !== z) return;
      var r = o && o.results && o.results[0];
      if (!r) { note.textContent = 'この郵便番号が見つかりませんでした。数字をご確認ください。'; return; }
      var core = r.address1.replace(/[都府県]$/, ''), sel = $('f_area'), hit = '';
      Array.prototype.slice.call(sel.options).forEach(function (op) { if (op.value === core) hit = core; });
      fx17.addr = { pref: r.address1, city: r.address2, area: hit || 'その他（備考にご記入ください）', full: r.address1 + r.address2 + r.address3 };
      fx17Keep(true);
    }, function () { note.textContent = '住所を自動で入れられませんでした。都道府県とご住所を入力してください。'; });
  }
  // 差しかえ（12/5）：住所は郵便番号から引いた値を優先する。ブラウザの自動入力などで別の住所が入っても、郵便番号の住所に直す。
  //   focus=true の時は「番地・建物名・部屋番号だけ入れてください」と出して、住所の欄の終わりにカーソルを置く
  function fx17AddrBad(v) {
    var a = fx17.addr; if (!a || !akiZipNow()) return false;
    v = String(v || '').replace(/\s+/g, '');
    return !(v.indexOf(a.pref + a.city) === 0 || v.indexOf(a.city) === 0);
  }
  function fx17Keep(focus) {
    var a = fx17.addr, el = $('f_address'), sel = $('f_area'); if (!a) return;
    var fixed = false;
    if (sel.value !== a.area) { sel.value = a.area; fixed = true; }
    if (fx17AddrBad(el.value) || !(el.value || '').trim()) { el.value = a.full; fixed = true; }
    if (fixed || focus) {
      $('zipNote').textContent = '「' + a.full + '」まで入れました。番地・建物名・部屋番号だけ入れてください。';
      fxMark(sel, ''); fxMark(el, '');
    }
    if (focus) { try { el.focus({ preventScroll: true }); var n = el.value.length; el.setSelectionRange(n, n); } catch (_) {} }
  }
  // 6. 作業の目安時間（台数・お掃除機能付き・オプションから）。[短い方, 長い方]（分）。壁掛けが0台なら null
  function fx17Work() {
    var W = FX17.WORK_MIN, auto = Math.min(st.auto || 0, st.units || 0), normal = (st.units || 0) - auto;
    if (!normal && !auto) return null;
    var add = 0; ['set3', 'omatome', 'coat', 'outdoor', 'drain'].forEach(function (k) { add += (st[k] || 0) * W[k]; });
    return [normal * W.normal[0] + auto * W.auto[0] + add, normal * W.normal[1] + auto * W.auto[1] + add];
  }
  function fx17Hm(min) { var h = Math.floor(min / 60), m = min % 60; return (h ? h + '時間' : '') + (m || !h ? m + '分' : ''); }
  function fx17Clock(min) { var h = Math.floor(min / 60), m = min % 60; return h + '時' + (m === 30 ? '半' : m ? m + '分' : ''); }
  function fx17Window(label) { var m = String(label || '').match(/(\d{1,2}):(\d{2})\s*〜\s*(\d{1,2}):(\d{2})/); return m ? [m[1] * 60 + +m[2], m[3] * 60 + +m[4]] : null; }
  // 8. ○×の表の見出し：「到着 8〜9時」と「終了目安 ○時ごろ」（いちばん遅く着いて、長い方の作業時間で終わる時刻。駐車場の答えの終わりと同じ数字）
  function fx17ArriveShort(label) { var w = fx17Window(label); return w ? fx17Clock(w[0]).replace(/時$/, '') + '〜' + fx17Clock(w[1]) : String(label || '').replace(/^[①②③]\s*/, ''); }
  function fx17EndLabel(label) { var w = fx17Window(label), k = fx17Work(); return w && k ? fx17Clock(w[1] + k[1]) + 'ごろ' : ''; }
  // 第1希望の「到着の時間の幅」[早い方, 遅い方]（0時からの分）。まだ選んでいなければ null
  function fx17Arrive() {
    if (!aki.manual && aki.picked) {
      return fx17Window(aki.picked.label);
    }
    if (aki.manual && $('date1').value) { var r = document.querySelector('input[name=time1]:checked'); return (r && FX17.ARRIVE[r.value]) || null; }
    return null;
  }
  function fx17RenderTime() {
    var w = fx17Work(), box = $('workTime'), faq = $('fx17faq'); if (!box || !faq) return;
    var ten = st.tenkase ? '天井埋め込み（天カセ）の分は、機種で変わるので担当者よりご案内します。' : '';
    if (!w) { box.innerHTML = ten ? '<b>作業時間の目安</b>' + esc(ten) : ''; box.hidden = !ten; faq.hidden = true; return; }
    var span = fx17Hm(w[0]) + '〜' + fx17Hm(w[1]), a = fx17Arrive();
    box.hidden = false;
    box.innerHTML = '<b>作業時間の目安</b><span class="v" id="workSpan">' + span + '</span><small>スタッフ1名で伺う目安です。機種や設置の状況で長くなることがあります。' + esc(ten) + '</small>';
    var end = a ? fx17Clock(a[0] + w[0]) + 'ごろ〜' + fx17Clock(a[1] + w[1]) + 'ごろ' : '', park = a ? fx17Clock(a[0]) + ' から ' + fx17Clock(a[1] + w[1]) + ' ごろまで' : '';
    faq.hidden = false;
    faq.innerHTML = '<b class="h">よくある質問（いまの台数と日時での答え）</b>'
      + '<p class="q">作業は何分くらいかかりますか？</p><p class="a">だいたい <b id="faqSpan">' + span + '</b> です。' + esc(ten) + '</p>'
      + '<p class="q">何時ごろ終わりますか？</p><p class="a">' + (a ? '第1希望の時間帯だと、到着は ' + fx17Clock(a[0]) + '〜' + fx17Clock(a[1]) + ' のあいだ、終わるのは <b id="faqEnd">' + end + '</b> の目安です（いちばん遅い場合で ' + fx17Clock(a[1] + w[1]) + 'ごろ）。' : '日時を選ぶと、終わる時間の目安が出ます。') + '</p>'
      + '<p class="q">駐車場は何時から何時まで用意すればいい？</p><p class="a">' + (a ? '来客用駐車場を予約する時も、コインパーキングを使う時も、<b id="faqPark">' + park + '</b> を見ておいてください。' : '日時を選ぶと、用意する時間の目安が出ます。来客用駐車場もコインパーキングも、到着のいちばん早い時間から、終わるいちばん遅い時間までが目安です。') + 'コインパーキングの料金は、実費を別にいただきます。</p>';
  }
  var renderEst17Old = renderEst;
  renderEst = function () { renderEst17Old(); if (aki.slots && aki.slots.length && !aki.loading) akiRender(); else fx17RenderTime(); };
  var akiRender17Old = akiRender;
  akiRender = function () { akiRender17Old(); fx17RenderTime(); };
  // 2. 送信中：押した瞬間に大きく知らせる（ボタンは本番と同じく押せなくなる）。かかった秒数を測る
  function fx17SendStart(btn) {
    btn.textContent = '送っています。そのままお待ちください';
    fx17.t0 = Date.now();
    var b = $('fx17sending');
    if (!b) { b = document.createElement('div'); b.id = 'fx17sending'; b.className = 'fx17sending'; b.setAttribute('role', 'status'); b.setAttribute('aria-live', 'polite'); btn.parentNode.insertBefore(b, btn.nextSibling); }
    var tick = function () { b.textContent = '送っています。そのままお待ちください（' + Math.floor((Date.now() - fx17.t0) / 1000) + '秒）。画面を閉じたり、もう一度押したりしないでください。'; };
    tick(); b.hidden = false; clearInterval(fx17.timer); fx17.timer = setInterval(tick, 1000);
  }
  function fx17SendEnd(ok) {
    clearInterval(fx17.timer);
    var b = $('fx17sending'); if (b) b.hidden = true;
    fx17.lastSec = fx17.t0 ? Math.round((Date.now() - fx17.t0) / 100) / 10 : 0;
    window.__lastSendSec = fx17.lastSec;
    track('送信にかかった秒', (ok ? '完了 ' : '失敗 ') + fx17.lastSec);
  }
  // 3. 完了画面：受付番号を大きく・いつ何で連絡が来るか・送り元のアドレス（設定が空のあいだは出さない）
  function fx17Done(id) {
    var from = FX17.MAIL_FROM ? '<br>送り元のアドレス：<b>' + esc(FX17.MAIL_FROM) + '</b>（このアドレスからのメールを受け取れるようにしておいてください）' : '';
    return '<span class="doneidlabel">受付番号</span><b class="doneid" id="doneId">' + esc(id) + '</b>'
      + '<span class="donecontact"><b>48時間以内に、メールでご連絡します。</b>' + from + '</span>'
      + '作業日は、担当者よりご連絡のうえ確定します。' + fxMailNote()
      + (fx17.lastSec ? '<small class="sendsec">【テスト】送信にかかった時間：' + fx17.lastSec + '秒</small>' : '');
  }
  function fx17Init() {
    $('f_zip').addEventListener('input', fx17Zip);
    $('f_zip').addEventListener('change', fx17Zip);
    // 自動入力のようにまとめて入った時は、郵便番号の住所へ直す。手で打って合わなくなった時は直さず、赤字で知らせて送れないようにする（打った中身を消さない）
    $('f_address').addEventListener('input', function (e) { if (!e.inputType || e.inputType === 'insertReplacementText') fx17Keep(false); });
    $('f_area').addEventListener('change', function () { fx17Keep(false); });
    $('form').addEventListener('change', fx17RenderTime);
    fx17RenderTime();
  }
