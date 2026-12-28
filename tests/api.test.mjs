// 後端 API 自動測試：node tests/api.test.mjs http://127.0.0.1:8787
import assert from 'node:assert/strict';

const BASE = process.argv[2] || 'http://127.0.0.1:8787';
const run = Date.now().toString(36).slice(-5);
let passed = 0;

function client() {
  let cookie = '';
  return async (path, { method = 'GET', body, headers = {} } = {}) => {
    const h = { ...headers };
    if (cookie) h.cookie = cookie;
    if (body !== undefined) h['content-type'] = 'application/json';
    const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    let data = null;
    try { data = await res.json(); } catch { /* 空的 */ }
    return { status: res.status, data };
  };
}

async function t(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.log('  ✗ ' + name); console.log(e); process.exitCode = 1; }
}

const admin = client(), alice = client(), guest = client();
let postId, bugId, replyId, favId;

console.log('會員');
await t('第一個註冊的人是管理員（或已存在）', async () => {
  const r = await admin('/api/register', { method: 'POST', body: { username: 'admin' + run, password: 'secret123' } });
  assert.equal(r.status, 200);
  const me = await admin('/api/me');
  assert.equal(me.data.user.username, 'admin' + run);
});
await t('註冊第二個帳號', async () => {
  const r = await alice('/api/register', { method: 'POST', body: { username: '小明' + run, password: 'abcdef' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.user.role, 'user');
});
await t('暱稱重複會被擋（不分大小寫）', async () => {
  const r = await guest('/api/register', { method: 'POST', body: { username: 'ADMIN' + run, password: 'secret123' } });
  assert.equal(r.status, 409);
});
await t('密碼太短會被擋', async () => {
  const r = await guest('/api/register', { method: 'POST', body: { username: 'short' + run, password: '123' } });
  assert.equal(r.status, 400);
});
await t('暱稱有奇怪符號會被擋', async () => {
  const r = await guest('/api/register', { method: 'POST', body: { username: '<b>x</b>', password: 'secret123' } });
  assert.equal(r.status, 400);
});
await t('密碼錯誤登入失敗', async () => {
  const r = await guest('/api/login', { method: 'POST', body: { username: '小明' + run, password: 'wrong!!' } });
  assert.equal(r.status, 401);
});
await t('正確密碼可以登入', async () => {
  const c = client();
  const r = await c('/api/login', { method: 'POST', body: { username: '小明' + run, password: 'abcdef' } });
  assert.equal(r.status, 200);
  assert.equal((await c('/api/me')).data.user.username, '小明' + run);
});
await t('沒登入不能問 AI', async () => {
  const r = await guest('/api/ask', { method: 'POST', body: { game: 'mc', question: '工作台怎麼做' } });
  assert.equal(r.status, 401);
});
await t('別的網站送來的請求會被擋', async () => {
  const r = await alice('/api/posts', { method: 'POST', headers: { origin: 'https://evil.example' }, body: { game: 'mc', category: 'chat', title: 'hi', body: 'hi' } });
  assert.equal(r.status, 403);
});
await t('不是 JSON 的請求會被擋', async () => {
  const res = await fetch(BASE + '/api/login', { method: 'POST', body: 'username=a&password=b', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(res.status, 415);
});

console.log('wiki 資料匯入與搜尋');
await t('管理員可以匯入 wiki 資料', async () => {
  let r;
  for (let i = 0; i < 300; i++) {
    r = await admin('/api/admin/import', { method: 'POST', body: {} });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    if (r.data.done) break;
  }
  assert.equal(r.data.done, true);
  const s = await admin('/api/admin');
  const pages = s.data.kb.games.reduce((a, g) => a + g.pages, 0);
  assert.ok(pages >= 3, '至少匯入 3 頁');
});
await t('一般會員不能匯入', async () => {
  const r = await alice('/api/admin/import', { method: 'POST', body: {} });
  assert.equal(r.status, 403);
});
await t('搜尋中文詞會找到英文頁面', async () => {
  const r = await guest('/api/search?game=dst&q=' + encodeURIComponent('烹飪鍋'));
  assert.equal(r.status, 200);
  assert.equal(r.data.results[0].page, 'Crock Pot');
});
await t('搜尋不會跨遊戲', async () => {
  const r = await guest('/api/search?game=mc&q=' + encodeURIComponent('烹飪鍋'));
  assert.ok(!r.data.results.some((x) => x.page === 'Crock Pot'));
});
await t('搜尋特殊符號不會出錯', async () => {
  const r = await guest('/api/search?game=mc&q=' + encodeURIComponent('") OR 1=1 -- *'));
  assert.equal(r.status, 200);
});

console.log('AI 問答');
await t('問工作台，回答附出處且只用那一頁', async () => {
  const r = await alice('/api/ask', { method: 'POST', body: { game: 'mc', question: '工作台怎麼做？' } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.found, true);
  assert.ok(r.data.summary.length > 0);
  assert.ok(r.data.sources.length >= 1);
  assert.equal(r.data.sources[0].page, 'Crafting Table');
  assert.match(r.data.sources[0].url, /^https:\/\/minecraft\.wiki\//);
});
await t('問無關的事會說只能回答遊戲攻略', async () => {
  const r = await alice('/api/ask', { method: 'POST', body: { game: 'mc', question: '明天天氣如何' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.found, false);
});
await t('問題太長會被擋', async () => {
  const r = await alice('/api/ask', { method: 'POST', body: { game: 'mc', question: '啊'.repeat(301) } });
  assert.equal(r.status, 400);
});
await t('遊戲代碼錯誤會被擋', async () => {
  const r = await alice('/api/ask', { method: 'POST', body: { game: 'lol', question: '工作台' } });
  assert.equal(r.status, 400);
});
await t('每日次數用完會改用一般搜尋，不會壞掉', async () => {
  let last;
  // 每題問法不同，才不會直接用快取（快取不算次數）
  for (let i = 0; i < 9; i++) last = await alice('/api/ask', { method: 'POST', body: { game: 'dst', question: '烹飪鍋怎麼做' + 'ABCDEFGHI'[i] } });
  assert.equal(last.status, 200);
  assert.equal(last.data.mode, 'search');
  assert.ok(last.data.notice.includes('用完'));
  assert.equal(last.data.sources[0].page, 'Crock Pot');
});

console.log('收藏與進度');
await t('收藏、讀取、刪除', async () => {
  const r = await alice('/api/favorites', { method: 'POST', body: { game: 'mc', question: '工作台怎麼做？', answer: '4 塊木板', sources: [{ page: 'Crafting Table', url: 'https://minecraft.wiki/w/Crafting_Table' }] } });
  assert.equal(r.status, 200);
  favId = r.data.id;
  const list = await alice('/api/favorites');
  assert.equal(list.data.items[0].question, '工作台怎麼做？');
  assert.equal((await admin('/api/favorites')).data.items.length, 0, '別人看不到我的收藏');
  assert.equal((await admin(`/api/favorites/${favId}`, { method: 'DELETE' })).status, 200);
  assert.equal((await alice('/api/favorites')).data.items.length, 1, '別人刪不掉我的收藏');
  await alice(`/api/favorites/${favId}`, { method: 'DELETE' });
  assert.equal((await alice('/api/favorites')).data.items.length, 0);
});
await t('通關進度存在帳號裡', async () => {
  assert.equal((await alice('/api/progress', { method: 'POST', body: { game: 'dst', stage: 'firstday', done: true } })).status, 200);
  const p = await alice('/api/progress?game=dst');
  assert.deepEqual(p.data.done, ['firstday']);
  assert.equal(p.data.stages.length, 9);
  assert.equal((await alice('/api/progress', { method: 'POST', body: { game: 'dst', stage: 'nope', done: true } })).status, 400);
  const step = (n, done) => alice('/api/progress', { method: 'POST', body: { game: 'dst', stage: 'science', step: n, done } });
  assert.equal((await step(1, true)).status, 200);
  assert.equal((await step(99, true)).status, 400);
  let q = (await alice('/api/progress?game=dst')).data;
  assert.deepEqual([q.done, q.steps], [['firstday'], ['science#1']], '步驟不會被當成完成的階段');
  await alice('/api/progress', { method: 'POST', body: { game: 'dst', stage: 'science', done: false } });
  q = (await alice('/api/progress?game=dst')).data;
  assert.deepEqual([q.done, q.steps], [['firstday'], []], '取消階段會清掉步驟，不影響別的階段');
});

console.log('論壇');
await t('發文', async () => {
  const r = await alice('/api/posts', { method: 'POST', body: { game: 'mc', category: 'guide', title: '速通心得 <script>alert(1)</script>', body: '先找村莊！' } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  postId = r.data.id;
});
await t('標題太短會被擋', async () => {
  const r = await alice('/api/posts', { method: 'POST', body: { game: 'mc', category: 'guide', title: 'a', body: 'hello' } });
  assert.equal(r.status, 400);
});
await t('沒登入不能發文', async () => {
  const r = await guest('/api/posts', { method: 'POST', body: { game: 'mc', category: 'guide', title: 'hello', body: 'hello' } });
  assert.equal(r.status, 401);
});
await t('文章列表依遊戲分開', async () => {
  const mc = await guest('/api/posts?game=mc');
  const dst = await guest('/api/posts?game=dst');
  assert.ok(mc.data.items.some((p) => p.id === postId));
  assert.ok(!dst.data.items.some((p) => p.id === postId));
});
await t('回覆與按讚（按兩次取消）', async () => {
  const r = await admin(`/api/posts/${postId}/replies`, { method: 'POST', body: { body: '推！' } });
  assert.equal(r.status, 200);
  const l1 = await admin(`/api/posts/${postId}/like`, { method: 'POST', body: {} });
  assert.deepEqual(l1.data, { liked: true, like_count: 1 });
  const l2 = await admin(`/api/posts/${postId}/like`, { method: 'POST', body: {} });
  assert.deepEqual(l2.data, { liked: false, like_count: 0 });
  const p = await guest(`/api/posts/${postId}`);
  assert.equal(p.data.post.reply_count, 1);
  assert.equal(p.data.replies[0].body, '推！');
  replyId = p.data.replies[0].id;
});
await t('別人不能刪我的文章，管理員可以刪回覆', async () => {
  const c = client();
  await c('/api/register', { method: 'POST', body: { username: 'bob' + run, password: 'secret123' } });
  assert.equal((await c(`/api/posts/${postId}`, { method: 'DELETE' })).status, 403);
  assert.equal((await c(`/api/replies/${replyId}`, { method: 'DELETE' })).status, 403);
  assert.equal((await admin(`/api/replies/${replyId}`, { method: 'DELETE' })).status, 200);
  assert.equal((await guest(`/api/posts/${postId}`)).data.post.reply_count, 0);
});
await t('從 AI 回答回報 Bug', async () => {
  const r = await alice('/api/posts', { method: 'POST', body: { game: 'mc', category: 'bug', bug_type: 'wrong', title: 'AI 回答有誤：工作台', body: '應該是 4 塊木板', ref_question: '工作台怎麼做？', ref_answer: '錯的答案' } });
  assert.equal(r.status, 200);
  bugId = r.data.id;
  const p = await guest(`/api/posts/${bugId}`);
  assert.equal(p.data.post.bug_status, 'open');
  assert.equal(p.data.post.ref_question, '工作台怎麼做？');
});
await t('Bug 回報一定要選類型', async () => {
  const r = await alice('/api/posts', { method: 'POST', body: { game: 'mc', category: 'bug', title: '壞掉了', body: '壞掉了' } });
  assert.equal(r.status, 400);
});
await t('只有管理員能改 Bug 狀態', async () => {
  assert.equal((await alice(`/api/posts/${bugId}/status`, { method: 'POST', body: { status: 'fixed' } })).status, 403);
  assert.equal((await admin(`/api/posts/${bugId}/status`, { method: 'POST', body: { status: 'fixed' } })).status, 200);
  assert.equal((await guest(`/api/posts/${bugId}`)).data.post.bug_status, 'fixed');
  assert.equal((await admin(`/api/posts/${bugId}/status`, { method: 'POST', body: { status: 'nope' } })).status, 400);
});
await t('管理後台看得到待處理 Bug', async () => {
  await alice('/api/posts', { method: 'POST', body: { game: 'dst', category: 'bug', bug_type: 'app', title: '按鈕沒反應', body: '收藏按鈕' } });
  const d = await admin('/api/admin');
  assert.ok(d.data.openBugs.some((b) => b.title === '按鈕沒反應'));
  assert.ok(!d.data.openBugs.some((b) => b.id === bugId), '已修正的不在待處理');
});
await t('作者可以刪自己的文章', async () => {
  assert.equal((await alice(`/api/posts/${postId}`, { method: 'DELETE' })).status, 200);
  assert.equal((await guest(`/api/posts/${postId}`)).status, 404);
});
await t('發文太頻繁會被限制', async () => {
  let last;
  for (let i = 0; i < 6; i++) last = await alice('/api/posts', { method: 'POST', body: { game: 'dst', category: 'chat', title: '測試' + i, body: '測試內容' } });
  assert.equal(last.status, 429);
});
await t('登出後就不是登入狀態', async () => {
  await alice('/api/logout', { method: 'POST', body: {} });
  assert.equal((await alice('/api/me')).data.user, null);
});
await t('不存在的 API 回 404', async () => {
  assert.equal((await guest('/api/nope')).status, 404);
});

console.log(`\n通過 ${passed} 項` + (process.exitCode ? '，有失敗項目' : '，全部通過'));
