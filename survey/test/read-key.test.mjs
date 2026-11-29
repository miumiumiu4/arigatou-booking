// 集計の読み取り（doGet）の合言葉を、Google の部品を真似たもので確かめる。
//   node survey/test/read-key.test.mjs
// 本番の GAS・シートには触らない（ここで作る偽のシートだけを読む）。
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const code = readFileSync(new URL('../Code.gs', import.meta.url), 'utf8');
assert.doesNotMatch(code, /const READ_KEY\s*=/, '合言葉をコードに直接書かない');

function load(props) {
  const rows = [['受付日時', 'お名前', '満足度(1-5)'], ['2026-11-01 10:00', 'テスト', 5]];
  const sheet = { getDataRange: () => ({ getValues: () => rows }), getLastColumn: () => rows[0].length };
  const ctx = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null) }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
    Utilities: { formatDate: () => '' },
    JSON, Date, String, Number, Math, Array, Object,
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return key => JSON.parse(ctx.doGet({ parameter: key === undefined ? {} : { key } }).s);
}

// 1) READ_KEY が未設定なら、どの合言葉でも（仮の文字でも、空でも）読めない
{
  const get = load({});
  assert.equal(get('ここに合言葉を入れる').ok, false, '仮の文字では読めない');
  assert.equal(get('').ok, false, '空では読めない');
  assert.equal(get(undefined).ok, false, '合言葉なしでは読めない');
}
// 2) READ_KEY が空文字でも読めない
{
  const get = load({ READ_KEY: '' });
  assert.equal(get('').ok, false);
}
// 3) READ_KEY を設定したら、その合言葉だけで読める
{
  const get = load({ READ_KEY: 'test-only-key-123' });
  assert.equal(get('ここに合言葉を入れる').ok, false, '仮の文字では読めない');
  assert.equal(get('test-only-key-12').ok, false, '1文字違いは読めない');
  const ok = get('test-only-key-123');
  assert.equal(ok.ok, true);
  assert.equal(ok.rows.length, 1);
}
console.log('survey read-key: ok');
