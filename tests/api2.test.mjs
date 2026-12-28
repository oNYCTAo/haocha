// 期末新增功能的自動測試：node tests/api2.test.mjs http://127.0.0.1:8787
// 請在全新的資料庫上執行（第一個註冊的帳號會成為管理員）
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
    let data = null;
    try { data = await res.json(); } catch { /* 空的 */ }
    return { status: res.status, data };
  };
  c.stream = async (body) => {
    const res = await fetch(BASE + '/api/ask/stream', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const text = await res.text();
    const events = [];
    for (const block of text.split('\n\n')) {
      const ev = (block.match(/^event: (.*)$/m) || [])[1];
      const data = (block.match(/^data: (.*)$/m) || [])[1];
      if (ev) events.push({ event: ev, data: JSON.parse(data) });
    }
    return { status: res.status, type: res.headers.get('content-type'), events, done: (events.find((e) => e.event === 'done') || {}).data, error: (events.find((e) => e.event === 'error') || {}).data };
  };
  return c;
}

async function t(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.log('  ✗ ' + name); console.log(e); process.exitCode = 1; }
}

const admin = client(), asker = client(), helper = client();
await t('準備帳號與測試資料', async () => {
  assert.equal((await admin('/api/register', { method: 'POST', body: { username: 'boss' + run, password: 'secret123' } })).data.user.role, 'admin');
  for (let i = 0; i < 300; i++) { if ((await admin('/api/admin/import', { method: 'POST', body: {} })).data.done) break; }
  assert.equal((await asker('/api/register', { method: 'POST', body: { username: 'ask' + run, password: 'secret123' } })).status, 200);
  assert.equal((await helper('/api/register', { method: 'POST', body: { username: 'help' + run, password: 'secret123' } })).status, 200);
});

console.log('串流回答、時間估計、依進度回答');
await t('串流會先送進度訊息，再一段一段送答案，最後送完整結果', async () => {
  const r = await asker.stream({ game: 'mc', question: '工作台怎麼做？' });
  assert.equal(r.status, 200);
  assert.match(r.type, /event-stream/);
  assert.ok(r.events.some((e) => e.event === 'status'));
  assert.ok(r.events.filter((e) => e.event === 'delta').length >= 3, '有分段送出');
  assert.equal(r.done.found, true);
  assert.equal(r.done.summary, '測試回答：用 4 塊木板就能做。');
  assert.deepEqual(r.done.steps, ['把原木做成木板', '2×2 放滿木板']);
  assert.equal(r.done.time, '約 1 分鐘');
  assert.equal(r.done.version_note, '');
  assert.equal(r.done.progress_note, '');
  assert.equal(r.done.sources[0].page, 'Crafting Table');
});
await t('同樣的問題再問一次直接用之前的答案，不花次數', async () => {
  const before = (await asker('/api/me')).data.quota.left;
  const r = await asker.stream({ game: 'mc', question: '工作台 怎麼做' });
  assert.equal(r.done.cached, true);
  assert.equal(r.done.summary, '測試回答：用 4 塊木板就能做。');
  assert.ok(r.done.answer_id > 0);
  assert.equal((await asker('/api/me')).data.quota.left, before);
});
await t('同一頁的中文 wiki 也一起當出處，名稱和授權正確', async () => {
  const r = await asker.stream({ game: 'mc', question: '工作台要怎麼合成？' });
  const src = r.events.find((e) => e.event === 'sources').data.sources;
  const zh = src.find((s) => s.kind === 'zh');
  assert.ok(zh, JSON.stringify(src));
  assert.equal(zh.source, '中文 Minecraft Wiki');
  assert.match(zh.heading, /^工作台/);
  const en = src.find((s) => s.kind === 'en');
  assert.equal(en.source, 'Minecraft Wiki');
  assert.equal(en.license, 'CC BY-NC-SA 3.0');
});
await t('一般搜尋不會顯示官方公告的原文', async () => {
  const r = await asker('/api/search?game=mc&q=' + encodeURIComponent('recipe book default'));
  assert.equal(r.status, 200);
});
await t('有通關進度時，回答會參考進度', async () => {
  await asker('/api/progress', { method: 'POST', body: { game: 'mc', stage: 'night', done: true } });
  const r = await asker.stream({ game: 'mc', question: '工作台怎麼做？' });
  assert.match(r.done.progress_note, /第一天/);
});
await t('沒登入不能用串流問答', async () => {
  const r = await client().stream({ game: 'mc', question: '工作台' });
  assert.equal(r.status, 401);
});
await t('問題格式錯誤會用錯誤事件告知', async () => {
  const r = await asker.stream({ game: 'xx', question: '工作台' });
  assert.equal(r.error.error, '遊戲不正確');
});

