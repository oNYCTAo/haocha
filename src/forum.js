import { script, tr } from './i18n.js';
import { BUG_STATUS, BUG_TYPES, CATEGORIES, GAMES, HttpError, int, now, oneOf, rateLimit, str } from './util.js';
import { deletePage } from './kb.js';

const PAGE = 20;

export async function listPosts(env, user, params) {
  const game = oneOf(params.get('game') || 'mc', GAMES, '遊戲');
  const cat = params.get('category') || '';
  const before = Number(params.get('before')) || 0;
  const mine = params.get('mine') === '1';
  const where = ['p.game = ?'];
  const args = [game];
  if (cat) { oneOf(cat, CATEGORIES, '分類'); where.push('p.category = ?'); args.push(cat); }
  if (before) { where.push('p.id < ?'); args.push(before); }
  if (mine && user) { where.push('p.user_id = ?'); args.push(user.id); }
  if (params.get('bounty') === '1') where.push('p.bounty = 1');
  // 搜尋：標題、內容、原本的問題裡有關鍵字（每個詞都要有）
  const q = (params.get('q') || '').trim().slice(0, 50);
  if (q) {
    for (const w of q.split(/\s+/).slice(0, 4)) {
      const like = '%' + w.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
      where.push(`(p.title LIKE ? ESCAPE '\\' OR p.body LIKE ? ESCAPE '\\' OR IFNULL(p.ref_question,'') LIKE ? ESCAPE '\\')`);
      args.push(like, like, like);
    }
  }
  const rows = await env.DB.prepare(
    `SELECT p.id, p.game, p.category, p.title, substr(p.body,1,120) AS preview, p.created_at, p.reply_count, p.like_count,
            p.bug_type, p.bug_status, p.bounty, p.best_reply_id, p.kb_status, p.image_id, p.user_id, u.username
     FROM posts p JOIN users u ON u.id = p.user_id
     WHERE ${where.join(' AND ')} ORDER BY p.id DESC LIMIT ${PAGE + 1}`
  ).bind(...args).all();
  const items = await withLevels(env.DB, rows.results.slice(0, PAGE));
  return { items, more: rows.results.length > PAGE };
}

export async function getPost(env, user, id) {
  id = int(id);
  const post = await env.DB.prepare(
    `SELECT p.*, u.username FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?`
  ).bind(id).first();
  if (!post) throw new HttpError(404, '找不到這篇文章，可能已經被刪除');
  const replies = await env.DB.prepare(
    `SELECT r.id, r.body, r.created_at, r.user_id, r.image_id, u.username FROM replies r JOIN users u ON u.id = r.user_id
     WHERE r.post_id = ? ORDER BY r.id LIMIT 300`
  ).bind(id).all();
  let liked = false;
  if (user) liked = !!(await env.DB.prepare(`SELECT 1 FROM likes WHERE post_id=? AND user_id=?`).bind(id, user.id).first());
  const canModerate = !!user && user.role === 'admin';
  const [p2] = await withLevels(env.DB, [post]);
  const rs = await withLevels(env.DB, replies.results);
  return {
    post: { ...p2, mine: !!user && post.user_id === user.id, liked },
    replies: rs.map((r) => ({ ...r, mine: !!user && r.user_id === user.id })),
    canModerate,
  };
}

export async function createPost(env, user, body) {
  await rateLimit(env.DB, `post:${user.id}`, 6, 600000);
  const game = oneOf(body.game, GAMES, '遊戲');
  const category = oneOf(body.category, CATEGORIES, '分類');
  const title = str(body.title, { min: 2, max: 60, name: '標題' });
  const text = str(body.body, { min: 2, max: 3000, name: '內容' });
  let bug_type = null, bug_status = null, ref_question = null, ref_answer = null;
  if (category === 'bug') {
    bug_type = oneOf(body.bug_type, BUG_TYPES, 'Bug 類型');
    bug_status = 'open';
    if (body.ref_question) ref_question = str(body.ref_question, { max: 300, name: '原本的問題' });
    if (body.ref_answer) ref_answer = str(body.ref_answer, { max: 3000, name: '原本的回答' });
  }
  const image_id = await ownImage(env.DB, user, body.image_id);
  const r = await env.DB.prepare(
    `INSERT INTO posts(game,category,title,body,user_id,created_at,bug_type,bug_status,ref_question,ref_answer,image_id)
     VALUES(?,?,?,?,?,?,?,?,?,?,?)`
  ).bind(game, category, title, text, user.id, now(), bug_type, bug_status, ref_question, ref_answer, image_id).run();
  return { id: r.meta.last_row_id };
}

