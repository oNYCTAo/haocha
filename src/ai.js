// AI 問答：先找出要查的 wiki 頁面，再只根據找到的段落回答。
import { GAMES, HttpError, today } from './util.js';
import { glossaryHits, searchKb } from './kb.js';
import { GLOSSARY } from './glossary.js';

const MAX_SOURCE_CHARS = 1400;
const MAX_TOTAL_CHARS = 5000;

function models(env) {
  return String(env.AI_MODELS || '@cf/meta/llama-4-scout-17b-16e-instruct').split(',').map((s) => s.trim()).filter(Boolean);
}

function textOf(res) {
  if (res == null) return '';
  if (typeof res === 'string') return res;
  if (typeof res.response === 'string') return res.response;
  if (res.response && typeof res.response === 'object') return JSON.stringify(res.response);
  const c = res.choices && res.choices[0] && res.choices[0].message && res.choices[0].message.content;
  if (typeof c === 'string') return c;
  return '';
}

export function parseJsonLoose(s) {
  if (!s) return null;
  s = String(s).replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/g, '').trim();
  try { return JSON.parse(s); } catch { /* 往下找 */ }
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a >= 0 && b > a) {
    try { return JSON.parse(s.slice(a, b + 1)); } catch { /* 放棄 */ }
  }
  return null;
}

// 管理員用：逐一測試模型能不能用、回傳長什麼樣子
export async function aiCheck(env) {
  const extra = ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/meta/llama-3.1-8b-instruct-fp8', '@cf/openai/gpt-oss-20b', '@cf/qwen/qwen3-30b-a3b-fp8', '@cf/zai-org/glm-4.7-flash', '@cf/google/gemma-4-26b-a4b-it'];
  const list = [...new Set([...models(env), ...extra])];
  const out = [];
  for (const m of list) {
    const t = Date.now();
    try {
      const res = await env.AI.run(m, { messages: [
        { role: 'system', content: 'Reply with JSON only.' },
        { role: 'user', content: '把「烹飪鍋」翻成英文，回覆 {"en": "..."}' },
      ], max_tokens: 300, temperature: 0.2 });
      out.push({ model: m, ms: Date.now() - t, type: typeof res, keys: res && typeof res === 'object' ? Object.keys(res) : [], text: textOf(res).slice(0, 200), raw: JSON.stringify(res).slice(0, 400) });
    } catch (e) {
      out.push({ model: m, ms: Date.now() - t, error: String(e && e.message || e).slice(0, 300) });
    }
  }
  return { models: out };
}

// 依序試每個模型，某個不能用就換下一個
async function runModel(env, messages, maxTokens, only) {
  if (env.MOCK_AI === '1') return mockAi(messages);
  let lastErr = null;
  for (const m of only ? [only] : models(env)) {
    try {
      // 會先「思考」的模型需要更多字數額度，不然還沒回答就被截斷
      const reasoning = /gemma-4|glm|gpt-oss|qwen3/.test(m);
      // 某個模型太慢（超過 20 秒）就換下一個
      const res = await Promise.race([
        env.AI.run(m, { messages, max_tokens: reasoning ? maxTokens * 3 : maxTokens, temperature: 0.2 }),
        new Promise((_, rej) => setTimeout(() => rej(new Error(`${m} 超過 20 秒沒回應`)), 20000)),
      ]);
      const t = textOf(res);
      if (t) return { text: t, model: m, usage: res && res.usage };
      lastErr = new Error(`${m} 沒有回答內容`);
    } catch (e) {
      console.error('AI error', m, e && e.message);
      lastErr = e;
    }
  }
  throw lastErr || new Error('AI 沒有回應');
}

const KEYWORD_PROMPT = (game) => `You help search the English ${game === 'mc' ? 'Minecraft Wiki (minecraft.wiki)' : "Don't Starve Wiki (dontstarve.wiki.gg), which covers Don't Starve Together"}.
The user writes in Chinese. Work out what they are asking about and reply with JSON only:
{"on_topic": true|false, "pages": ["exact English wiki page titles, most relevant first, max 3"], "keywords": ["English search words, max 5"]}
on_topic is false only if the question has nothing to do with this game.
Use official English names (e.g. 烹飪鍋 -> "Crock Pot", 工作台 -> "Crafting Table", 鹿角怪 -> "Deerclops", 地獄 -> "The Nether").`;

