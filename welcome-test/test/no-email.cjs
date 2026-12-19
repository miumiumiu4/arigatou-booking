// テスト版（welcome-test/）を、スマホの大きさで通しで確かめる。
// 本番の予約の受け口へは1回も送らないこと、計測は hp-chat-test で分かれることを確かめる。
//   NODE_PATH=$(npm root -g) node welcome-test/test/e2e.cjs [--shots DIR]
const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const url = pathToFileURL(path.join(__dirname, '../index.html')).href;
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config.json'), 'utf8'));
const shotsAt = process.argv.indexOf('--shots');
const shots = shotsAt > 0 ? process.argv[shotsAt + 1] : null;

// 12/15：試しページはメール欄が空でも送れる。完了画面に「確認メールを2通」の段を出さない
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  // 12/19：送り先（?aki=）が無いと送れないので、作りものの C999 の窓口につなぐ
  const C999 = 'https://script.google.com/macros/s/TESTC999xyz/exec';
  await page.route(/^https:\/\/script\.google\.com\//, r => {
    const cb = new URL(r.request().url()).searchParams.get('callback');
    if (cb) return r.fulfill({ status: 200, contentType: 'text/javascript', body: cb + '(' + JSON.stringify({ ok: true, areaLabel: '東京都千代田区', slots: [{ date: '2027-01-06', windowNo: 2, label: '②12:00〜14:00', status: '○' }] }) + ');' });
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"jobId":"C999-R270104-0008","status":"受付"}' });
  });
  await page.route(/zipcloud\.ibsnet\.co\.jp/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: new URL(r.request().url()).searchParams.get('callback') + '(' + JSON.stringify({ status: 200, results: [{ address1: '東京都', address2: '千代田区', address3: '千代田' }] }) + ');' }));
  await page.goto(url + '?src=klp&aki=' + encodeURIComponent(C999));
  await page.getByRole('button', { name: 'はい' }).click();
  await page.getByRole('button', { name: 'ご予約フォームへ進む' }).click();
  await page.waitForTimeout(900);
  assert.match(await page.locator('label[for=f_email]').innerText(), /任意/);
  assert.doesNotMatch(await page.locator('label[for=f_email]').innerText(), /必須/);
  await page.getByRole('button', { name: 'エアコン台数（壁掛け）を増やす' }).click();
  const d = new Date(Date.now() + 9 * 3600e3 + 5 * 864e5).toISOString().slice(0, 10);
  await page.fill('#f_name', 'テスト'); await page.fill('#f_kana', 'てすと'); await page.fill('#f_phone', '0000000000');
  await page.fill('#f_zip', '1000001'); await page.locator('.akitbl').waitFor();
  await page.fill('#f_address', '東京都千代田区千代田1-1');
  await page.getByRole('button', { name: /ほかの日を相談する/ }).click();
  await page.check('input[name=housing][value="戸建て"]');
  for (const n of ['date1', 'date2', 'date3']) await page.fill('#' + n, d);
  await page.check('input[name=pet][value="なし"]');
  await page.getByRole('button', { name: 'この内容で予約する' }).click();
  await page.getByText('ご予約を受け付けました。').waitFor();
  assert.equal(await page.locator('#doneMail').count(), 0, 'メールが空なら確認メールの段は出さない');
  // 入れた時は形を確かめる
  await page.goto(url + '?src=klp'); await page.getByRole('button', { name: 'はい' }).click();
  await page.getByRole('button', { name: 'ご予約フォームへ進む' }).click(); await page.waitForTimeout(600);
  await page.fill('#f_email', 'abc'); await page.locator('#f_email').blur();
  assert.match(await page.locator('#f_email + .fxerr').innerText(), /メールアドレスの形/);
  assert.deepEqual(errs, []);
  await browser.close();
  console.log('ok メール欄は空でも送れる・完了画面にメールの段なし・入れた時は形を確かめる');
})().catch(e => { console.error(e); process.exit(1); });
