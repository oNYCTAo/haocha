// 第三批功能的自動測試：論壇搜尋、發文附圖、分享回答、積分排行榜、剩餘次數
// node tests/features3.test.mjs http://127.0.0.1:8787（在 api2、lang 之後、同一個資料庫上執行）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const BASE = process.argv[2] || 'http://127.0.0.1:8787';
const run = Date.now().toString(36).slice(-5);
let passed = 0;

function client() {
  let cookie = '';
  const c = async (path, { method = 'GET', body } = {}) => {
    const h = {};
    if (cookie) h.cookie = cookie;
    if (body !== undefined) h['content-type'] = 'application/json';
    const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    const type = res.headers.get('content-type') || '';
    let data = null;
    if (type.includes('json')) data = await res.json();
    else data = new Uint8Array(await res.arrayBuffer());
    return { status: res.status, data, type };
  };
  c.stream = async (body) => {
    const res = await fetch(BASE + '/api/ask/stream', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const events = [];
    for (const block of (await res.text()).split('\n\n')) {
      const ev = (block.match(/^event: (.*)$/m) || [])[1];
      const data = (block.match(/^data: (.*)$/m) || [])[1];
      if (ev) events.push({ event: ev, data: JSON.parse(data) });
    }
    return { done: (events.find((e) => e.event === 'done') || {}).data };
  };
  return c;
}

async function t(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.log('  ✗ ' + name); console.log(e); process.exitCode = 1; }
}

const png = 'data:image/png;base64,' + readFileSync(new URL('./fixtures/tiny.png', import.meta.url)).toString('base64');
const a = client(), b = client(), guest = client();
let postId, imgId, answerId;

await t('準備帳號', async () => {
  assert.equal((await a('/api/register', { method: 'POST', body: { username: 'fa' + run, password: 'secret123' } })).status, 200);
  assert.equal((await b('/api/register', { method: 'POST', body: { username: 'fb' + run, password: 'secret123' } })).status, 200);
});

console.log('剩餘次數');
await t('一般會員看得到今天還能問幾題', async () => {
  const q = (await a('/api/me')).data.quota;
  assert.equal(q.limit, 10);
  assert.equal(q.left, 10);
  assert.equal((await guest('/api/me')).data.quota, null);
});