export async function addReply(env, user, postId, body) {
  postId = int(postId);
  await rateLimit(env.DB, `reply:${user.id}`, 15, 600000);
  const text = str(body.body, { min: 1, max: 1500, name: '回覆' });
  const exists = await env.DB.prepare(`SELECT id, user_id, title, bounty FROM posts WHERE id=?`).bind(postId).first();
  if (!exists) throw new HttpError(404, '找不到這篇文章');
  const image_id = await ownImage(env.DB, user, body.image_id);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO replies(post_id,user_id,body,created_at,image_id) VALUES(?,?,?,?,?)`).bind(postId, user.id, text, now(), image_id),
    env.DB.prepare(`UPDATE posts SET reply_count = reply_count + 1 WHERE id=?`).bind(postId),
  ]);
  await notify(env.DB, exists.user_id, user.id,
    exists.bounty ? '{name} 回答了你的懸賞提問「{title}」' : '{name} 回覆了你的文章「{title}」', { name: user.username, title: short(exists.title) }, `#/post/${postId}`);
  return { ok: true };
}

export async function toggleLike(env, user, postId) {
  postId = int(postId);
  const exists = await env.DB.prepare(`SELECT id FROM posts WHERE id=?`).bind(postId).first();
  if (!exists) throw new HttpError(404, '找不到這篇文章');
  const had = await env.DB.prepare(`SELECT 1 FROM likes WHERE post_id=? AND user_id=?`).bind(postId, user.id).first();
  if (had) {
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM likes WHERE post_id=? AND user_id=?`).bind(postId, user.id),
      env.DB.prepare(`UPDATE posts SET like_count = MAX(like_count - 1, 0) WHERE id=?`).bind(postId),
    ]);
  } else {
    await env.DB.batch([
      env.DB.prepare(`INSERT OR IGNORE INTO likes(post_id,user_id,created_at) VALUES(?,?,?)`).bind(postId, user.id, now()),
      env.DB.prepare(`UPDATE posts SET like_count = like_count + 1 WHERE id=?`).bind(postId),
    ]);
  }
  const row = await env.DB.prepare(`SELECT like_count FROM posts WHERE id=?`).bind(postId).first();
  return { liked: !had, like_count: row.like_count };
}

export async function deletePost(env, user, postId) {
  postId = int(postId);
  const p = await env.DB.prepare(`SELECT user_id FROM posts WHERE id=?`).bind(postId).first();
  if (!p) throw new HttpError(404, '找不到這篇文章');
  if (p.user_id !== user.id && user.role !== 'admin') throw new HttpError(403, '只能刪除自己的文章');
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM flags WHERE target_type='reply' AND target_id IN (SELECT id FROM replies WHERE post_id=?)`).bind(postId),
    env.DB.prepare(`DELETE FROM replies WHERE post_id=?`).bind(postId),
    env.DB.prepare(`DELETE FROM likes WHERE post_id=?`).bind(postId),
    env.DB.prepare(`UPDATE flags SET resolved=1 WHERE target_type='post' AND target_id=?`).bind(postId),
    env.DB.prepare(`DELETE FROM posts WHERE id=?`).bind(postId),
  ]);
  return { ok: true };
}

