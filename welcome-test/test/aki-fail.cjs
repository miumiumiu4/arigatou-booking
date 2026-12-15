// 11/29 テストのあと（12/3 から送信は aki.book の1回）：送信が失敗した時に、完了画面へ進まず案内が出るかを確かめる。
//   NODE_PATH=$(npm root -g) node welcome-test/test/aki-fail.cjs
// 場面：通信の失敗／混み合い（busy）／受付番号（C999-R…）が返らない（C999-K の古い形も完了にしない）／上限（daily_max）。どれも自動で1回だけ送り直し、
//   それでもだめなら「申し訳ございません。ただいま仮押さえができませんでした…」を出して送信ボタンを戻す。
//   1回目が busy・2回目で番号が返る時は、そのまま完了画面（番号は C999-R…）。本物の窓口へは1回も送らない。
const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const url = pathToFileURL(path.join(__dirname, '../index.html')).href;
const C999 = 'https://script.google.com/macros/s/TESTC999xyz/exec';
const FAIL = /申し訳ございません。ただいま仮押さえができませんでした。1分ほどおいて、もう一度お試しいただけますでしょうか/;
const AVAIL = { ok: true, areaLabel: '神奈川県横浜市緑区', slots: [{ date: '2027-01-06', windowNo: 2, label: '②12:00〜14:00', status: '○' }], note: 'C999 の答え' };

async function scene(browser, name, answers, opt = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [], holds = [], prod = []; let gets = 0;
  page.on('pageerror', e => errs.push(e.message));
  await page.route(/zipcloud\.ibsnet\.co\.jp/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: new URL(r.request().url()).searchParams.get('callback') + '({"status":200,"results":[]});' }));
  await page.route(/^https:\/\/script\.google\.com\//, async r => {
    const u = r.request().url();
    if (u.includes('AKfycbwzgjuZ_')) { prod.push(u); return r.abort(); }
    if (r.request().method() === 'POST') {
      let b = {}; try { b = JSON.parse(r.request().postData()); } catch (e) {}
      if (b.kind !== 'aki.book') return r.fulfill({ status: 200, body: '{}' });
      holds.push({ at: Date.now(), memoId: b.memoId });
      const a = answers[Math.min(holds.length, answers.length) - 1];
      if (a === 'network') return r.abort();
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(a) });
    }
    const q = new URL(u).searchParams;
    if (q.get('action') === 'availability') gets++;
    if (!q.get('callback')) return r.fulfill({ status: 200, body: '{}' });
    return r.fulfill({ status: 200, contentType: 'text/javascript', body: q.get('callback') + '(' + JSON.stringify(AVAIL) + ');' });
  });
  await page.goto(url + '?aki=' + encodeURIComponent(C999));
  await page.getByRole('button', { name: 'はい' }).click();
  await page.getByRole('button', { name: 'ご予約フォームへ進む' }).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'エアコン台数（壁掛け）を増やす' }).click();
  await page.fill('#f_name', 'テスト'); await page.fill('#f_kana', 'てすと');
  await page.fill('#f_phone', '0000000000'); await page.fill('#f_email', 'test@example.com');
  if (!opt.skipArea) await page.selectOption('#f_area', '神奈川');
  await page.fill('#f_zip', '2260027');
  await page.locator('.akitbl').waitFor();
  await page.locator('.akio').first().click();
  await page.fill('#f_address', 'テスト'); await page.check('input[name=housing][value="戸建て"]'); await page.check('input[name=pet][value="なし"]');
  const btn = page.getByRole('button', { name: 'この内容で予約する' });
  await btn.click();
  return { page, ctx, holds, errs, prod, btn, gets: () => gets };
}

async function expectFail(browser, name, answers) {
  const s = await scene(browser, name, answers);
  await s.page.locator('#formMsg').filter({ hasText: FAIL }).waitFor({ timeout: 15000 });
  assert.equal(s.holds.length, 2, name + '：自動の送り直しは1回だけ（合わせて2回）');
  const gap = s.holds[1].at - s.holds[0].at;
  assert.ok(gap >= 1800 && gap <= 5800, name + '：送り直しまでの間 ' + gap + 'ms');
  assert.equal(s.holds[0].memoId, s.holds[1].memoId, name + '：送り直しは同じ memoId');
  assert.equal(await s.page.getByText('ご予約を受け付けました。').isVisible(), false, name + '：完了画面に進まない');
  assert.equal(await s.page.locator('#doneMsg').innerText().catch(() => ''), '', name + '：受付番号を出さない');
  assert.doesNotMatch(await s.page.locator('#formMsg').innerText(), /☎/, name + '：案内だけを出す');
  assert.equal(await s.btn.isEnabled(), true, name + '：送信ボタンを押せる状態に戻す');
  assert.deepEqual(s.errs, []); assert.equal(s.prod.length, 0);
  await s.ctx.close();
  console.log('ok ' + name + '：完了画面に進まず案内が出る（送り直し ' + gap + 'ms 後に1回）');
}

(async () => {
  const browser = await chromium.launch();
  await expectFail(browser, '通信の失敗', ['network', 'network']);
  await expectFail(browser, '混み合い（busy）', [{ ok: false, error: 'busy', message: '混み合っています' }, { ok: false, error: 'busy', message: '混み合っています' }]);
  await expectFail(browser, '受付番号なし', [{ ok: true }, { ok: true, jobId: 'C999-K-0001' }]);
  // 1回目が busy、2回目で番号が返れば、そのまま完了画面
  const s = await scene(browser, 'busy のあと成功', [{ ok: false, error: 'busy' }, { ok: true, jobId: 'C999-R270104-0042' }]);
  await s.page.getByText('ご予約を受け付けました。').waitFor({ timeout: 15000 });
  assert.match(await s.page.locator('#doneMsg').innerText(), /C999-R270104-0042/);
  assert.equal(s.holds.length, 2);
  assert.deepEqual(s.errs, []); assert.equal(s.prod.length, 0);
  await s.ctx.close();
  console.log('ok busy のあと送り直しで番号が返れば完了画面（C999-R270104-0042）');
  // 送れたら：表をデスクに聞き直す（前の表を使い回さない）
  assert.ok(s.gets() >= 2, '送れたあと、表をデスクに聞き直す（availability ' + s.gets() + ' 回）');
  // 11/30：入力の確かめの案内は、その欄を直したら消える
  {
    const m = await scene(browser, '案内', [{ ok: true, jobId: 'C999-R270104-0043' }], { skipArea: true });
    await m.page.locator('#formMsg').filter({ hasText: '都道府県を選んでください。' }).waitFor();
    await m.page.selectOption('#f_area', '神奈川');
    await m.page.waitForFunction(() => document.getElementById('formMsg').hidden);
    assert.equal(m.holds.length, 0, '案内が出た時は送っていない');
    await m.ctx.close();
    console.log('ok 都道府県を選び直すと「都道府県を選んでください。」が消える');
  }
  // 上限（daily_max）は送り直さずに案内（2回目を待たない）
  const d = await scene(browser, '上限', [{ ok: false, error: 'daily_max', message: '本日の受付数がいっぱいになりました' }]);
  await d.page.locator('#formMsg').filter({ hasText: FAIL }).waitFor({ timeout: 15000 });
  assert.equal(d.holds.length, 1, '上限は送り直さない');
  assert.equal(await d.page.getByText('ご予約を受け付けました。').isVisible(), false);
  await d.ctx.close();
  console.log('ok 上限（daily_max）は完了画面に進まず案内が出る');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
