
  // ---------- テスト版だけ：12/5 のテストで出た意見の直し（必須の色・入力ミスの出し方・お掃除機能付きかわからない） ----------
  // 12/15：試しページではメール欄は空でも送れる（12/18 はメールを入れるのは2〜3人だけ。入れた時は形を確かめる）
  var fx = { req: ['f_zip', 'f_name', 'f_kana', 'f_phone', 'f_area', 'f_address', 'date1', 'date2', 'date3'] };
  var FX_LABEL = { f_name: 'お名前', f_kana: 'ふりがな', f_phone: '電話番号', f_email: 'メールアドレス', f_area: '都道府県', f_zip: '郵便番号', f_address: 'ご住所', date1: '作業日第一希望', date2: '作業日第二希望', date3: '作業日第三希望' };
  function fxHan(s) { return String(s || '').replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }); }
  function fxDigits(s) { return fxHan(s).replace(/[^0-9]/g, ''); }
  // 1つの欄を調べる。良ければ ''、だめなら理由
  function fxFieldError(id) {
    var el = $(id); if (!el) return '';
    var v = (el.value || '').trim();
    if (/^date[123]$/.test(id) && akiSkip(id)) return '';
    if (!v) return fx.req.indexOf(id) >= 0 ? FX_LABEL[id] + (el.tagName === 'SELECT' || el.type === 'date' ? 'を選んでください。' : 'を入力してください。') : '';
    if (id === 'f_phone') {
      var p = fxDigits(v);
      if (p.charAt(0) !== '0') return '電話番号は 0 から始まる番号を入力してください（例：09012345678）。';
      if (p.length < 10 || p.length > 11) return '電話番号は 0 から始まる数字10〜11けたで入力してください（いま ' + p.length + ' けたです）。';
    }
    if (id === 'f_address' && fx17AddrBad(v)) return '郵便番号とご住所が合っていません。郵便番号か、ご住所をご確認ください。';
    if (id === 'f_zip') { var z = fxDigits(v); if (z.length !== 7) return '郵便番号は数字7けたで入力してください（いま ' + z.length + ' けたです）。'; }
    if (id === 'f_email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return 'メールアドレスの形をご確認ください（例：name@example.com）。';
    if (el.type === 'date' && el.min && v < el.min) return FX_LABEL[id] + 'は ' + el.min.replace(/-/g, '/') + ' 以降の日付を選んでください。';
    return '';
  }
  // 欄のすぐ下に赤字で理由を出す／消す
  function fxMark(el, text) {
    if (!el) return;
    var box = el.nextElementSibling && el.nextElementSibling.classList.contains('fxerr') ? el.nextElementSibling : null;
    if (!text) { el.classList.remove('fxbad'); el.removeAttribute('aria-invalid'); if (box) box.remove(); return; }
    el.classList.add('fxbad'); el.setAttribute('aria-invalid', 'true');
    if (!box) { box = document.createElement('div'); box.className = 'fxerr'; box.setAttribute('role', 'alert'); el.parentNode.insertBefore(box, el.nextSibling); }
    box.textContent = text;
  }
  // 全部まとめて調べる。[{ el, text }]（上から順）
  function fxAll() {
    var list = [];
    if (st.units + st.tenkase < 1) list.push({ el: $('o_units').closest('.row-item'), text: 'エアコンの台数を選んでください。' });
    // 版17：画面の上から順（郵便番号 → 都道府県 → ご住所 → お住まい → 日時 → お名前…）
    ['f_zip', 'f_area', 'f_address'].forEach(function (id) { var t = fxFieldError(id); if (t) list.push({ el: $(id), text: t }); });
    if (!document.querySelector('input[name=housing]:checked')) list.push({ el: $('housing'), text: 'お住まいのタイプを選んでください。' });
    var akiE = akiFormError(); if (akiE) list.push(akiE);
    ['date1', 'date2', 'date3'].forEach(function (id) { var t = fxFieldError(id); if (t) list.push({ el: $(id), text: t }); });
    ['f_name', 'f_kana', 'f_phone', 'f_email'].forEach(function (id) { var t = fxFieldError(id); if (t) list.push({ el: $(id), text: t }); });
    if (!document.querySelector('input[name=pet]:checked')) list.push({ el: $('pet'), text: 'ペットの有無を選んでください。' });
    return list;
  }
  function fxShowAll(list) {
    Array.prototype.slice.call(document.querySelectorAll('.bk .fxbad')).forEach(function (el) { fxMark(el, ''); });
    list.forEach(function (b) { fxMark(b.el, b.text); });
  }
  // 送信を押した時・案内が出ている間の直し：全部調べて、いちばん上のミスを返す（案内の文は件数つき）
  var formErrorOld = formError;
  formError = function () {
    var list = fxAll();
    fxShowAll(list);
    if (!list.length) return null;
    return { el: list[0].el, text: list.length === 1 ? list[0].text : '入力をご確認ください（' + list.length + 'か所）。赤い枠の欄に、理由を赤字で出しています。' };
  };
  // いちばん上のミスの欄を、赤い枠で3回点滅させる
  function fxBlink(el) {
    if (!el) return;
    el.classList.remove('fxblink'); void el.offsetWidth; el.classList.add('fxblink');
    setTimeout(function () { el.classList.remove('fxblink'); }, 2000);
    try { if (el.focus && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.focus({ preventScroll: true }); } catch (_) {}
  }
  function fxInit() {
  // 欄から次へ移った時にも、その場で調べる
  ['f_name', 'f_kana', 'f_phone', 'f_email', 'f_area', 'f_zip', 'f_address', 'date1', 'date2', 'date3'].forEach(function (id) {
    var el = $(id); if (!el) return;
    el.addEventListener('blur', function () { fxMark(el, fxFieldError(id)); });
    el.addEventListener('input', function () { if (el.classList.contains('fxbad') && !fxFieldError(id)) fxMark(el, ''); });
    el.addEventListener('change', function () { if (el.classList.contains('fxbad') && !fxFieldError(id)) fxMark(el, ''); });
  });
  ['housing', 'pet'].forEach(function (id) { $(id).addEventListener('change', function () { fxMark($(id), ''); }); });
  // 12/15：メール欄は任意（試験の確認メールは運営の試験用の受信箱に届く）
  (function () { var l = document.querySelector('label[for=f_email] > small'); if (l) l.textContent = '任意（入れなくても送れます）'; })();
  // 必須の欄：薄い黄色の背景＋赤い「必須」マーク（任意の欄は今までどおり）
  Array.prototype.slice.call(document.querySelectorAll('#form label > small')).forEach(function (s) {
    var m = /^必須(.*)$/.exec(s.textContent.trim()); if (!m) return;
    var badge = document.createElement('small'); badge.className = 'req'; badge.textContent = '必須';
    s.parentNode.insertBefore(badge, s);
    if (m[1]) { s.textContent = m[1]; s.classList.remove('req'); s.parentNode.insertBefore(document.createTextNode(' '), s); } else s.remove();
    var target = badge.parentNode.htmlFor && $(badge.parentNode.htmlFor);
    if (target) target.classList.add('fxmust');
  });
  ['housing', 'pet'].forEach(function (id) { $(id).classList.add('fxmustbox'); });
  $('f_autoUnknown').addEventListener('change', function () { if (!fxUnknown()) st.auto = 0; renderEst(); });
  }
  // お掃除機能付きかわからない：概算は高い方（壁掛けを全部お掃除機能付き）で出す
  function fxUnknown() { var c = $('f_autoUnknown'); return !!(c && c.checked); }
  function fxUnknownNote() { return fxUnknown() ? '【お掃除機能付きかわからない】概算は「お掃除機能付き」で計算しています。当日、通常タイプとわかったら料金は下がります。\n' : ''; }
  var renderEstOld = renderEst;
  renderEst = function () {
    if (fxUnknown()) st.auto = st.units;
    renderEstOld();
    var on = fxUnknown();
    Array.prototype.slice.call(document.querySelectorAll('.bk .ctr button[data-k=auto]')).forEach(function (b) { if (on) b.disabled = true; });
    $('autoUnknownNote').hidden = !on;
    if (st.units + st.tenkase > 0) fxMark($('o_units').closest('.row-item'), '');
  };
  var resetFormOld = resetForm;
  resetForm = function () { resetFormOld(); fxShowAll([]); $('autoUnknownNote').hidden = true; };
  // 送ったあとの画面：確認メールは2通・見当たらない時の案内（公式LINEは CONFIG.LINE_URL。空なら【公式LINEのURL】のまま出す）
  function fxMailNote() {
    var line = CONFIG.LINE_URL ? '<a href="' + esc(CONFIG.LINE_URL) + '" target="_blank" rel="noopener">公式LINE</a>' : '公式LINE【公式LINEのURL】';
    return '<span class="mail2note">1通目が届いて2通目が見当たらない時は、迷惑メールフォルダをご確認ください。それでも見つからない時は' + line + 'からご連絡ください。</span>';
  }