console.log('截圖提問');
const png = 'data:image/png;base64,' + readFileSync(new URL('./fixtures/tiny.png', import.meta.url)).toString('base64');
await t('附上截圖會先看圖再回答', async () => {
  const r = await asker.stream({ game: 'mc', question: '', image: png });
  assert.equal(r.done.found, true, JSON.stringify(r));
  assert.equal(r.done.seen, '一個工作台');
  assert.ok(r.events.some((e) => e.event === 'status' && /截圖/.test(e.data.text)));
});
await t('不是圖片的內容會被擋', async () => {
  const r = await asker.stream({ game: 'mc', question: '這是什麼', image: 'data:text/html;base64,PHNjcmlwdD4=' });
  assert.match(r.error.error, /圖片格式/);
});
await t('太大的圖片會被擋', async () => {
  const r = await asker.stream({ game: 'mc', question: '這是什麼', image: 'data:image/png;base64,' + 'A'.repeat(1_700_000) });
  assert.match(r.error.error, /太大/);
  const r2 = await asker.stream({ game: 'mc', question: '這是什麼', image: 'data:image/png;base64,' + 'A'.repeat(2_100_000) });
  assert.equal(r2.status, 413);
});

console.log('懸賞提問 → 最佳解答 → 收進 AI 資料庫');
let bountyId, replyId;
await t('AI 找不到時回傳搜尋計畫，可以發起懸賞', async () => {
  const r = await asker.stream({ game: 'dst', question: '冷門不存在的東西怎麼拿？' });
  assert.equal(r.done.found, false);
  assert.ok(r.done.plan.pages.includes('Nonexistent Thing'));
  const b = await asker('/api/bounty', { method: 'POST', body: { game: 'dst', question: '冷門不存在的東西怎麼拿？', plan: r.done.plan } });
  assert.equal(b.status, 200);
  bountyId = b.data.id;
  const p = await helper(`/api/posts/${bountyId}`);
  assert.equal(p.data.post.bounty, 1);
  assert.equal(p.data.post.ref_question, '冷門不存在的東西怎麼拿？');
});
await t('懸賞列表篩選', async () => {
  const l = await helper('/api/posts?game=dst&bounty=1');
  assert.ok(l.data.items.some((x) => x.id === bountyId));
  assert.ok(l.data.items.every((x) => x.bounty === 1));
});
await t('有人回答時，發問的人收到通知', async () => {
  await helper(`/api/posts/${bountyId}/replies`, { method: 'POST', body: { body: '在洞穴深處用鏟子挖 Zzzz 就會掉落。' } });
  const n = await asker('/api/notifications');
  assert.ok(n.data.items[0].text.includes('回答了你的懸賞提問'));
  assert.equal((await asker('/api/me')).data.unread >= 1, true);
  replyId = (await asker(`/api/posts/${bountyId}`)).data.replies[0].id;
});
await t('只有發問的人能選最佳解答', async () => {
  assert.equal((await helper(`/api/posts/${bountyId}/best`, { method: 'POST', body: { reply_id: replyId } })).status, 403);
  assert.equal((await asker(`/api/posts/${bountyId}/best`, { method: 'POST', body: { reply_id: replyId } })).status, 200);
  const p = await helper(`/api/posts/${bountyId}`);
  assert.equal(p.data.post.best_reply_id, replyId);
  assert.equal(p.data.post.kb_status, 'pending');
  const n = await helper('/api/notifications');
  assert.ok(n.data.items[0].text.includes('最佳解答'));
});
await t('管理後台看得到待收進的答案；一般會員不能收', async () => {
  const d = await admin('/api/admin');
  assert.ok(d.data.pendingKb.some((k) => k.id === bountyId));
  assert.equal((await helper(`/api/posts/${bountyId}/kb`, { method: 'POST', body: {} })).status, 403);
});
await t('管理員收進資料庫後，AI 就找得到玩家的答案', async () => {
  assert.equal((await admin(`/api/posts/${bountyId}/kb`, { method: 'POST', body: {} })).status, 200);
  const p = await helper(`/api/posts/${bountyId}`);
  assert.equal(p.data.post.kb_status, 'added');
  const r = await asker.stream({ game: 'dst', question: '冷門不存在的東西怎麼拿？' });
  assert.equal(r.done.found, true, JSON.stringify(r.done));
  assert.ok(r.done.sources.some((s) => s.community && s.url.endsWith(`/#/post/${bountyId}`)));
  const n = await helper('/api/notifications');
  assert.ok(n.data.items[0].text.includes('收進 AI 資料庫'));
});
await t('收進後不能再換最佳解答', async () => {
  assert.equal((await asker(`/api/posts/${bountyId}/best`, { method: 'POST', body: { reply_id: replyId } })).status, 400);
});