export async function deleteReply(env, user, replyId) {
  replyId = int(replyId);
  const r = await env.DB.prepare(`SELECT user_id, post_id FROM replies WHERE id=?`).bind(replyId).first();
  if (!r) throw new HttpError(404, '找不到這則回覆');
  if (r.user_id !== user.id && user.role !== 'admin') throw new HttpError(403, '只能刪除自己的回覆');
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM replies WHERE id=?`).bind(replyId),
    env.DB.prepare(`UPDATE posts SET reply_count = MAX(reply_count - 1, 0), best_reply_id = CASE WHEN best_reply_id=? AND kb_status IS NOT 'added' THEN NULL ELSE best_reply_id END,
                    kb_status = CASE WHEN best_reply_id=? AND kb_status='pending' THEN NULL ELSE kb_status END WHERE id=?`).bind(replyId, replyId, r.post_id),
    env.DB.prepare(`UPDATE flags SET resolved=1 WHERE target_type='reply' AND target_id=?`).bind(replyId),
  ]);
  return { ok: true };
}

export async function setBugStatus(env, postId, body, user) {
  postId = int(postId);
  const status = oneOf(body.status, BUG_STATUS, '狀態');
  const r = await env.DB.prepare(`UPDATE posts SET bug_status=? WHERE id=? AND category='bug'`).bind(status, postId).run();
  if (!r.meta.changes) throw new HttpError(404, '找不到這筆 Bug 回報');
  const p = await env.DB.prepare(`SELECT user_id, title FROM posts WHERE id=?`).bind(postId).first();
  await notify(env.DB, p.user_id, user ? user.id : 0, '你回報的「{title}」狀態更新為：{status}', { title: short(p.title), status: BUG_STATUS[status] }, `#/post/${postId}`);
  return { ok: true, status };
}

export async function adminOverview(env) {
  const db = env.DB;
  const [users, posts, bugs, open] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS n FROM users`).first(),
    db.prepare(`SELECT COUNT(*) AS n FROM posts`).first(),
    db.prepare(`SELECT COUNT(*) AS n FROM posts WHERE category='bug'`).first(),
    db.prepare(`SELECT p.id, p.game, p.title, p.bug_type, p.bug_status, p.created_at, u.username
                FROM posts p JOIN users u ON u.id=p.user_id
                WHERE p.category='bug' AND p.bug_status IN ('open','doing') ORDER BY p.id DESC LIMIT 50`).all(),
  ]);
  const usage = await db.prepare(`SELECT day, SUM(ai_count) AS n FROM usage GROUP BY day ORDER BY day DESC LIMIT 7`).all();
  return { users: users.n, posts: posts.n, bugs: bugs.n, openBugs: open.results, aiUsage: usage.results,
    flags: await listFlags(env), pendingKb: await pendingKb(env) };
}

// ---------- 通知 ----------

// 通知內容存成 {k: 繁體範本, p: 參數}，讀取時再依語言翻譯
export async function notify(db, userId, actorId, key, params, link) {
  if (!userId || userId === actorId) return;
  await db.prepare(`INSERT INTO notifications(user_id,text,link,created_at) VALUES(?,?,?,?)`)
    .bind(userId, JSON.stringify({ k: key, p: params || {} }), link, now()).run();
}

function noticeText(text, lang) {
  if (typeof text === 'string' && text.startsWith('{')) {
    try {
      const j = JSON.parse(text);
      const p = { ...j.p };
      if (p.status) p.status = tr(lang, p.status);
      return tr(lang, j.k, p);
    } catch { /* 舊格式 */ }
  }
  return script(lang, text);
}

export async function listNotifications(env, user, lang) {
  const r = await env.DB.prepare(`SELECT id, text, link, read, created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50`).bind(user.id).all();
  return { items: r.results.map((n) => ({ ...n, text: noticeText(n.text, lang) })) };
}

export async function unreadCount(env, user) {
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read=0`).bind(user.id).first();
  return r.n;
}

export async function markNotificationsRead(env, user) {
  await env.DB.prepare(`UPDATE notifications SET read=1 WHERE user_id=? AND read=0`).bind(user.id).run();
  return { ok: true };
}

const short = (s, n = 20) => (s.length > n ? s.slice(0, n) + '…' : s);