const ANSWER_PROMPT = (game) => `你是「好查攻略」App 的 ${GAMES[game]} 攻略助理。
規則：
1. 只能根據下面 <資料> 裡的 wiki 內容回答，不可以用自己的記憶補充或猜測。
2. 只回答使用者問的那件事，不要額外介紹其他不相關的東西。
3. 用繁體中文（台灣用語）。物品、生物名稱第一次出現時，在中文後面用括號附上英文原名。有提供中文譯名時一定要照著用。
4. 材料要寫出數量；合成表（Recipe grid）要說明怎麼擺。
5. 資料不夠回答時，found 設為 false，summary 寫「平台資料裡沒有找到這個問題的答案」。
6. 如果資料提到這個內容在不同版本有差異（例如舊版本做法、改版前後），寫在 version_note；沒有就留空字串。
只輸出 JSON，不要有其他文字：
{"found": true|false, "summary": "一句話直接回答", "steps": ["步驟或重點，最多 6 點"], "sources": [用到的資料編號], "version_note": ""}`;

// 資料裡出現的英文名稱，附上常用中文譯名，讓 AI 翻譯一致
function nameHints(game, text) {
  const seen = new Map();
  for (const [zh, en] of GLOSSARY[game] || []) {
    if (seen.has(en)) continue;
    const re = new RegExp('\\b' + en.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\b', 'i');
    if (re.test(text)) seen.set(en, zh);
    if (seen.size >= 30) break;
  }
  return [...seen].map(([en, zh]) => `${en}=${zh}`).join('、');
}

function historyMessages(history) {
  const out = [];
  for (const h of (Array.isArray(history) ? history : []).slice(-2)) {
    if (h && typeof h.q === 'string' && typeof h.a === 'string') {
      out.push({ role: 'user', content: h.q.slice(0, 300) });
      out.push({ role: 'assistant', content: h.a.slice(0, 600) });
    }
  }
  return out;
}

async function checkQuota(env, user) {
  const day = today();
  const perUser = Number(env.DAILY_AI_LIMIT_PER_USER || 40);
  const total = Number(env.DAILY_AI_LIMIT_TOTAL || 600);
  const mine = await env.DB.prepare(`SELECT ai_count FROM usage WHERE day=? AND user_id=?`).bind(day, user.id).first();
  if (mine && mine.ai_count >= perUser) return { ok: false, reason: `你今天的 AI 提問次數（${perUser} 次）用完了，先用一般搜尋幫你找。` };
  const all = await env.DB.prepare(`SELECT SUM(ai_count) AS n FROM usage WHERE day=?`).bind(day).first();
  if (all && all.n >= total) return { ok: false, reason: '今天全站的 AI 額度用完了，先用一般搜尋幫你找。' };
  return { ok: true };
}

async function countUse(env, user) {
  await env.DB.prepare(
    `INSERT INTO usage(day,user_id,ai_count) VALUES(?,?,1) ON CONFLICT(day,user_id) DO UPDATE SET ai_count=ai_count+1`
  ).bind(today(), user.id).run();
}

function sourceList(chunks) {
  return chunks.map((c, i) => ({
    n: i + 1, page: c.page, heading: c.heading, url: c.url, revid: c.revid, fetched: c.fetched,
  }));
}

function dedupeSources(list) {
  const seen = new Set();
  return list.filter((s) => { const k = s.page + '|' + s.heading; if (seen.has(k)) return false; seen.add(k); return true; });
}

function fallbackAnswer(game, chunks, reason) {
  if (!chunks.length) {
    return {
      mode: 'search', found: false,
      summary: '平台資料裡沒有找到這個問題的答案。',
      steps: [], version_note: '', notice: reason, sources: [],
    };
  }
  return {
    mode: 'search', found: true,
    summary: '以下是 wiki 裡最相關的段落（英文原文）。',
    steps: [], version_note: '', notice: reason,
    excerpts: chunks.slice(0, 3).map((c, i) => ({ n: i + 1, page: c.page, heading: c.heading, text: c.body.slice(0, 500) })),
    sources: sourceList(chunks.slice(0, 3)),
  };
}

export async function ask(env, user, body, opts = {}) {
  const game = body.game;
  if (!GAMES[game]) throw new HttpError(400, '遊戲不正確');
  const q = typeof body.question === 'string' ? body.question.trim() : '';
  if (!q) throw new HttpError(400, '請輸入問題');
  if (q.length > 300) throw new HttpError(400, '問題最多 300 個字');
  const hist = historyMessages(body.history);

  const glossary = glossaryHits(game, q);
  const quota = await checkQuota(env, user);

  if (!quota.ok) {
    const chunks = await searchKb(env, game, { pages: glossary, keywords: [] });
    return fallbackAnswer(game, chunks, quota.reason);
  }

  await countUse(env, user);
  const usage = [];
  const timing = {};
  let t0 = Date.now();
  let plan = { on_topic: true, pages: [], keywords: [] };
  try {
    const r = await runModel(env, [
      { role: 'system', content: KEYWORD_PROMPT(game) },
      ...hist.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: q },
    ], 200);
    usage.push(r.usage);
    timing.keywords = Date.now() - t0; t0 = Date.now();
    const p = parseJsonLoose(r.text);
    if (p) plan = { on_topic: p.on_topic !== false, pages: arr(p.pages), keywords: arr(p.keywords) };
  } catch (e) {
    const chunks = await searchKb(env, game, { pages: glossary, keywords: [] });
    return fallbackAnswer(game, chunks, 'AI 暫時沒有回應，先用一般搜尋幫你找。');
  }

  if (!plan.on_topic && !glossary.length) {
    return {
      mode: 'ai', found: false, off_topic: true,
      summary: `這個問題好像跟${GAMES[game]}無關，我只能回答遊戲攻略喔。`,
      steps: [], version_note: '', sources: [],
    };
  }

  const pages = uniq([...glossary, ...plan.pages]);
  const chunks = await searchKb(env, game, { pages, keywords: plan.keywords });
  timing.search = Date.now() - t0; t0 = Date.now();
  if (!chunks.length) return { ...fallbackAnswer(game, [], ''), mode: 'ai' };

  let total = 0;
  const used = [];
  for (const c of chunks) {
    const body = c.body.slice(0, MAX_SOURCE_CHARS);
    if (total + body.length > MAX_TOTAL_CHARS && used.length) break;
    used.push({ ...c, body });
    total += body.length;
  }
  const data = used.map((c, i) => `[${i + 1}] ${c.page}${c.heading ? ' > ' + c.heading : ''}\n${c.body}`).join('\n\n');
  const hints = nameHints(game, data);

  let out, model = '';
  try {
    const r = await runModel(env, [
      { role: 'system', content: ANSWER_PROMPT(game) },
      ...hist,
      { role: 'user', content: `<資料>\n${data}\n</資料>\n${hints ? `\n中文譯名（請照這個翻）：${hints}\n` : ''}\n問題：${q}` },
    ], 700, opts.answerModel);
    usage.push(r.usage);
    timing.answer = Date.now() - t0;
    model = r.model;
    out = parseJsonLoose(r.text);
    if (!out) out = { found: true, summary: cleanText(r.text).slice(0, 800), steps: [], sources: [], version_note: '' };
  } catch (e) {
    return fallbackAnswer(game, used, 'AI 暫時沒有回應，先用一般搜尋幫你找。');
  }

  const all = sourceList(used);
  const nums = arr(out.sources).map(Number).filter((n) => n >= 1 && n <= all.length);
  const found = out.found !== false;
  return {
    mode: 'ai',
    found,
    summary: String(out.summary || '').slice(0, 600),
    steps: arr(out.steps).map((s) => String(s).replace(/^\s*(\d+|[一二三四五六七八九十]+)\s*[.、．)）]\s*/, '').slice(0, 400)).filter(Boolean).slice(0, 8),
    version_note: String(out.version_note || '').slice(0, 400),
    sources: found ? dedupeSources(nums.length ? all.filter((s) => nums.includes(s.n)) : all.slice(0, 2)) : [],
    meta: { model, usage, timing, plan: { pages, keywords: plan.keywords } },
  };
}

const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' || typeof x === 'number') : []);
const uniq = (a) => [...new Map(a.map((x) => [String(x).toLowerCase(), x])).values()];
const cleanText = (s) => String(s).replace(/<think>[\s\S]*?<\/think>/g, '').trim();

// 本機測試用的假 AI
function mockAi(messages) {
  const sys = messages[0].content;
  const user = messages[messages.length - 1].content;
  if (sys.startsWith('You help search')) {
    if (/天氣|股票|作業/.test(user)) return { text: '{"on_topic": false, "pages": [], "keywords": []}', model: 'mock' };
    return { text: '{"on_topic": true, "pages": [], "keywords": ["crafting"]}', model: 'mock' };
  }
  const hasData = /\[1\]/.test(user);
  return {
    text: hasData
      ? '```json\n{"found": true, "summary": "測試回答：用 4 塊木板就能做。", "steps": ["把原木做成木板", "2×2 放滿木板"], "sources": [1], "version_note": ""}\n```'
      : '{"found": false, "summary": "平台資料裡沒有找到這個問題的答案", "steps": [], "sources": [], "version_note": ""}',
    model: 'mock',
  };
}
