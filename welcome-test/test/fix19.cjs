// 12/19 指示箱11番（12/18 夜の全体テストの意見）の直しを、スマホの大きさで確かめる。データは全部作りもの。本物の窓口へは送らない。
//   NODE_PATH=$(npm root -g) node welcome-test/test/fix19.cjs [--shots DIR]
// 1 埋まった時に黙って外さない／2 番地が消えない／3 JSONP が止められても fetch で○×／5 ペットの種類と水槽／遅い・途中で切れた時
const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const url = pathToFileURL(path.join(__dirname, '../index.html')).href;
const C999 = 'https://script.google.com/macros/s/TESTC999xyz/exec';
const shotsAt = process.argv.indexOf('--shots');
const shots = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
const SL = (st) => ({ ok: true, areaLabel: '神奈川県横浜市緑区', slots: [
  { date: '2027-01-06', windowNo: 1, label: '①8:00〜9:00', status: st[0] }, { date: '2027-01-06', windowNo: 2, label: '②12:00〜14:00', status: st[1] }, { date: '2027-01-06', windowNo: 3, label: '③15:00〜18:00', status: st[2] },
  { date: '2027-01-07', windowNo: 1, label: '①8:00〜9:00', status: st[3] }, { date: '2027-01-07', windowNo: 2, label: '②12:00〜14:00', status: '○' }, { date: '2027-01-07', windowNo: 3, label: '③15:00〜18:00', status: '○' }] });

async function open(browser, o = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: shots ? 2 : 1 });
  const page = await ctx.newPage();
  const st = { errs: [], books: [], gets: 0, avail: o.avail || SL('○○○○'), plain: 0 };
  page.on('pageerror', e => st.errs.push(e.message));
  await page.route(/zipcloud\.ibsnet\.co\.jp/, async r => {
    if (o.zipDelay) await new Promise(ok => setTimeout(ok, o.zipDelay));
    r.fulfill({ status: 200, contentType: 'text/javascript', body: new URL(r.request().url()).searchParams.get('callback') + '(' + JSON.stringify({ status: 200, results: [{ address1: '神奈川県', address2: '横浜市緑区', address3: '長津田' }] }) + ');' });
  });
  await page.route(/^https:\/\/script\.google\.com\//, async r => {
    const u = r.request().url();
    if (u.includes('AKfycbwzgjuZ_')) return r.abort();
    if (r.request().method() === 'POST') {
      let b = {}; try { b = JSON.parse(r.request().postData()); } catch (e) {}
      if (b.kind !== 'aki.book') return r.fulfill({ status: 200, body: '{}' });
      st.books.push(b);
      const a = (o.book || (() => ({ ok: true, jobId: 'C999-R270104-0101', status: '仮押さえ' })))(st.books.length, b);
      if (a && a.delay) await new Promise(ok => setTimeout(ok, a.delay));
      if (a === 'network' || (a && a.res === 'network')) return r.abort();
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(a.res || a) });
    }
    const q = new URL(u).searchParams;
    if (q.get('action') !== 'availability') return r.fulfill({ status: 200, body: '{}' });
    st.gets++;
    if (q.get('callback')) {
      if (o.blockJsonp) return r.abort();   // Edge の追跡防止などで <script> の読み込みが止められた時のまね
      return r.fulfill({ status: 200, contentType: 'text/javascript', body: q.get('callback') + '(' + JSON.stringify(st.avail) + ');' });
    }
    st.plain++;
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(st.avail) });
  });
  await page.goto(url + '?aki=' + encodeURIComponent(C999));
  await page.getByRole('button', { name: 'はい' }).click();
  await page.getByRole('button', { name: 'ご予約フォームへ進む' }).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'エアコン台数（壁掛け）を増やす' }).click();
  return { page, ctx, st };
}
async function fill(page, o = {}) {
  await page.fill('#f_name', 'テスト 花子'); await page.fill('#f_kana', 'てすと はなこ'); await page.fill('#f_phone', '0000000000');
  await page.fill('#f_zip', '2260027');
  await page.waitForFunction(() => document.getElementById('f_address').value.indexOf('神奈川県横浜市緑区長津田') === 0);
  await page.locator('.akitbl').waitFor();
  await page.fill('#f_address', '神奈川県横浜市緑区長津田9-9-9');
  await page.check('input[name=housing][value="戸建て"]'); await page.check('input[name=pet][value="' + (o.pet || 'なし') + '"]');
}
const snap = async (page, n) => { if (shots) { await page.screenshot({ path: path.join(shots, n + '.png'), fullPage: false }); } };

