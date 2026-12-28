import { ensureSchema } from './schema.js';
import { HttpError, GAMES, json, int, now, oneOf, readJson, str, rateLimit } from './util.js';
import { currentUser, login, logout, register, requireAdmin, requireUser } from './auth.js';
import { ask, askStream, aiCheck, getSharedAnswer, quotaLeft, shareAnswer } from './ai.js';
import { importStep, kbStatus, searchKb, glossaryHits } from './kb.js';
import * as forum from './forum.js';
import { STAGES } from './routes.js';
import { langOf, normLang, script, tr } from './i18n.js';

async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method;
  const lang = langOf(request);
  await ensureSchema(env.DB);

  // 只接受同網站送出的修改請求（防止別的網站冒用登入狀態）
  // （下面 body 最大 2 MB，截圖提問需要）
  if (method !== 'GET') {
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) throw new HttpError(403, '來源不正確');
  }

  const user = await currentUser(env, request);
  const body = method === 'POST' || method === 'PUT' ? await readJson(request) : {};
  let m;

  // --- 會員 ---
  if (path === '/api/me' && method === 'GET') {
    return json({ user, unread: user ? await forum.unreadCount(env, user) : 0, quota: await quotaLeft(env, user) });
  }
  if (path === '/api/register' && method === 'POST') return register(env, request, body);
  if (path === '/api/login' && method === 'POST') return login(env, request, body);
  if (path === '/api/logout' && method === 'POST') return logout(env, request);

  // --- AI 問答 ---
  if (path === '/api/ask' && method === 'POST') {
    requireUser(user);
    return json(await ask(env, user, { ...body, lang: normLang(body.lang || lang) }));
  }
  if (path === '/api/ask/stream' && method === 'POST') {
    requireUser(user);
    try {
      await rateLimit(env.DB, `ask:${user.id}`, Number(env.ASK_PER_MINUTE || 8), 60000);
    } catch (e) {
      if (e instanceof HttpError) throw e; // 真的問太快才擋；記錄寫不進去時照樣回答
      console.error('ask rate', e && e.message);
    }
    return askStream(env, user, { ...body, lang: normLang(body.lang || lang) }, ctx);
  }

  // --- 分享回答 ---
  if ((m = path.match(/^\/api\/answers\/(\d+)\/share$/)) && method === 'POST') { requireUser(user); return json(await shareAnswer(env, user, int(m[1]))); }
  if ((m = path.match(/^\/api\/answers\/(\d+)$/)) && method === 'GET') return json(await getSharedAnswer(env, int(m[1])));

  // --- 圖片、排行榜 ---
  if (path === '/api/images' && method === 'POST') return json(await forum.uploadImage(env, requireUser(user), body));
  if ((m = path.match(/^\/api\/images\/(\d+)$/)) && method === 'GET') return forum.getImage(env, m[1]);
  if (path === '/api/leaderboard' && method === 'GET') return json(await forum.leaderboard(env, user));

  // --- 懸賞、最佳解答、檢舉、通知 ---
  if (path === '/api/bounty' && method === 'POST') return json(await forum.createBounty(env, requireUser(user), body));
  if ((m = path.match(/^\/api\/posts\/(\d+)\/best$/)) && method === 'POST') return json(await forum.setBest(env, requireUser(user), m[1], body));
  if (path === '/api/flags' && method === 'POST') return json(await forum.createFlag(env, requireUser(user), body));
  if (path === '/api/notifications' && method === 'GET') return json(await forum.listNotifications(env, requireUser(user), lang));
  if (path === '/api/notifications/read' && method === 'POST') return json(await forum.markNotificationsRead(env, requireUser(user)));
  if (path === '/api/search' && method === 'GET') {
    const game = oneOf(url.searchParams.get('game') || 'mc', GAMES, '遊戲');
    const q = str(url.searchParams.get('q'), { min: 1, max: 100, name: '關鍵字' });
    const results = await searchKb(env, game, { pages: glossaryHits(game, q), keywords: [q] }, 8);
    return json({ results: results.map((r) => ({ ...r, body: r.body.slice(0, 400) })) });
  }

  // --- 收藏 ---
  if (path === '/api/favorites' && method === 'GET') {
    requireUser(user);
    const r = await env.DB.prepare(`SELECT id, game, question, answer, sources, created_at FROM favorites WHERE user_id=? ORDER BY id DESC LIMIT 200`).bind(user.id).all();
    return json({ items: r.results.map((x) => ({ ...x, sources: safeParse(x.sources, []) })) });
  }
  if (path === '/api/favorites' && method === 'POST') {
    requireUser(user);
    const game = oneOf(body.game, GAMES, '遊戲');
    const question = str(body.question, { min: 1, max: 300, name: '問題' });
    const answer = str(body.answer, { min: 1, max: 4000, name: '回答' });
    const sources = JSON.stringify(Array.isArray(body.sources) ? body.sources.slice(0, 6) : []).slice(0, 4000);
    const n = await env.DB.prepare(`SELECT COUNT(*) AS n FROM favorites WHERE user_id=?`).bind(user.id).first();
    if (n.n >= 200) throw new HttpError(400, '收藏最多 200 筆');
    const r = await env.DB.prepare(`INSERT INTO favorites(user_id,game,question,answer,sources,created_at) VALUES(?,?,?,?,?,?)`)
      .bind(user.id, game, question, answer, sources, now()).run();
    return json({ id: r.meta.last_row_id });
  }
  if ((m = path.match(/^\/api\/favorites\/(\d+)$/)) && method === 'DELETE') {
    requireUser(user);
    await env.DB.prepare(`DELETE FROM favorites WHERE id=? AND user_id=?`).bind(int(m[1]), user.id).run();
    return json({ ok: true });
  }

  // --- 通關進度 ---
  if (path === '/api/progress' && method === 'GET') {
    const game = oneOf(url.searchParams.get('game') || 'mc', GAMES, '遊戲');
    let done = [], steps = [];
    if (user) {
      const r = await env.DB.prepare(`SELECT stage FROM progress WHERE user_id=? AND game=?`).bind(user.id, game).all();
      // 完成的階段記成「night」，階段裡打勾的步驟記成「night#0」
      done = r.results.map((x) => x.stage).filter((x) => !x.includes('#'));
      steps = r.results.map((x) => x.stage).filter((x) => x.includes('#'));
    }
    // 階段名稱依語言翻譯
    const stages = STAGES[game].map((s) => ({ id: s.id, t: tr(lang, s.t), g: tr(lang, s.g), need: s.need.map((x) => tr(lang, x)), q: tr(lang, s.q),
      steps: s.steps.map(([text, min]) => ({ t: tr(lang, text), m: min })), tips: s.tips.map((x) => tr(lang, x)), make: s.make,
      src: s.src.map(([en, enUrl, zh, zhUrl]) => (zh && (lang !== 'en' || !en) ? { t: script(lang, zh.replace(/^Tutorial:/, '')), url: zhUrl } : { t: en.replace(/^Tutorial:/, ''), url: enUrl })) }));
    return json({ stages, done, steps });
  }
  if (path === '/api/progress' && method === 'POST') {
    requireUser(user);
    const game = oneOf(body.game, GAMES, '遊戲');
    const stage = String(body.stage || '');
    const found = STAGES[game].find((s) => s.id === stage);
    if (!found) throw new HttpError(400, '階段不正確');
    if (body.step !== undefined) {
      if (!Number.isInteger(body.step) || !found.steps[body.step]) throw new HttpError(400, '步驟不正確');
      const key = `${stage}#${body.step}`;
      if (body.done) await env.DB.prepare(`INSERT OR IGNORE INTO progress(user_id,game,stage) VALUES(?,?,?)`).bind(user.id, game, key).run();
      else await env.DB.prepare(`DELETE FROM progress WHERE user_id=? AND game=? AND stage=?`).bind(user.id, game, key).run();
      return json({ ok: true });
    }
    // 取消完成時，這個階段打勾的步驟也一起清掉，重新開始
    if (!body.done) await env.DB.prepare(`DELETE FROM progress WHERE user_id=? AND game=? AND stage LIKE ?`).bind(user.id, game, stage + '#%').run();
    if (body.done) await env.DB.prepare(`INSERT OR IGNORE INTO progress(user_id,game,stage) VALUES(?,?,?)`).bind(user.id, game, stage).run();
    else await env.DB.prepare(`DELETE FROM progress WHERE user_id=? AND game=? AND stage=?`).bind(user.id, game, stage).run();
    return json({ ok: true });
  }

  // --- 論壇 ---
  if (path === '/api/posts' && method === 'GET') return json(await forum.listPosts(env, user, url.searchParams));
  if (path === '/api/posts' && method === 'POST') return json(await forum.createPost(env, requireUser(user), body));
  if ((m = path.match(/^\/api\/posts\/(\d+)$/))) {
    if (method === 'GET') return json(await forum.getPost(env, user, m[1]));
    if (method === 'DELETE') return json(await forum.deletePost(env, requireUser(user), m[1]));
  }
  if ((m = path.match(/^\/api\/posts\/(\d+)\/replies$/)) && method === 'POST') return json(await forum.addReply(env, requireUser(user), m[1], body));
  if ((m = path.match(/^\/api\/posts\/(\d+)\/like$/)) && method === 'POST') return json(await forum.toggleLike(env, requireUser(user), m[1]));
  if ((m = path.match(/^\/api\/posts\/(\d+)\/status$/)) && method === 'POST') { requireAdmin(user); return json(await forum.setBugStatus(env, m[1], body, user)); }
  if ((m = path.match(/^\/api\/posts\/(\d+)\/kb$/)) && method === 'POST') { requireAdmin(user); return json(await forum.addToKb(env, user, m[1], url.origin)); }
  if ((m = path.match(/^\/api\/admin\/flags\/(\d+)$/)) && method === 'POST') { requireAdmin(user); return json(await forum.resolveFlag(env, user, m[1], body)); }
  if ((m = path.match(/^\/api\/replies\/(\d+)$/)) && method === 'DELETE') return json(await forum.deleteReply(env, requireUser(user), m[1]));

  // --- 管理 ---
  if (path === '/api/admin' && method === 'GET') {
    requireAdmin(user);
    return json({ ...(await forum.adminOverview(env)), kb: await kbStatus(env) });
  }
  if (path === '/api/admin/import' && method === 'POST') {
    requireAdmin(user);
    const r = await importStep(env, url.origin);
    if (r.message) r.message = tr(lang, r.message);
    return json(r);
  }
  if (path === '/api/admin/ai-check' && method === 'GET') {
    requireAdmin(user);
    return json(await aiCheck(env));
  }
  if (path === '/api/admin/ask-test' && method === 'GET') {
    // 管理員測試用：可以指定回答用的模型，看用量
    requireAdmin(user);
    const t = Date.now();
    const r = await ask({ ...env, DAILY_AI_LIMIT_PER_USER: '9999', DAILY_AI_LIMIT_TOTAL: '99999' }, user,
      { game: url.searchParams.get('game') || 'mc', question: url.searchParams.get('q') || '' },
      { answerModel: url.searchParams.get('model') || undefined });
    return json({ ms: Date.now() - t, ...r });
  }
  if (path === '/api/status' && method === 'GET') return json({ kb: await kbStatus(env) });

  throw new HttpError(404, '找不到這個功能');
}

const safeParse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, ctx);
      } catch (e) {
        const lang = langOf(request);
        if (e instanceof HttpError) return json({ error: tr(lang, e.key || e.message, e.params) }, e.status);
        console.error(e && e.stack || e);
        return json({ error: tr(lang, '伺服器出了點問題，請稍後再試') }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },

  // 每分鐘自動檢查有沒有新的 wiki 資料要匯入
  async scheduled(event, env, ctx) {
    await ensureSchema(env.DB);
    const origin = env.SITE_ORIGIN || 'https://haocha.local';
    // 台灣時間早上 8 點到下午 2 點（UTC 0–5 點）不匯入，把剛重置的每日額度留給使用者
    if (new Date(event.scheduledTime || Date.now()).getUTCHours() < 6) return;
    await importStep(env, origin); // 免費方案每次呼叫的運算時間有限，一次做一小步
  },
};
