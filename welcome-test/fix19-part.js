
  // ---------- テスト版だけ：12/19 指示箱11番の直し（12/18 夜の全体テストの意見） ----------
  // 5. ペットの種類と、水槽・ケージ（60×45cm以上は相談）。備考の【ペット】の行に書く
  function fx19PetMore(data) {
    if (data.pet !== 'あり') return '';
    var kinds = Array.prototype.slice.call(document.querySelectorAll('input[name=pet_kind]:checked')).map(function (c) { return c.value; });
    var other = ($('f_petKindOther') && $('f_petKindOther').value || '').trim().slice(0, 30);
    if (other) kinds.push(other);
    var tank = document.querySelector('input[name=tank]:checked');
    return (kinds.length ? '（' + kinds.join('・') + '）' : '') + (tank ? ' 水槽・ケージ：' + tank.value + (tank.value === 'あり（60×45cm以上）' ? '【要相談】' : '') : '');
  }
  // 7・8. 送り先（?aki= の C999）につながっていない時は、送らずに止める（前は見本の受付番号 T… を出して「受け付けました」に見えた）
  var FX19_NO_DEST = 'このページは予約の受け口につながっていません。送っていないので、まだ受付にはなっていません。案内のリンク（最後に「?aki=…」が付いたもの）から開き直してください。';
  function fx19Dest() { return !!(AKI_URL || CONFIG.GAS_URL); }
  function fx19Init() {
    document.querySelectorAll('input[name=pet]').forEach(function (r) { r.addEventListener('change', function () { var row = $('petMoreRow'); if (row) row.hidden = !(r.checked && r.value === 'あり'); }); });
    document.querySelectorAll('input[name=tank]').forEach(function (r) { r.addEventListener('change', function () { var n = $('tankBig'); if (n) n.hidden = !(r.checked && r.value === 'あり（60×45cm以上）'); }); });
    var oth = document.querySelector('input[name=pet_kind][value=その他]');
    if (oth) oth.addEventListener('change', function () { $('f_petKindOther').hidden = !oth.checked; });
    if (!fx19Dest() && !/[?&](thanks|faq)=/.test(location.search)) {
      var b = document.createElement('div'); b.className = 'fx19nodest'; b.setAttribute('role', 'alert'); b.id = 'fx19nodest';
      b.textContent = FX19_NO_DEST;
      var band = document.querySelector('.testband'); if (band) band.parentNode.insertBefore(b, band.nextSibling);
    }
  }
