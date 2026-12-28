// 語言切換的自動測試：node tests/lang.test.mjs http://127.0.0.1:8787
// 請在 api2.test.mjs 之後、同一個資料庫上執行（需要已匯入的測試資料）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const BASE = process.argv[2] || 'http://127.0.0.1:8787';
const run = Date.now().toString(36).slice(-5);
let passed = 0;

function client() {
  let cookie = '';
  const c = async (path, { method = 'GET', body, lang } = {}) => {
    const h = {};
    if (cookie) h.cookie = cookie;
    if (lang) h['x-hc-lang'] = lang;
    if (body !== undefined) h['content-type'] = 'application/json';
    const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    let data = null;
    try { data = await res.json(); } catch { /* 空的 */ }
    return { status: res.status, data };
  };
  c.stream = async (body) => {
    const res = await fetch(BASE + '/api/ask/stream', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const events = [];
    for (const block of (await res.text()).split('\n\n')) {
      const ev = (block.match(/^event: (.*)$/m) || [])[1];
      const data = (block.match(/^data: (.*)$/m) || [])[1];
      if (ev) events.push({ event: ev, data: JSON.parse(data) });
    }
    return {
      events,
      done: (events.find((e) => e.event === 'done') || {}).data,
      streamed: events.filter((e) => e.event === 'delta').map((e) => e.data.text).join(''),
      status: events.filter((e) => e.event === 'status').map((e) => e.data.text),
    };
  };
  return c;
}

async function t(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.log('  ✗ ' + name); console.log(e); process.exitCode = 1; }
}

// 只在簡體出現、繁體不會用的字（用來確認繁體回答裡沒有簡體字）
const SIMPLIFIED_ONLY = /[块测试满约钟这个说书们]/;
const a = client(), b = client();

await t('準備帳號', async () => {
  assert.equal((await a('/api/register', { method: 'POST', body: { username: 'la' + run, password: 'secret123' } })).status, 200);
  assert.equal((await b('/api/register', { method: 'POST', body: { username: 'lb' + run, password: 'secret123' } })).status, 200);
});

console.log('AI 回答的語言');
await t('繁體：AI 寫了簡體字也會轉成繁體，串流中途也是', async () => {
  const r = await a.stream({ game: 'mc', question: '工作台怎麼做？', lang: 'zh-Hant' });
  assert.equal(r.done.summary, '測試回答：用 4 塊木板就能做。');
  assert.deepEqual(r.done.steps, ['把原木做成木板', '2×2 放滿木板']);
  assert.ok(!SIMPLIFIED_ONLY.test(JSON.stringify(r.done)), '完整結果裡沒有簡體字');
  assert.ok(!SIMPLIFIED_ONLY.test(r.streamed), '串流中的文字也沒有簡體字');
  assert.equal(r.status[0], '正在查 wiki 攻略…');
});
await t('簡體：回答、時間和狀態訊息都是簡體', async () => {
  const r = await a.stream({ game: 'mc', question: '工作台怎么做？', lang: 'zh-Hans' });
  assert.equal(r.done.found, true, '簡體問題也查得到（詞彙表先轉繁體）');
  assert.equal(r.done.summary, '测试回答：用 4 块木板就能做。');
  assert.deepEqual(r.done.steps, ['把原木做成木板', '2×2 放满木板']);
  assert.equal(r.done.time, '约 1 分钟');
  assert.equal(r.status[0], '正在查 wiki 攻略…');
});
await t('英文：AI 用英文回答，欄位照樣解析', async () => {
  const r = await a.stream({ game: 'mc', question: 'How do I make a crafting table?', lang: 'en' });
  assert.equal(r.done.found, true);
  assert.equal(r.done.summary, 'Test answer: use 4 planks.');
  assert.deepEqual(r.done.steps, ['Turn logs into planks', 'Fill the 2×2 grid with planks']);
  assert.equal(r.done.time, 'about 1 minute');
  assert.equal(r.done.version_note, '');
  assert.equal(r.status[0], 'Searching the wiki…');
});
await t('英文：截圖描述和無關問題的說明也是英文', async () => {
  const png = 'data:image/png;base64,' + readFileSync(new URL('./fixtures/tiny.png', import.meta.url)).toString('base64');
  const r = await a.stream({ game: 'mc', question: '', image: png, lang: 'en' });
  assert.equal(r.done.seen, 'a crafting table');
  const off = await a.stream({ game: 'mc', question: '今天天氣如何？', lang: 'en' });
  assert.equal(off.done.summary, "This doesn't seem to be about Minecraft. I can only answer game questions.");
});
await t('繁體：截圖描述的簡體字會轉成繁體', async () => {
  const png = 'data:image/png;base64,' + readFileSync(new URL('./fixtures/tiny.png', import.meta.url)).toString('base64');
  const r = await a.stream({ game: 'mc', question: '', image: png, lang: 'zh-Hant' });
  assert.equal(r.done.seen, '一個工作台');
});

console.log('其他訊息的語言');
await t('錯誤訊息依語言翻譯（含欄位名稱和數字）', async () => {
  const c = client();
  const en = await c('/api/register', { method: 'POST', body: { username: 'x', password: 'secret123' }, lang: 'en' });
  assert.equal(en.data.error, 'Nickname needs at least 2 characters.');
  const hans = await c('/api/register', { method: 'POST', body: { username: 'x', password: 'secret123' }, lang: 'zh-Hans' });
  assert.equal(hans.data.error, '昵称至少要 2 个字');
  const hant = await c('/api/register', { method: 'POST', body: { username: 'x', password: 'secret123' } });
  assert.equal(hant.data.error, '暱稱至少要 2 個字');
  assert.equal((await c('/api/nope', { lang: 'en' })).data.error, 'Not found');
});
await t('通關路線的階段依語言翻譯', async () => {
  const en = await a('/api/progress?game=mc', { lang: 'en' });
  assert.equal(en.data.stages[0].t, 'First day');
  assert.equal(en.data.stages[0].need[1], 'Crafting Table');
  const hans = await a('/api/progress?game=dst', { lang: 'zh-Hans' });
  assert.equal(hans.data.stages[2].need[1], '烹饪锅');
  for (const game of ['mc', 'dst']) {
    const d = (await a(`/api/progress?game=${game}`, { lang: 'en' })).data;
    assert.doesNotMatch(JSON.stringify(d.stages), /[\u4e00-\u9fff]/, '英文路線裡沒有中文');
    assert.ok(d.stages.every((s) => s.steps.length >= 5 && s.tips.length >= 2 && s.src.every((x) => /^https:/.test(x.url))));
  }
});
await t('通知依讀的人選的語言顯示', async () => {
  const p = await a('/api/posts', { method: 'POST', body: { game: 'mc', category: 'chat', title: '語言測試文章', body: '內容內容' } });
  assert.equal((await b(`/api/posts/${p.data.id}/replies`, { method: 'POST', body: { body: '回覆一下' } })).status, 200);
  const en = await a('/api/notifications', { lang: 'en' });
  assert.equal(en.data.items[0].text, `lb${run} replied to your post “語言測試文章”`);
  const hant = await a('/api/notifications');
  assert.equal(hant.data.items[0].text, `lb${run} 回覆了你的文章「語言測試文章」`);
  const hans = await a('/api/notifications', { lang: 'zh-Hans' });
  assert.equal(hans.data.items[0].text, `lb${run} 回复了你的文章「语言测试文章」`);
});

console.log(`\n通過 ${passed} 項${process.exitCode ? '，有失敗' : '，全部通過'}`);
