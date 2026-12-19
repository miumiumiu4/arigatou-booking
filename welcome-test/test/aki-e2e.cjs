// テスト版（welcome-test/）の「空きの○×」（予約デスクと連動）を、スマホの大きさで通しで確かめる。
//   NODE_PATH=$(npm root -g) node welcome-test/test/aki-e2e.cjs [--shots DIR]
// 郵便番号の検索（zipcloud）は作りものの答えに差し替える。本番の予約の受け口へは1回も送らない。
const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const url = pathToFileURL(path.join(__dirname, '../index.html')).href;
const shotsAt = process.argv.indexOf('--shots');
const shots = shotsAt > 0 ? process.argv[shotsAt + 1] : null;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: shots ? 2 : 1 });
  const page = await ctx.newPage();
  const prod = [], errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route(/script\.google\.com/, r => {
    if (r.request().url().includes('AKfycbwzgjuZ_')) { prod.push(r.request().url()); return r.abort(); }
    return r.fulfill({ status: 200, body: '{}' });
  });
  await page.route(/zipcloud\.ibsnet\.co\.jp/, r => {
    const cb = new URL(r.request().url()).searchParams.get('callback');
    const z = new URL(r.request().url()).searchParams.get('zipcode');
    return r.fulfill({ status: 200, contentType: 'text/javascript', body: cb + '(' + JSON.stringify({ status: 200, results: [z === '2200004' ? { address1: '神奈川県', address2: '横浜市西区', address3: '北幸' } : { address1: '神奈川県', address2: '横浜市緑区', address3: '長津田' }] }) + ');' });
  });
  const snap = async (n, full) => { if (shots) await page.screenshot({ path: path.join(shots, n + '.png'), fullPage: !!full }); };

  await page.goto(url);
  await page.getByRole('button', { name: 'はい' }).click();
  await page.getByRole('button', { name: 'ご予約フォームへ進む' }).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'エアコン台数（壁掛け）を増やす' }).click();
  await page.fill('#f_name', 'テスト'); await page.fill('#f_kana', 'てすと');
  await page.fill('#f_phone', '0000000000'); await page.fill('#f_email', 'test@example.com');
  await page.selectOption('#f_area', '神奈川');
  // 郵便番号を入れる前：案内だけ・希望日の欄は出ている
  assert.match(await page.locator('#akiBox').innerText(), /郵便番号を入れると空きが出ます/);
  assert.equal(await page.locator('#date1').isVisible(), false, '版17：郵便番号の前に年/月/日の欄を出さない');
  // 差しかえ（12/5）：220-0004（ハイフンあり）で 神奈川・横浜市西区北幸 が入り、住所の欄にカーソル。自動入力で北海道が入っても郵便番号の住所に直る
  await page.fill('#f_zip', '220-0004');
  await page.waitForFunction(() => document.getElementById('f_address').value === '神奈川県横浜市西区北幸');
  assert.equal(await page.inputValue('#f_area'), '神奈川');
  assert.match(await page.locator('#zipNote').innerText(), /番地・建物名・部屋番号だけ入れてください/);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'f_address', '住所の欄にカーソルを置く');
  await page.evaluate(() => { const a = document.getElementById('f_address'); a.value = '北海道札幌市中央区北1条西2丁目'; a.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await page.inputValue('#f_address'), '神奈川県横浜市西区北幸', '自動入力の北海道の住所を、郵便番号の住所に直す');
  await page.selectOption('#f_area', '東京'); assert.equal(await page.inputValue('#f_area'), '神奈川', '都道府県も郵便番号に合わせて戻す');
  await page.locator('#f_address').pressSequentially('1-2-3'); assert.equal(await page.inputValue('#f_address'), '神奈川県横浜市西区北幸1-2-3', '続きの番地は手で打てる');
  // 手で市区町村を消して打ち直した時（合わない）は、送れない
  await page.evaluate(() => { const a = document.getElementById('f_address'); a.value = '千葉県千葉市1-1'; a.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' })); });
  await page.locator('#f_address').blur(); await page.waitForTimeout(200);
  await page.check('input[name=housing][value="戸建て"]'); await page.check('input[name=pet][value="なし"]');
  await page.locator('.akitbl').waitFor(); await page.locator('.akio').first().click();
  await page.getByRole('button', { name: 'この内容で予約する' }).click();
  assert.match(await page.locator('#formPanel').innerText(), /郵便番号とご住所が合っていません/);
  assert.equal(await page.getByText('ご予約を受け付けました。').isVisible(), false, '合わない時は送れない');
  await page.locator('.akio.on').first().click();
  await page.fill('#f_zip', '2260027');
  await page.waitForFunction(() => document.getElementById('f_address').value === '神奈川県横浜市緑区長津田');
  await page.locator('.akitbl').waitFor();
  await page.waitForFunction(() => /神奈川県横浜市緑区 の空き/.test(document.getElementById('akiBox').innerText));
  assert.match(await page.locator('#akiBox').innerText(), /神奈川県横浜市緑区 の空き/);
  assert.equal(await page.locator('#date1').isVisible(), false, '表を使う時は希望日の欄を隠す');
  // 版17：郵便番号から住所・台数から目安時間・表の見出しは「到着」と「終了目安」
  assert.equal(await page.inputValue('#f_area'), '神奈川'); assert.equal(await page.inputValue('#f_address'), '神奈川県横浜市緑区長津田');
  assert.equal(await page.locator('#workSpan').innerText(), '2時間〜3時間', '壁掛け2台');
  const head2 = await page.locator('.akitbl thead').innerText();
  assert.match(head2, /到着 8〜9時/); assert.match(head2, /終了目安\s*10時〜12時ごろ/); assert.doesNotMatch(await page.locator('#akiBox').innerText(), /作業の時間ではありません/);
  await page.getByRole('button', { name: 'エアコン台数（壁掛け）を減らす' }).click();
  await page.waitForFunction(() => /終了目安\s*9時〜10時半ごろ/.test(document.querySelector('.akitbl thead').innerText));
  assert.equal(await page.locator('#workSpan').innerText(), '1時間〜1時間30分', '壁掛け1台');
  assert.match(await page.locator('.akitbl thead').innerText(), /終了目安\s*13時〜15時半ごろ[\s\S]*終了目安\s*16時〜19時半ごろ/, '1台にすると表の終了目安が全部変わる');
  await page.getByRole('button', { name: 'エアコン台数（壁掛け）を増やす' }).click();
  await page.waitForFunction(() => /終了目安\s*10時〜12時ごろ/.test(document.querySelector('.akitbl thead').innerText));
  // 室外機が入るオプション（3点セット）は1台20〜30分を足す
  await page.getByRole('button', { name: '3点セットを増やす' }).click();
  await page.waitForFunction(() => document.getElementById('workSpan').innerText === '2時間20分〜3時間30分');
  await page.getByRole('button', { name: '3点セットを減らす' }).click();
  await page.waitForFunction(() => document.getElementById('workSpan').innerText === '2時間〜3時間');
  await page.locator('#akiBox').scrollIntoViewIfNeeded();
  await snap('aki1_table');
  // ○を選ばずに送ると止まる
  await page.fill('#f_address', '神奈川県横浜市緑区長津田1-1'); await page.check('input[name=housing][value="戸建て"]'); await page.check('input[name=pet][value="なし"]');
  await page.getByRole('button', { name: 'この内容で予約する' }).click();
  assert.match(await page.locator('#formMsg').innerText(), /○ を1つ以上選んで/);
  // ○を押す
  const first = page.locator('.akio').first();
  const d = await first.getAttribute('data-d'), k = await first.getAttribute('data-k');
  await first.click();
  assert.match(await page.locator('.akipicked').innerText(), /第1希望/);
  {
    // 選んだ枠と台数で、終わる時間・駐車場の時間が同じ数字で出る
    const lab = await page.locator('.akipicked').innerText();
    const w = lab.match(/(\d+):(\d+)〜(\d+):(\d+)/), endMin = (+w[3]) * 60 + (+w[4]) + 180, s = (+w[1]) + '時';
    const endTxt = Math.floor(endMin / 60) + '時' + (endMin % 60 === 30 ? '半' : '') + 'ごろ';
    assert.ok((await page.locator('#faqSpan').innerText()) === '2時間〜3時間');
    assert.ok((await page.locator('#faqEnd').innerText()).endsWith('〜' + endTxt), await page.locator('#faqEnd').innerText());
    assert.equal(await page.locator('#faqPark').innerText(), s + ' から ' + endTxt.replace('ごろ', ' ごろまで'));
  }
  // 第2・第3希望も押せる（押した順）。4つ目は増えない。もう一度押すと外れる
  const rest = page.locator('.akio:not(.on)');
  const d2 = await rest.nth(0).getAttribute('data-d'), k2 = await rest.nth(0).getAttribute('data-k');
  await rest.nth(0).click();
  const d3 = await page.locator('.akio:not(.on)').nth(0).getAttribute('data-d');
  await page.locator('.akio:not(.on)').nth(0).click();
  assert.equal(await page.locator('.akio.on').count(), 3);
  await page.locator('.akio:not(.on)').nth(0).click();
  assert.equal(await page.locator('.akio.on').count(), 3, '4つ目は選べない');
  assert.match(await page.locator('.akipicked').innerText(), /第3希望/);
  await page.locator('.akio.on').nth(2).click();
  assert.equal(await page.locator('.akio.on').count(), 2, 'もう一度押すと外れる');
  await page.locator('.akio:not(.on)').nth(0).click();
  await page.locator('#akiBox').scrollIntoViewIfNeeded();
  await snap('aki2_picked');
  await page.getByRole('button', { name: 'この内容で予約する' }).click();
  // 12/19 指示箱11番の7・8：送り先（?aki=）が無い時は、見本の受付番号を出さずに止める（送る中身は作るので、下で確かめる）
  await page.locator('#formMsg').filter({ hasText: /受け口につながっていません。送っていないので、まだ受付にはなっていません/ }).waitFor();
  assert.equal(await page.getByText('ご予約を受け付けました。').isVisible(), false, '送り先が無い時は「受け付けました」を出さない');
  assert.equal(await page.locator('#fx19nodest').isVisible(), true, '上に赤い帯で知らせる');
  const sent = await page.evaluate(() => window.__lastTestBooking);
  assert.ok(sent.date1.startsWith(d + ' '), sent.date1);
  assert.ok(sent.date2.startsWith(d2 + ' ') && sent.date3 !== '', sent.date2 + ' / ' + sent.date3);
  assert.match(sent.note, new RegExp('【空きから選択】' + d + ' [①②③]\\S+ 神奈川県横浜市緑区 AK-[A-Z0-9]{8}'));
  assert.match(sent.note, /【希望日】第1 /);

  // 「ほかの日を相談する」で今までの希望日欄に戻る
  await page.goto(url);
  await page.getByRole('button', { name: 'はい' }).click();
  await page.getByRole('button', { name: 'ご予約フォームへ進む' }).click();
  await page.waitForTimeout(600);
  await page.fill('#f_zip', '2260027');
  await page.locator('.akitbl').waitFor();
  await page.getByRole('button', { name: /ほかの日を相談する/ }).click();
  assert.equal(await page.locator('#date1').isVisible(), true);
  assert.equal(await page.locator('#date3').isVisible(), true);
  await page.locator('#akiBox').scrollIntoViewIfNeeded();
  await snap('aki4_manual');

  // 天カセを足すと ○× を出さず希望日欄（11/24 会議：何枠かの決定まで）
  await page.getByRole('button', { name: /ほかの日を相談する/ }).count();
  await page.getByRole('button', { name: '○×の表にもどる' }).click();
  await page.locator('.akitbl').waitFor();
  await page.getByRole('button', { name: '天井埋め込み（天カセ・業務用）を増やす' }).click();
  await page.waitForFunction(() => !document.querySelector('.akitbl') && /天カセ/.test(document.getElementById('akiBox').innerText));
  assert.equal(await page.locator('#date1').isVisible(), false, '版17：表が出ない時も年/月/日の欄は出さない');
  assert.equal(await page.getByRole('button', { name: /ほかの日を相談する/ }).isVisible(), true, '「ほかの日を相談する」へ案内する');
  await snap('aki5_tenkase');
  // 天カセを戻し、壁掛けを3台にすると「2枠ぶん」で聞き直す
  await page.getByRole('button', { name: '天井埋め込み（天カセ・業務用）を減らす' }).click();
  await page.locator('.akitbl').waitFor();
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'エアコン台数（壁掛け）を増やす' }).click();
  await page.waitForFunction(() => /2枠ぶん/.test(document.getElementById('akiBox').innerText));
  // ?aki=<C999 のウェブアプリ> で開くと、作りものではなくその窓口に聞き、○を押すと席取りメモを送る（窓口は作りものの答え）
  const c999 = 'https://script.google.com/macros/s/TESTC999xyz/exec', asked = [], holds = [];
  await page.unroute(/script\.google\.com/);
  await page.route(/^https:\/\/script\.google\.com\//, async r => {
    const u = r.request().url();
    if (u.includes('AKfycbwzgjuZ_')) { prod.push(u); return r.abort(); }
    if (r.request().method() === 'POST') { let b = {}; try { b = JSON.parse(r.request().postData()); } catch (e) {} if (b.kind !== 'aki.book') return r.fulfill({ status: 200, body: '{}' }); holds.push(b); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"jobId":"C999-R270104-0001","status":"仮押さえ"}' }); }
    const q = new URL(u).searchParams; asked.push(Object.fromEntries(q));
    if (!q.get('callback')) return r.fulfill({ status: 200, body: '{}' });
    const out = { ok: true, areaLabel: '神奈川県横浜市緑区', slots: [{ date: '2027-01-06', windowNo: 1, label: '①8:00〜9:00', status: '×' }, { date: '2027-01-06', windowNo: 2, label: '②12:00〜14:00', status: '○' }, { date: '2027-01-06', windowNo: 3, label: '③15:00〜18:00', status: '×' }], note: 'C999 の答え' };
    return r.fulfill({ status: 200, contentType: 'text/javascript', body: q.get('callback') + '(' + JSON.stringify(out) + ');' });
  });
  await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} });
  await page.goto(url + '?aki=' + encodeURIComponent(c999));
  await page.waitForTimeout(300);
  assert.ok(!/aki=/.test(page.url()), '開いたらアドレスから aki= を外す: ' + page.url());
  await page.reload();
  await page.waitForTimeout(300);
  assert.ok(await page.locator('.testband small').innerText().then(t => /C999/.test(t)), '読み込み直しても同じデスク（C999）につながる');
  await page.getByRole('button', { name: 'はい' }).click();
  await page.getByRole('button', { name: 'ご予約フォームへ進む' }).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'エアコン台数（壁掛け）を増やす' }).click();
  await page.fill('#f_name', 'テスト'); await page.fill('#f_kana', 'てすと');
  await page.fill('#f_phone', '0000000000'); await page.fill('#f_email', 'test@example.com');
  await page.selectOption('#f_area', '神奈川');
  await page.fill('#f_zip', '2260027');
  await page.locator('.akitbl').waitFor();
  assert.doesNotMatch(await page.locator('#akiBox').innerText(), /作りもの/);
  const av = asked.find(a => a.action === 'availability');
  assert.ok(av && av.zip === '2260027' && av.units === '2', JSON.stringify(asked));
  assert.deepEqual(Object.keys(av).filter(k => /name|phone|mail|address/.test(k)), [], '窓口へ名前・電話・メール・住所を送らない');
  assert.equal(await page.locator('.akio').count(), 1);
  await page.locator('.akio').first().click();
  await page.fill('#f_address', '神奈川県横浜市緑区長津田1-1'); await page.check('input[name=housing][value="戸建て"]'); await page.check('input[name=pet][value="なし"]');
  await page.getByRole('button', { name: 'この内容で予約する' }).click();
  await page.getByText('ご予約を受け付けました。').waitFor();
  assert.equal(holds.length, 1, '送信は1回だけ（aki.book）');
  {
    // 版17の3：「受け付けました」「受付番号」「スクショのお願い」「メール2通」が、スクロールなしで1画面に収まる
    await page.waitForTimeout(300);
    const vh = page.viewportSize().height, top = (await page.locator('#doneTitle').boundingBox()).y, mb = await page.locator('#doneMail').boundingBox();
    const hb = await page.locator('header').boundingBox();
    assert.ok(top >= hb.y + hb.height - 1, '「受け付けました」が上の帯に隠れない: ' + top);
    assert.ok(mb.y + mb.height <= vh, `メール2通の箱の下 ${mb.y + mb.height} が画面の高さ ${vh} に収まる`);
    assert.match(await page.locator('#doneShot').innerText(), /スクリーンショットで保存/);
    assert.match(await page.locator('#doneMail').innerText(), /確認メールを2通お送りします[\s\S]*①[\s\S]*②/);
    // 版17の10：「よくあるご質問を見る」を押すと、フォームと同じ数字の答えが開く
    await snap('aki3_top');
    assert.equal(await page.locator('#doneFaq').isVisible(), false);
    await page.locator('#doneFaqBtn').click();
    assert.match(await page.locator('#doneFaq').innerText(), /[\s\S]*駐車場は何時から何時まで/);
  }
  await snap('aki3_done');
  assert.match(await page.locator('#doneMsg').innerText(), /C999-R270104-0001/, '完了画面には C999-R の番号');
  // 版17の10：C999 につないだ完了画面にも、案内係（4人）と「質問してみる」「よくあるご質問を見る」。リンクの受付番号は C999-R…
  assert.equal(await page.locator('#doneFaqBtn').isVisible(), true);
  assert.equal(await page.locator('.faqcta button').isVisible(), true, '「質問してみる（案内係を選ぶ）」');
  assert.match(await page.locator('.revisit a').getAttribute('href'), /faq=C999-R270104-0001$/, 'あとから開くリンクは C999 の受付番号');
  assert.doesNotMatch(await page.locator('#doneMsg').innerText(), /T\d{4}-TEST/);
  await page.locator('#thanksPanel').waitFor();
  await page.waitForFunction(() => ['ブルやん', 'ブルこ', 'ブルさま', 'ブルース'].every(n => document.getElementById('thanksPanel').innerText.indexOf(n) >= 0), null, { timeout: 15000 });
  const b0 = holds[0];
  assert.equal(b0.kind, 'aki.book');
  assert.ok(b0.name === 'テスト' && b0.phone === '0000000000' && b0.email === 'test@example.com' && b0.address === '神奈川県横浜市緑区長津田1-1' && b0.zip === '2260027', '予約の中身を一緒に送る: ' + JSON.stringify(b0));
  assert.ok(b0.date === '2027-01-06' && b0.slotNo === 2 && /^AK-[A-Z0-9]{8}$/.test(b0.memoId) && b0.units === 2 && b0.amount > 0, '選んだ○・送信番号・台数・金額');
  assert.match(b0.note, /【ふりがな】てすと/);
  assert.ok(await page.locator('.testband small').innerText().then(t => /C999/.test(t)), '帯の文が「C999 に仮押さえが入る」になる');
  // 本番の受け口の番号は ?aki= に入れても使わない
  await page.goto(url + '?aki=' + encodeURIComponent('https://script.google.com/macros/s/AKfycbwzgjuZ_abc/exec'));
  await page.getByRole('button', { name: 'はい' }).click();
  await page.getByRole('button', { name: 'ご予約フォームへ進む' }).click();
  await page.waitForTimeout(600);
  await page.fill('#f_zip', '2260027');
  await page.locator('.akitbl').waitFor();
  assert.match(await page.locator('#akiBox').innerText(), /作りもの/, '本番の番号なら作りものの空きのまま');
  assert.equal(prod.length, 0, '本番の予約の受け口へは送らない');
  assert.deepEqual(errs, []);
  await browser.close();
  console.log('ok 空きの○×：作りもの（表・選ぶ・送る中身・ほかの日を相談する）と ?aki= の窓口（C999 の形）');
})().catch(e => { console.error(e); process.exit(1); });
