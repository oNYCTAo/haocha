import { BUG_STATUS, BUG_TYPES, CATEGORIES, GAMES, HttpError, int, now, oneOf, rateLimit, str } from './util.js';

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
  const rows = await env.DB.prepare(
    `SELECT p.id, p.game, p.category, p.title, substr(p.body,1,120) AS preview, p.created_at, p.reply_count, p.like_count,
            p.bug_type, p.bug_status, u.username
     FROM posts p JOIN users u ON u.id = p.user_id
     WHERE ${where.join(' AND ')} ORDER BY p.id DESC LIMIT ${PAGE + 1}`
  ).bind(...args).all();
  const items = rows.results.slice(0, PAGE);
  return { items, more: rows.results.length > PAGE };
}

export async function getPost(env, user, id) {
  id = int(id);
  const post = await env.DB.prepare(
    `SELECT p.*, u.username FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?`
  ).bind(id).first();
  if (!post) throw new HttpError(404, '找不到這篇文章，可能已經被刪除');
  const replies = await env.DB.prepare(
    `SELECT r.id, r.body, r.created_at, r.user_id, u.username FROM replies r JOIN users u ON u.id = r.user_id
     WHERE r.post_id = ? ORDER BY r.id LIMIT 300`
  ).bind(id).all();
  let liked = false;
  if (user) liked = !!(await env.DB.prepare(`SELECT 1 FROM likes WHERE post_id=? AND user_id=?`).bind(id, user.id).first());
  const canModerate = !!user && user.role === 'admin';
  return {
    post: { ...post, mine: !!user && post.user_id === user.id, liked },
    replies: replies.results.map((r) => ({ ...r, mine: !!user && r.user_id === user.id })),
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
  const r = await env.DB.prepare(
    `INSERT INTO posts(game,category,title,body,user_id,created_at,bug_type,bug_status,ref_question,ref_answer)
     VALUES(?,?,?,?,?,?,?,?,?,?)`
  ).bind(game, category, title, text, user.id, now(), bug_type, bug_status, ref_question, ref_answer).run();
  return { id: r.meta.last_row_id };
}

export async function addReply(env, user, postId, body) {
  postId = int(postId);
  await rateLimit(env.DB, `reply:${user.id}`, 15, 600000);
  const text = str(body.body, { min: 1, max: 1500, name: '回覆' });
  const exists = await env.DB.prepare(`SELECT id FROM posts WHERE id=?`).bind(postId).first();
  if (!exists) throw new HttpError(404, '找不到這篇文章');
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO replies(post_id,user_id,body,created_at) VALUES(?,?,?,?)`).bind(postId, user.id, text, now()),
    env.DB.prepare(`UPDATE posts SET reply_count = reply_count + 1 WHERE id=?`).bind(postId),
  ]);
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
      env.DB.prepare(`INSERT OR IGNORE INTO likes(post_id,user_id) VALUES(?,?)`).bind(postId, user.id),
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
    env.DB.prepare(`DELETE FROM replies WHERE post_id=?`).bind(postId),
    env.DB.prepare(`DELETE FROM likes WHERE post_id=?`).bind(postId),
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
    env.DB.prepare(`UPDATE posts SET reply_count = MAX(reply_count - 1, 0) WHERE id=?`).bind(r.post_id),
  ]);
  return { ok: true };
}

export async function setBugStatus(env, postId, body) {
  postId = int(postId);
  const status = oneOf(body.status, BUG_STATUS, '狀態');
  const r = await env.DB.prepare(`UPDATE posts SET bug_status=? WHERE id=? AND category='bug'`).bind(status, postId).run();
  if (!r.meta.changes) throw new HttpError(404, '找不到這筆 Bug 回報');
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
  return { users: users.n, posts: posts.n, bugs: bugs.n, openBugs: open.results, aiUsage: usage.results };
}