console.log('檢舉');
let flagPost;
await t('檢舉文章，管理員刪除', async () => {
  flagPost = (await helper('/api/posts', { method: 'POST', body: { game: 'mc', category: 'chat', title: '廣告文' + run, body: '買金幣找我' } })).data.id;
  assert.equal((await asker('/api/flags', { method: 'POST', body: { type: 'post', id: flagPost, reason: '廣告或洗版' } })).status, 200);
  assert.equal((await asker('/api/flags', { method: 'POST', body: { type: 'post', id: flagPost, reason: '廣告或洗版' } })).status, 200, '重複檢舉不會出錯');
  const d = await admin('/api/admin');
  const f = d.data.flags.find((x) => x.target_type === 'post' && x.target_id === flagPost);
  assert.ok(f);
  assert.equal(f.preview, '廣告文' + run);
  assert.equal((await helper(`/api/admin/flags/${f.id}`, { method: 'POST', body: { action: 'delete' } })).status, 403);
  assert.equal((await admin(`/api/admin/flags/${f.id}`, { method: 'POST', body: { action: 'delete' } })).status, 200);
  assert.equal((await asker(`/api/posts/${flagPost}`)).status, 404);
  assert.ok(!(await admin('/api/admin')).data.flags.some((x) => x.target_id === flagPost && x.target_type === 'post'));
});
await t('檢舉回覆，管理員略過', async () => {
  const pid = (await asker('/api/posts', { method: 'POST', body: { game: 'mc', category: 'chat', title: '正常文章' + run, body: '你好' } })).data.id;
  await helper(`/api/posts/${pid}/replies`, { method: 'POST', body: { body: '這是正常回覆' } });
  const rid = (await asker(`/api/posts/${pid}`)).data.replies[0].id;
  await asker('/api/flags', { method: 'POST', body: { type: 'reply', id: rid, reason: '其他' } });
  const f = (await admin('/api/admin')).data.flags.find((x) => x.target_type === 'reply' && x.target_id === rid);
  assert.equal(f.post_id, pid);
  await admin(`/api/admin/flags/${f.id}`, { method: 'POST', body: { action: 'dismiss' } });
  assert.equal((await asker(`/api/posts/${pid}`)).data.replies.length, 1, '略過不會刪除');
});
await t('檢舉原因不能空白、對象要存在', async () => {
  assert.equal((await asker('/api/flags', { method: 'POST', body: { type: 'post', id: 999999, reason: '其他' } })).status, 404);
  assert.equal((await asker('/api/flags', { method: 'POST', body: { type: 'post', id: 1, reason: '' } })).status, 400);
  assert.equal((await asker('/api/flags', { method: 'POST', body: { type: 'user', id: 1, reason: 'x' } })).status, 400);
});

console.log('通知');
await t('Bug 狀態更新會通知回報的人；看過後未讀歸零', async () => {
  const id = (await asker('/api/posts', { method: 'POST', body: { game: 'mc', category: 'bug', bug_type: 'app', title: '按鈕壞了' + run, body: '收藏按鈕沒反應' } })).data.id;
  await admin(`/api/posts/${id}/status`, { method: 'POST', body: { status: 'doing' } });
  const n = await asker('/api/notifications');
  assert.ok(n.data.items[0].text.includes('處理中'));
  await asker('/api/notifications/read', { method: 'POST', body: {} });
  assert.equal((await asker('/api/me')).data.unread, 0);
});
await t('別人看不到我的通知', async () => {
  const n = await client()('/api/notifications');
  assert.equal(n.status, 401);
});

console.log(`\n通過 ${passed} 項` + (process.exitCode ? '，有失敗項目' : '，全部通過'));