console.log('發文附圖');
await t('上傳圖片、發文附圖、圖片網址可以讀', async () => {
  const up = await a('/api/images', { method: 'POST', body: { image: png } });
  assert.equal(up.status, 200);
  imgId = up.data.id;
  const p = await a('/api/posts', { method: 'POST', body: { game: 'mc', category: 'guide', title: `紅石${run}開關教學`, body: '用拉桿接紅石粉，100% 會亮', image_id: imgId } });
  assert.equal(p.status, 200);
  postId = p.data.id;
  const got = await guest(`/api/posts/${postId}`);
  assert.equal(got.data.post.image_id, imgId);
  const img = await guest(`/api/images/${imgId}`);
  assert.equal(img.status, 200);
  assert.equal(img.type, 'image/png');
  assert.deepEqual([...img.data.slice(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
});
await t('不能附別人上傳的圖，也不能上傳不是圖片的東西', async () => {
  const r = await b('/api/posts', { method: 'POST', body: { game: 'mc', category: 'chat', title: '偷用圖片', body: '內容內容', image_id: imgId } });
  assert.equal(r.status, 400);
  assert.equal((await b('/api/images', { method: 'POST', body: { image: 'data:text/html;base64,PHNjcmlwdD4=' } })).status, 400);
  assert.equal((await guest('/api/images', { method: 'POST', body: { image: png } })).status, 401);
});
await t('回覆也可以附圖', async () => {
  const up = await b('/api/images', { method: 'POST', body: { image: png } });
  assert.equal((await b(`/api/posts/${postId}/replies`, { method: 'POST', body: { body: '附上我的截圖', image_id: up.data.id } })).status, 200);
  const got = await guest(`/api/posts/${postId}`);
  assert.equal(got.data.replies.at(-1).image_id, up.data.id);
});

console.log('論壇搜尋');
await t('用關鍵字找到標題或內容符合的文章', async () => {
  const byTitle = await guest(`/api/posts?game=mc&q=${encodeURIComponent('紅石' + run)}`);
  assert.deepEqual(byTitle.data.items.map((p) => p.id), [postId]);
  const byBody = await guest(`/api/posts?game=mc&q=${encodeURIComponent('拉桿 ' + run)}`);
  assert.deepEqual(byBody.data.items.map((p) => p.id), [postId], '多個詞要全部符合');
  const none = await guest(`/api/posts?game=mc&q=${encodeURIComponent('不存在的字' + run)}`);
  assert.equal(none.data.items.length, 0);
});
await t('搜尋 % 和 _ 不會變成萬用字元', async () => {
  const pct = await guest(`/api/posts?game=mc&q=${encodeURIComponent('100%')}`);
  assert.ok(pct.data.items.some((p) => p.id === postId), '真的有 100% 的文章找得到');
  const wild = await guest(`/api/posts?game=mc&q=${encodeURIComponent('%' + run + '_')}`);
  assert.equal(wild.data.items.length, 0);
});

console.log('分享回答');
await t('回答有編號；分享前別人看不到，分享後不用登入也看得到', async () => {
  const r = await a.stream({ game: 'dst', question: '烹飪鍋要怎麼蓋' + run });
  assert.equal(r.done.found, true);
  answerId = r.done.answer_id;
  assert.ok(answerId > 0);
  assert.equal((await guest(`/api/answers/${answerId}`)).status, 404);
  assert.equal((await guest(`/api/answers/${answerId}/share`, { method: 'POST', body: {} })).status, 401);
  assert.equal((await a(`/api/answers/${answerId}/share`, { method: 'POST', body: {} })).status, 200);
  const s = await guest(`/api/answers/${answerId}`);
  assert.equal(s.status, 200);
  assert.equal(s.data.question, '烹飪鍋要怎麼蓋' + run);
  assert.equal(s.data.game, 'dst');
  assert.equal(s.data.answer.summary, '測試回答：用 4 塊木板就能做。');
  assert.equal(s.data.answer.meta, undefined, '不會帶出內部資訊');
});

console.log('積分、等級、排行榜');
await t('發文、回覆、按讚、最佳解答都會加分，排行榜和等級正確', async () => {
  const before = (await b('/api/leaderboard')).data.mine.points;
  // b 回覆 a 的文章（+1），a 選它當最佳解答（+10），a 幫 b 的文章按讚（+1）
  await b(`/api/posts/${postId}/replies`, { method: 'POST', body: { body: '這是最佳解答' } });
  const reply = (await guest(`/api/posts/${postId}`)).data.replies.at(-1);
  assert.equal((await a(`/api/posts/${postId}/best`, { method: 'POST', body: { reply_id: reply.id } })).status, 200);
  const bp = await b('/api/posts', { method: 'POST', body: { game: 'mc', category: 'chat', title: '我的心得文章', body: '內容內容' } }); // +2
  assert.equal((await a(`/api/posts/${bp.data.id}/like`, { method: 'POST', body: {} })).status, 200);
  const lb = (await b('/api/leaderboard')).data;
  assert.equal(lb.mine.points, before + 1 + 10 + 2 + 1);
  assert.equal(lb.mine.level, 2, '14 分以上是 Lv2');
  assert.equal(lb.mine.next, 30);
  assert.ok(lb.week.some((x) => x.username === 'fb' + run && x.me));
  assert.ok(lb.all.length <= 10);
  const post = (await guest(`/api/posts/${postId}`)).data;
  assert.equal(post.replies.at(-1).level, 2, '回覆旁邊顯示等級');
  assert.ok((await guest('/api/posts?game=mc')).data.items.every((p) => p.level >= 1));
  assert.equal((await guest('/api/leaderboard')).data.mine, null);
});

console.log(`\n通過 ${passed} 項${process.exitCode ? '，有失敗' : '，全部通過'}`);