// ---------- 懸賞提問 ----------

export async function createBounty(env, user, body) {
  await rateLimit(env.DB, `post:${user.id}`, 6, 600000);
  const game = oneOf(body.game, GAMES, '遊戲');
  const question = str(body.question, { min: 2, max: 300, name: '問題' });
  const plan = body.plan && typeof body.plan === 'object' ? body.plan : {};
  const words = [...(Array.isArray(plan.pages) ? plan.pages : []), ...(Array.isArray(plan.keywords) ? plan.keywords : [])]
    .filter((x) => typeof x === 'string').map((x) => x.replace(/[^\w\s'/:-]/g, '').slice(0, 60)).filter(Boolean).slice(0, 8);
  const extra = typeof body.body === 'string' ? body.body.trim().slice(0, 1000) : '';
  const text = 'AI 在 wiki 裡找不到這個問題的答案，懂的玩家幫忙回答！\n回答被選為最佳解答、經管理員確認後，會收進好查攻略的 AI 資料庫，之後大家問到就答得出來。' + (extra ? '\n\n補充說明：' + extra : '');
  const r = await env.DB.prepare(
    `INSERT INTO posts(game,category,title,body,user_id,created_at,bounty,ref_question,ref_keywords) VALUES(?,?,?,?,?,?,1,?,?)`
  ).bind(game, 'help', short(question, 58), text, user.id, now(), question, JSON.stringify(words)).run();
  return { id: r.meta.last_row_id };
}

// ---------- 最佳解答 ----------

export async function setBest(env, user, postId, body) {
  postId = int(postId);
  const replyId = body.reply_id == null ? null : int(body.reply_id, '回覆');
  const p = await env.DB.prepare(`SELECT id, user_id, title, bounty, kb_status FROM posts WHERE id=?`).bind(postId).first();
  if (!p) throw new HttpError(404, '找不到這篇文章');
  if (p.user_id !== user.id && user.role !== 'admin') throw new HttpError(403, '只有發文的人可以選最佳解答');
  if (p.kb_status === 'added') throw new HttpError(400, '這個答案已經收進 AI 資料庫，不能再換了');
  let r = null;
  if (replyId) {
    r = await env.DB.prepare(`SELECT id, user_id FROM replies WHERE id=? AND post_id=?`).bind(replyId, postId).first();
    if (!r) throw new HttpError(404, '找不到這則回覆');
  }
  await env.DB.prepare(`UPDATE posts SET best_reply_id=?, kb_status=? WHERE id=?`)
    .bind(replyId, replyId && p.bounty ? 'pending' : null, postId).run();
  if (r) await notify(env.DB, r.user_id, user.id, '你在「{title}」的回覆被選為最佳解答！', { title: short(p.title) }, `#/post/${postId}`);
  return { ok: true, best_reply_id: replyId };
}

// ---------- 收進 AI 資料庫（管理員） ----------

export async function addToKb(env, user, postId, origin) {
  postId = int(postId);
  const p = await env.DB.prepare(`SELECT * FROM posts WHERE id=?`).bind(postId).first();
  if (!p || !p.best_reply_id) throw new HttpError(400, '這篇文章還沒有最佳解答');
  if (p.kb_status === 'added') throw new HttpError(400, '已經收進資料庫了');
  const r = await env.DB.prepare(`SELECT r.body, r.user_id, u.username FROM replies r JOIN users u ON u.id=r.user_id WHERE r.id=?`).bind(p.best_reply_id).first();
  if (!r) throw new HttpError(404, '找不到最佳解答');
  let words = [];
  try { words = JSON.parse(p.ref_keywords || '[]'); } catch { /* 沒有 */ }
  const question = p.ref_question || p.title;
  const pageName = 'Community: ' + (words[0] || p.title).slice(0, 60);
  const body = `Q: ${question}\nA: ${r.body}\n(玩家 ${r.username} 提供)\nKeywords: ${words.join(', ')}`;
  const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  await env.DB.batch([
    deletePage(env.DB, p.game, 'Community', `${origin}/#/post/${postId}`),
    env.DB.prepare(`INSERT INTO kb(game,page,heading,body,url,revid,fetched) VALUES(?,?,?,?,?,?,?)`)
      .bind(p.game, pageName, '玩家攻略：' + short(question, 40), body.slice(0, 3000), `${origin}/#/post/${postId}`, 'community', day),
    env.DB.prepare(`UPDATE posts SET kb_status='added' WHERE id=?`).bind(postId),
  ]);
  await notify(env.DB, r.user_id, user.id, '你的回答「{title}」被收進 AI 資料庫了，謝謝你！', { title: short(question) }, `#/post/${postId}`);
  await notify(env.DB, p.user_id, user.id, '你的懸賞提問「{title}」有答案了，現在 AI 也答得出來。', { title: short(question) }, `#/post/${postId}`);
  return { ok: true };
}

// ---------- 檢舉 ----------

export async function createFlag(env, user, body) {
  await rateLimit(env.DB, `flag:${user.id}`, 10, 600000);
  const type = oneOf(body.type, { post: 1, reply: 1 }, '檢舉對象');
  const id = int(body.id);
  const reason = str(body.reason, { min: 1, max: 200, name: '檢舉原因' });
  const table = type === 'post' ? 'posts' : 'replies';
  const t = await env.DB.prepare(`SELECT id FROM ${table} WHERE id=?`).bind(id).first();
  if (!t) throw new HttpError(404, '找不到要檢舉的內容');
  await env.DB.prepare(`INSERT OR IGNORE INTO flags(target_type,target_id,user_id,reason,created_at) VALUES(?,?,?,?,?)`)
    .bind(type, id, user.id, reason, now()).run();
  return { ok: true };
}

export async function listFlags(env) {
  const r = await env.DB.prepare(
    `SELECT f.id, f.target_type, f.target_id, f.reason, f.created_at, u.username AS reporter,
            CASE f.target_type WHEN 'post' THEN (SELECT title FROM posts WHERE id=f.target_id)
                               ELSE (SELECT substr(body,1,80) FROM replies WHERE id=f.target_id) END AS preview,
            CASE f.target_type WHEN 'post' THEN f.target_id ELSE (SELECT post_id FROM replies WHERE id=f.target_id) END AS post_id
     FROM flags f JOIN users u ON u.id=f.user_id WHERE f.resolved=0 ORDER BY f.id DESC LIMIT 50`
  ).all();
  return r.results;
}

export async function resolveFlag(env, user, flagId, body) {
  flagId = int(flagId);
  const action = oneOf(body.action, { dismiss: 1, delete: 1 }, '處理方式');
  const f = await env.DB.prepare(`SELECT target_type, target_id FROM flags WHERE id=?`).bind(flagId).first();
  if (!f) throw new HttpError(404, '找不到這筆檢舉');
  if (action === 'delete') {
    try {
      if (f.target_type === 'post') await deletePost(env, user, f.target_id);
      else await deleteReply(env, user, f.target_id);
    } catch (e) { if (!(e instanceof HttpError && e.status === 404)) throw e; }
  }
  await env.DB.prepare(`UPDATE flags SET resolved=1 WHERE target_type=? AND target_id=?`).bind(f.target_type, f.target_id).run();
  return { ok: true };
}

export async function pendingKb(env) {
  const r = await env.DB.prepare(
    `SELECT p.id, p.game, p.title, p.ref_question, r.body AS answer, u.username
     FROM posts p JOIN replies r ON r.id=p.best_reply_id JOIN users u ON u.id=r.user_id
     WHERE p.kb_status='pending' ORDER BY p.id DESC LIMIT 30`
  ).all();
  return r.results;
}

// ---------- 圖片（發文、回覆可以附一張截圖） ----------
const MAX_IMAGE = 700_000; // data URL 長度上限（約 500 KB）

export async function uploadImage(env, user, body) {
  await rateLimit(env.DB, `img:${user.id}`, 10, 600000);
  const m = typeof body.image === 'string' && body.image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new HttpError(400, '圖片格式不正確，請用 JPG 或 PNG');
  if (body.image.length > MAX_IMAGE) throw new HttpError(400, '圖片太大了，請換一張小一點的');
  const r = await env.DB.prepare(`INSERT INTO images(user_id,mime,data,created_at) VALUES(?,?,?,?)`).bind(user.id, m[1], m[2], now()).run();
  return { id: r.meta.last_row_id };
}

// 只能附自己上傳的圖
async function ownImage(db, user, id) {
  if (id == null || id === '') return null;
  const row = await db.prepare(`SELECT id FROM images WHERE id=? AND user_id=?`).bind(int(id), user.id).first();
  if (!row) throw new HttpError(400, '圖片不正確');
  return row.id;
}

export async function getImage(env, id) {
  const row = await env.DB.prepare(`SELECT mime, data FROM images WHERE id=?`).bind(int(id)).first();
  if (!row) return new Response('not found', { status: 404 });
  const bin = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
  return new Response(bin, { headers: { 'content-type': row.mime, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
}

// ---------- 積分、等級、排行榜 ----------
// 發文 2 分、回覆 1 分、文章被按讚 1 分、回答被選為最佳解答 10 分、被收進 AI 資料庫再加 20 分
export const LEVELS = [0, 10, 30, 60, 100, 200];
export const levelOf = (pts) => LEVELS.filter((x) => pts >= x).length;

function pointsSql(since) {
  const t = since ? ' AND {a}.created_at >= ' + Number(since) : '';
  const c = (a) => t.replace('{a}', a);
  return `(SELECT COUNT(*) FROM posts p WHERE p.user_id=u.id AND p.bounty=0${c('p')}) * 2
    + (SELECT COUNT(*) FROM replies r WHERE r.user_id=u.id${c('r')})
    + (SELECT COUNT(*) FROM likes l JOIN posts p ON p.id=l.post_id WHERE p.user_id=u.id AND l.user_id<>u.id${since ? ' AND l.created_at >= ' + Number(since) : ''})
    + (SELECT COUNT(*) FROM posts p JOIN replies r ON r.id=p.best_reply_id WHERE r.user_id=u.id${c('r')}) * 10
    + (SELECT COUNT(*) FROM posts p JOIN replies r ON r.id=p.best_reply_id WHERE r.user_id=u.id AND p.kb_status='added'${c('r')}) * 20`;
}

export async function pointsOf(db, userIds) {
  const ids = [...new Set(userIds.filter((x) => Number.isInteger(x)))].slice(0, 90);
  if (!ids.length) return new Map();
  const r = await db.prepare(`SELECT u.id, ${pointsSql()} AS pts FROM users u WHERE u.id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  return new Map(r.results.map((x) => [x.id, x.pts]));
}

async function withLevels(db, rows) {
  const pts = await pointsOf(db, rows.map((r) => r.user_id));
  return rows.map((r) => ({ ...r, level: levelOf(pts.get(r.user_id) || 0) }));
}

export async function leaderboard(env, user) {
  const week = now() - 7 * 86400000;
  const [w, all] = await Promise.all([
    env.DB.prepare(`SELECT * FROM (SELECT u.id, u.username, ${pointsSql(week)} AS pts FROM users u) WHERE pts > 0 ORDER BY pts DESC, id LIMIT 10`).all(),
    env.DB.prepare(`SELECT * FROM (SELECT u.id, u.username, ${pointsSql()} AS pts FROM users u) WHERE pts > 0 ORDER BY pts DESC, id LIMIT 10`).all(),
  ]);
  const shape = (rows) => rows.results.map((x) => ({ username: x.username, points: x.pts, level: levelOf(x.pts), me: !!user && x.id === user.id }));
  let mine = null;
  if (user) {
    const p = (await pointsOf(env.DB, [user.id])).get(user.id) || 0;
    const lv = levelOf(p);
    mine = { points: p, level: lv, next: LEVELS[lv] ?? null };
  }
  return { week: shape(w), all: shape(all), mine, levels: LEVELS };
}