(async () => {
  const browser = await chromium.launch();

  // 1. 送った時に第1希望が埋まっていた（taken）→ 黙って繰り上げず「埋まりました。選び直してください」・その日を赤く
  {
    const { page, ctx, st } = await open(browser, { book: (n) => n === 1 ? { ok: false, error: 'taken', message: 'その日時は、たった今ほかの方が選ばれました' } : { ok: true, jobId: 'C999-R270104-0102', status: '仮押さえ' } });
    await fill(page);
    await page.locator('.akio[data-d="2027-01-06"][data-k="2"]').click();
    await page.locator('.akio[data-d="2027-01-07"][data-k="3"]').click();
    st.avail = SL('○×○○');   // 送ったあとに読み直すと、選んでいた 1/6 ② が×
    await page.getByRole('button', { name: 'この内容で予約する' }).click();
    await page.locator('#formMsg').filter({ hasText: '選んでいた日時が埋まりました。選び直してください' }).waitFor();
    await page.locator('.akilostmsg').waitFor();
    const box = await page.locator('#akiBox').innerText();
    assert.match(box, /選んでいた日時が埋まりました。選び直してください。/);
    assert.match(box, /1\/6（水） 12:00〜14:00 の間に到着 は、ほかの方の予約が先に入りました/);
    assert.match(box, /残っていた希望が上から順に第1希望になっています（第1：1\/7（木））/, '繰り上がった時は、そう書く（黙って変えない）');
    assert.equal(await page.locator('tr.akilostrow').count(), 1, '埋まった日の行を赤く囲む');
    assert.match(await page.locator('tr.akilostrow th').innerText(), /埋まりました/);
    assert.equal(await page.getByText('ご予約を受け付けました。').isVisible(), false, '受付と出さない');
    assert.equal(await page.inputValue('#f_address'), '神奈川県横浜市緑区長津田9-9-9', '住所はそのまま');
    await page.locator('.akilostmsg').scrollIntoViewIfNeeded(); await snap(page, 'fix1_taken');
    // ○を選び直すと赤い案内が消える。送ると受付
    await page.locator('.akio[data-d="2027-01-06"][data-k="3"]').click();
    assert.equal(await page.locator('.akilostmsg').count(), 0);
    await page.getByRole('button', { name: 'この内容で予約する' }).click();
    await page.getByText('ご予約を受け付けました。').waitFor();
    assert.equal(st.books.length, 2);
    assert.notEqual(st.books[0].memoId, st.books[1].memoId, '選び直したら新しい送信番号');
    assert.deepEqual(st.errs, []);
    await ctx.close();
    console.log('ok 1：送った時に埋まっていたら「選んでいた日時が埋まりました。選び直してください」・その日を赤く・繰り上げは書いて知らせる');
  }
  // 1b. 台数を変えて読み直したら、選んでいた○が×になった → 黙って外さない
  {
    const { page, ctx, st } = await open(browser);
    await fill(page);
    await page.locator('.akio[data-d="2027-01-06"][data-k="1"]').click();
    st.avail = SL('×○○○');
    await page.getByRole('button', { name: 'エアコン台数（壁掛け）を増やす' }).click();
    await page.locator('.akilostmsg').waitFor();
    assert.match(await page.locator('#akiBox').innerText(), /1\/6（水） 8:00〜9:00 の間に到着 は、ほかの方の予約が先に入りました[\s\S]*○を選び直してから/);
    await page.getByRole('button', { name: 'この内容で予約する' }).click();
    assert.match(await page.locator('#formMsg').innerText(), /○ を1つ以上選んで/, '選び直すまで送れない（日時なしでは送れない）');
    assert.equal(st.books.length, 0);
    await ctx.close();
    console.log('ok 1b：読み直しで選んでいた○が×になったら知らせる・日時なしでは送れない');
  }
  // 2. 郵便番号の住所の読み込みが遅く（3秒）、その前に番地を打った → 番地は消えず、頭に郵便番号の住所が付く。自動入力が別の住所を入れても、打った住所に戻る
  {
    const { page, ctx } = await open(browser, { zipDelay: 3000 });
    await page.fill('#f_zip', '2260027');
    await page.locator('#f_address').pressSequentially('1-2-3');
    await page.waitForFunction(() => document.getElementById('f_address').value === '神奈川県横浜市緑区長津田1-2-3', null, { timeout: 8000 });
    await page.locator('#f_address').pressSequentially(' テストハイツ101');
    assert.equal(await page.inputValue('#f_address'), '神奈川県横浜市緑区長津田1-2-3 テストハイツ101');
    await page.evaluate(() => { const a = document.getElementById('f_address'); a.value = '北海道札幌市中央区北1条西2丁目'; a.dispatchEvent(new Event('input', { bubbles: true })); });
    assert.equal(await page.inputValue('#f_address'), '神奈川県横浜市緑区長津田1-2-3 テストハイツ101', '自動入力の別の住所は、前に打った住所に戻す（番地を消さない）');
    // 町名から打った時も頭に足す
    await page.fill('#f_address', '');
    await page.evaluate(() => { const a = document.getElementById('f_address'); a.value = '長津田5-5'; a.dispatchEvent(new Event('input', { bubbles: true })); });
    assert.equal(await page.inputValue('#f_address'), '神奈川県横浜市緑区長津田5-5');
    await ctx.close();
    console.log('ok 2：住所の読み込みが遅くても番地が消えない・自動入力が別の住所を入れても打った住所に戻る');
  }
  // 3. <script> の読み込み（JSONP）が止められるブラウザでも、fetch で○×が出る
  {
    const { page, ctx, st } = await open(browser, { blockJsonp: true });
    await page.fill('#f_zip', '2260027');
    await page.locator('.akitbl').waitFor({ timeout: 15000 });
    assert.ok(st.plain >= 1, 'fetch で聞き直した');
    assert.equal(await page.locator('.akio').count(), 6);
    await ctx.close();
    console.log('ok 3：JSONP が止められても fetch で○×が出る');
  }
  // 5. ペットの種類と水槽（60×45cm以上は相談）→ 備考の【ペット】の行
  {
    const { page, ctx, st } = await open(browser);
    await fill(page, { pet: 'あり' });
    assert.equal(await page.locator('#petMoreRow').isVisible(), true);
    await page.fill('#f_petCount', '2');
    await page.check('input[name=pet_kind][value="猫"]'); await page.check('input[name=pet_kind][value="爬虫類"]');
    await page.check('input[name=pet_kind][value="その他"]'); await page.fill('#f_petKindOther', 'うさぎ');
    await page.check('input[name=tank][value="あり（60×45cm以上）"]');
    assert.equal(await page.locator('#tankBig').isVisible(), true, '60×45cm以上は相談の案内');
    await page.locator('#petMoreRow').scrollIntoViewIfNeeded(); await snap(page, 'fix5_pet');
    await page.locator('.akio').first().click();
    await page.getByRole('button', { name: 'この内容で予約する' }).click();
    await page.getByText('ご予約を受け付けました。').waitFor();
    assert.match(st.books[0].note, /【ペット】あり 2匹（猫・爬虫類・その他・うさぎ） 水槽・ケージ：あり（60×45cm以上）【要相談】/, st.books[0].note);
    await page.check('input[name=pet][value="なし"]').catch(() => {});
    await ctx.close();
    console.log('ok 5：ペットの種類（いくつでも）と水槽・ケージの大きさが備考に入る');
  }
  // 遅い：送信の返事が12秒かかる → その間は受付と出さず、返事が来たら受付番号
  {
    const { page, ctx, st } = await open(browser, { book: () => ({ delay: 12000, res: { ok: true, jobId: 'C999-R270104-0103', status: '仮押さえ' } }) });
    await fill(page);
    await page.locator('.akio').first().click();
    const t0 = Date.now();
    await page.getByRole('button', { name: 'この内容で予約する' }).click();
    await page.waitForTimeout(10000);
    assert.equal(await page.getByText('ご予約を受け付けました。').isVisible(), false, '10秒たっても返事が来るまで受付と出さない');
    assert.match(await page.locator('#fx17sending').innerText(), /送っています。そのままお待ちください（\d+秒）/);
    await page.getByText('ご予約を受け付けました。').waitFor({ timeout: 20000 });
    assert.match(await page.locator('#doneMsg').innerText(), /C999-R270104-0103/);
    assert.equal(st.books.length, 1, '送信は1回');
    await ctx.close();
    console.log('ok 遅い：返事に ' + Math.round((Date.now() - t0) / 1000) + ' 秒かかっても、来るまで受付と出さない・1回だけ送る');
  }
  // 途中で切れた：2回とも通信が切れる → 受付と出さず、選んだ日時と住所は消えない。もう一度押すと同じ送信番号（二重にならない）
  {
    const { page, ctx, st } = await open(browser, { book: (n) => n <= 2 ? 'network' : { ok: true, duplicate: true, jobId: 'C999-R270104-0104', status: '仮押さえ' } });
    await fill(page);
    await page.locator('.akio[data-d="2027-01-07"][data-k="2"]').click();
    await page.getByRole('button', { name: 'この内容で予約する' }).click();
    await page.locator('#formMsg').filter({ hasText: /仮押さえができませんでした/ }).waitFor({ timeout: 20000 });
    assert.equal(await page.getByText('ご予約を受け付けました。').isVisible(), false);
    assert.equal(await page.locator('.akio.on[data-d="2027-01-07"][data-k="2"]').count(), 1, '選んだ日時は残る');
    assert.equal(await page.inputValue('#f_address'), '神奈川県横浜市緑区長津田9-9-9', '住所は残る');
    await page.getByRole('button', { name: 'この内容で予約する' }).click();
    await page.getByText('ご予約を受け付けました。').waitFor({ timeout: 20000 });
    assert.equal(new Set(st.books.map(b => b.memoId)).size, 1, '送り直しは全部同じ送信番号（台帳は1行）');
    await ctx.close();
    console.log('ok 途中で切れた：受付と出さず、日時と住所が残る・押し直しても同じ送信番号');
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
