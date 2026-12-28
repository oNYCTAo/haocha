// AI 問答：先找出要查的 wiki 頁面（有截圖就先看圖），再只根據找到的段落回答。
// 回答會一個字一個字串流回去（Server-Sent Events）。
import { GAMES, HttpError, today } from './util.js';
import { glossaryHits, searchKb, sourceKind } from './kb.js';
import { GLOSSARY } from './glossary.js';
import { STAGES } from './routes.js';
import PAGES from '../scripts/pages.json';
import { normLang, script, toTraditional, tr } from './i18n.js';

const MAX_SOURCE_CHARS = 1400;
const MAX_TOTAL_CHARS = 5000;
const MAX_IMAGE_CHARS = 1_600_000; // data URL 長度上限（約 1.2 MB 圖片）
const TIMEOUT_MS = 20000;

function models(env) {
  return String(env.AI_MODELS || '@cf/openai/gpt-oss-20b').split(',').map((s) => s.trim()).filter(Boolean);
}
const visionModel = (env) => env.VISION_MODEL || '@cf/meta/llama-4-scout-17b-16e-instruct';
const isReasoning = (m) => /gemma-4|glm|gpt-oss|qwen3/.test(m);
const CACHE_DAYS = 3;

// 推理模型可以設定「想多久」。實測 low 太容易回「找不到」，所以預設不設定（用模型預設值）；
// 要省額度可以在 wrangler.jsonc 設 REASONING_EFFORT
function modelOptions(env, m, messages, maxTokens) {
  const opt = { messages, max_tokens: maxTokens, temperature: 0.2 };
  if (isReasoning(m)) {
    const effort = env.REASONING_EFFORT || '';
    opt.max_tokens = maxTokens * (effort === 'low' ? 2 : 3);
    if (effort && /gpt-oss/.test(m)) opt.reasoning = { effort };
  }
  return opt;
}

// Cloudflare 每天的免費 AI 額度用完時，各個模型都會失敗，不用再一個個試
const isAiQuotaError = (e) => /4006|neurons|daily free allocation|quota/i.test(String(e && e.message));
class AiQuotaError extends Error {}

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

const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);

// 依序試每個模型，某個不能用或太慢就換下一個
async function runModel(env, messages, maxTokens, only) {
  if (env.MOCK_AI === '1') return mockAi(messages);
  let lastErr = null;
  for (const m of only ? [only] : models(env)) {
    try {
      const res = await withTimeout(env.AI.run(m, modelOptions(env, m, messages, maxTokens)), TIMEOUT_MS, `${m} 超過 20 秒沒回應`);
      const t = textOf(res);
      if (t) return { text: t, model: m, usage: res && res.usage };
      lastErr = new Error(`${m} 沒有回答內容`);
    } catch (e) {
      console.error('AI error', m, e && e.message);
      if (isAiQuotaError(e)) throw new AiQuotaError(e.message);
      lastErr = e;
    }
  }
  throw lastErr || new Error('AI 沒有回應');
}

// ---------- 提示詞 ----------

const AI_GAME = {
  mc: { name: 'Minecraft', wiki: 'Minecraft Wiki (minecraft.wiki)' },
  dst: { name: "Don't Starve Together", wiki: "Don't Starve Wiki (dontstarve.wiki.gg), which covers Don't Starve Together" },
  ter: { name: 'Terraria', wiki: 'Terraria Wiki (terraria.wiki.gg)' },
  sdv: { name: 'Stardew Valley', wiki: 'Stardew Valley Wiki (stardewvalleywiki.com)' },
};
const KEYWORD_PROMPT = (game) => `You help search the English ${AI_GAME[game].wiki}.
The user writes in Chinese or English. Work out what they are asking about and reply with JSON only:
{"on_topic": true|false, "pages": ["exact English wiki page titles, most relevant first, max 3"], "keywords": ["English search words, max 5"]}
on_topic is false only if the question has nothing to do with this game.
Use official English names (e.g. 烹飪鍋 -> "Crock Pot", 工作台 -> "Crafting Table", 鹿角怪 -> "Deerclops", 地獄 -> "The Nether", 克蘇魯之眼 -> "Eye of Cthulhu", 防風草 -> "Parsnip").`;

const SEEN_LANG = { 'zh-Hant': '用繁體中文一句話描述畫面裡的重點東西', 'zh-Hans': '用简体中文一句话描述画面里的重点东西', en: 'one short English sentence describing the key thing in the picture' };
// 截圖辨識時給 AI 一份「這個 App 收錄的名稱」，讓它從裡面挑，不要自己亂猜名字
const NAME_LIST = {};
function nameList(game) {
  if (!NAME_LIST[game]) {
    const zh = new Map();
    for (const [cn, en] of GLOSSARY[game] || []) if (!zh.has(en)) zh.set(en, cn);
    const names = [...new Set([...(PAGES[game] && PAGES[game].pages || []), ...zh.keys()])];
    NAME_LIST[game] = names.map((en) => (zh.has(en) ? `${en} (${zh.get(en)})` : en)).join('; ');
  }
  return NAME_LIST[game];
}
const VISION_PROMPT = (game, lang) => `This is a screenshot from ${AI_GAME[game].name}.
Look carefully at the picture: shapes, colours, icons, the item in the player's hand or the hotbar slot that is selected, any text or tooltip on screen.
Identify the main item, block, mob, character or structure the player is asking about.
Known names in this app (pick from this list whenever one fits; Chinese names in brackets):
${nameList(game)}
Reply with JSON only:
{"on_topic": true|false, "seen": "${SEEN_LANG[lang]}, naming the thing", "pages": ["English page titles from the list above, best guess first, max 3"], "keywords": ["English search words, max 5"]}
If you are not sure, still give your best guesses in pages, most likely first.
on_topic is false only if the image is clearly not from this game.`;

const LANG_RULE = {
  'zh-Hant': '3. 全部用繁體中文（台灣用語）回答，不可以出現簡體字。物品、生物名稱第一次出現時，在中文後面用括號附上英文原名。有提供中文譯名時一定要照著用。',
  'zh-Hans': '3. 全部用简体中文回答，不可以出现繁体字。物品、生物名称第一次出现时，在中文后面用括号附上英文原名。有提供中文译名时一定要照着用（转成简体）。',
  en: '3. Answer entirely in English, using the official English names from the wiki. Even if the data or the question is in Chinese, write the answer in English. The field labels below (摘要, 時間, 版本, 進度, 出處) must stay exactly as written; only the content after each label is in English. If the data is not enough, output only 找不到.',
};
const ANSWER_PROMPT = (game, lang) => `你是「好查攻略」App 的 ${GAMES[game]} 攻略助理。
規則：
1. 只能根據 <資料> 裡的內容回答，不可以用自己的記憶補充或猜測。資料可能來自英文 wiki、中文 wiki、官方更新公告或玩家提供；版本差異以官方更新公告為準，中文名稱優先照中文 wiki 的寫法。
2. 只回答使用者問的那件事，不要額外介紹其他不相關的東西。
${LANG_RULE[lang]}
4. 材料要寫出數量；合成表（Recipe grid）要說明怎麼擺。
5. 資料不夠回答這個問題時，整個回答只輸出三個字：找不到
回答格式（每個欄位一行，不要用 JSON，不要用 Markdown 粗體或標題）：
摘要：一句話直接回答
- 步驟或重點，每點一行，用「- 」開頭，最多 6 點
時間：估計玩家在遊戲裡做到這件事大約要花多少時間，例如「約 10–20 分鐘」；不適用就寫「無」
版本：資料提到的版本差異或舊版做法；沒有就寫「無」
進度：只有在有提供玩家進度、而且跟這個問題有關時，寫一句提醒；否則寫「無」
出處：用到的資料編號，例如 1,3`;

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

// ---------- 解析回答 ----------

const NONE = /^(無|没有|沒有|none|n\/a|-|—)?[。.]?$/i;

export function parseAnswerText(text) {
  const t = String(text || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/\*\*/g, '').trim();
  if (!t || /^找不到[。.]?$/.test(t)) return { found: false, summary: '', steps: [], time: '', version_note: '', progress_note: '', nums: [] };
  const out = { found: true, summary: '', steps: [], time: '', version_note: '', progress_note: '', nums: [] };
  const extra = [];
  for (let line of t.split('\n')) {
    line = line.trim();
    if (!line) continue;
    let m;
    if ((m = line.match(/^(?:摘要|summary)[:：]\s*(.*)$/i))) out.summary = m[1];
    else if ((m = line.match(/^(?:時間|time)[:：]\s*(.*)$/i))) out.time = NONE.test(m[1].trim()) ? '' : m[1];
    else if ((m = line.match(/^(?:版本|version)[:：]\s*(.*)$/i))) out.version_note = NONE.test(m[1].trim()) ? '' : m[1];
    else if ((m = line.match(/^(?:進度|progress)[:：]\s*(.*)$/i))) out.progress_note = NONE.test(m[1].trim()) ? '' : m[1];
    else if ((m = line.match(/^(?:出處|sources?)[:：]\s*(.*)$/i))) out.nums = (m[1].match(/\d+/g) || []).map(Number);
    else if ((m = line.match(/^(?:[-•*]|\d+[.、)])\s*(.+)$/))) out.steps.push(m[1]);
    else extra.push(line);
  }
  if (!out.summary) out.summary = extra.shift() || out.steps.shift() || '';
  if (/^找不到/.test(out.summary) && !out.steps.length) out.found = false;
  out.steps = out.steps.slice(0, 8).map((s) => s.slice(0, 400));
  out.summary = out.summary.slice(0, 600);
  return out;
}

// ---------- 用量 ----------

export async function quotaLeft(env, user) {
  if (!user) return null;
  if (user.role === 'admin') return { left: null, limit: null };
  const perUser = Number(env.DAILY_AI_LIMIT_PER_USER || 30);
  const mine = await env.DB.prepare(`SELECT ai_count FROM usage WHERE day=? AND user_id=?`).bind(today(), user.id).first();
  return { left: Math.max(0, perUser - (mine ? mine.ai_count : 0)), limit: perUser };
}

async function checkQuota(env, user, lang) {
  const day = today();
  const perUser = Number(env.DAILY_AI_LIMIT_PER_USER || 30);
  const total = Number(env.DAILY_AI_LIMIT_TOTAL || 600);
  const mine = await env.DB.prepare(`SELECT ai_count FROM usage WHERE day=? AND user_id=?`).bind(day, user.id).first();
  // 管理員要測試，不限次數（全站上限照算）
  if (user.role !== 'admin' && mine && mine.ai_count >= perUser) return { ok: false, reason: tr(lang, '你今天的 AI 提問次數（{n} 次）用完了，先用一般搜尋幫你找。', { n: perUser }) };
  const all = await env.DB.prepare(`SELECT SUM(ai_count) AS n FROM usage WHERE day=?`).bind(day).first();
  if (all && all.n >= total) return { ok: false, reason: tr(lang, '今天全站的 AI 額度用完了，先用一般搜尋幫你找。') };
  return { ok: true };
}

async function countUse(env, user) {
  // 記次數失敗（例如資料庫當天的寫入額度用完）時照樣回答，不要讓提問整個失敗
  try {
    await env.DB.prepare(
      `INSERT INTO usage(day,user_id,ai_count) VALUES(?,?,1) ON CONFLICT(day,user_id) DO UPDATE SET ai_count=ai_count+1`
    ).bind(today(), user.id).run();
  } catch (e) { console.error('count use', e && e.message); }
}

// 每個來源的名稱和授權
const SOURCES = [
  [/^https:\/\/zh\.minecraft\.wiki\//, '中文 Minecraft Wiki', 'CC BY-NC-SA 3.0'],
  [/^https:\/\/minecraft\.wiki\//, 'Minecraft Wiki', 'CC BY-NC-SA 3.0'],
  [/^https:\/\/dontstarve\.wiki\.gg\/zh\//, '饑荒中文 Wiki', 'CC BY-SA 4.0'],
  [/^https:\/\/dontstarve\.wiki\.gg\//, "Don't Starve Wiki", 'CC BY-SA 4.0'],
  [/^https:\/\/(feedback|www)\.minecraft\.net\//, 'Minecraft 官方更新日誌', '官方公告'],
  [/^https:\/\/terraria\.wiki\.gg\/zh\//, '泰拉瑞亞中文 Wiki', 'CC BY-NC-SA 4.0'],
  [/^https:\/\/terraria\.wiki\.gg\//, 'Terraria Wiki', 'CC BY-NC-SA 4.0'],
  [/^https:\/\/zh\.stardewvalleywiki\.com\//, '星露谷物語中文 Wiki', 'CC BY-NC-SA'],
  [/^https:\/\/(www\.)?stardewvalleywiki\.com\//, 'Stardew Valley Wiki', 'CC BY-NC-SA'],
  [/^https:\/\/(store\.steampowered|steamcommunity)\.com\//, '官方更新公告（Steam）', '官方公告'],
];
function sourceName(url, kind) {
  if (kind === 'community') return ['好查攻略玩家', '玩家提供'];
  for (const [re, name, lic] of SOURCES) if (re.test(url || '')) return [name, lic];
  return ['', ''];
}

function sourceList(chunks, lang) {
  return chunks.map((c, i) => {
    const kind = sourceKind(c.revid);
    const [source, license] = sourceName(c.url, kind);
    return {
      n: i + 1, page: c.page, heading: kind === 'en' ? c.heading : script(lang, c.heading), url: c.url, fetched: c.fetched,
      kind, source, license, community: kind === 'community',
    };
  });
}

function dedupeSources(list) {
  const seen = new Set();
  return list.filter((s) => { const k = s.page + '|' + s.heading; if (seen.has(k)) return false; seen.add(k); return true; });
}

function fallbackAnswer(chunks, reason, plan, lang) {
  if (!chunks.length) {
    return { mode: 'search', found: false, summary: tr(lang, '平台資料裡沒有找到這個問題的答案。'), steps: [], notice: reason, sources: [], plan };
  }
  return {
    mode: 'search', found: true,
    summary: tr(lang, '以下是資料庫裡最相關的段落。'),
    steps: [], notice: reason, plan,
    // 官方公告有著作權，一般搜尋只給連結，不顯示原文
    excerpts: chunks.slice(0, 3).filter((c) => sourceKind(c.revid) !== 'official').map((c, i) => {
      const en = sourceKind(c.revid) === 'en';
      return { n: i + 1, page: en ? c.page : '', heading: en ? c.heading : script(lang, c.heading), text: en ? c.body.slice(0, 500) : script(lang, c.body.slice(0, 500)) };
    }),
    sources: dedupeSources(sourceList(chunks.slice(0, 3), lang)),
  };
}

async function progressText(env, user, game) {
  const r = await env.DB.prepare(`SELECT stage FROM progress WHERE user_id=? AND game=?`).bind(user.id, game).all();
  const done = new Set(r.results.map((x) => x.stage));
  const st = STAGES[game];
  const doneNames = st.filter((s) => done.has(s.id)).map((s) => s.t);
  if (!doneNames.length) return '';
  const next = st.find((s) => !done.has(s.id));
  return `已完成：${doneNames.join('、')}；${next ? `下一階段：${next.t}（${next.g}，需要 ${next.need.join('、')}）` : '已經全部完成'}`;
}

// 從問題看出想知道哪一類資訊，對應到 wiki 段落常用的英文字
const INTENTS = [
  [/怎麼做|怎么做|怎樣做|合成|製作|制作|做法|配方|需要什麼材料|craft|recipe|how (?:do i|to) (?:make|build)/i, ['crafting', 'recipe', 'ingredients']],
  [/哪裡|哪里|在哪|哪一層|怎麼拿|怎麼取得|取得|獲得|获得|找到|怎麼找|where|obtain|find|get/i, ['obtaining', 'location', 'spawn', 'found', 'generation']],
  [/怎麼打|怎么打|打敗|擊敗|击败|打倒|打贏|beat|kill|defeat|fight/i, ['attack', 'health', 'strategy', 'behavior', 'damage']],
  [/用途|怎麼用|怎么用|有什麼用|拿來做|use|usage/i, ['usage']],
];
function intentWords(q) {
  const out = [];
  for (const [re, words] of INTENTS) if (re.test(q)) out.push(...words);
  return [...new Set(out)].slice(0, 6);
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// 「工作台怎麼做？」和「工作台 怎麼做」算同一題
const normQuestion = (q) => toTraditional(q).toLowerCase().replace(/[\s?？!！。,，、.~～]+/g, '');

// 每個 AI 回答都存起來：可以分享、也當快取
async function saveAnswer(env, prep, answer) {
  try {
    const { meta, ...pub } = answer;
    const r = await env.DB.prepare(`INSERT INTO answers(key,user_id,game,lang,question,answer,found,created_at) VALUES(?,?,?,?,?,?,?,?)`)
      .bind(answer.found ? prep.cacheKey : null, prep.user.id, prep.game, prep.lang, prep.q.slice(0, 300), JSON.stringify(pub), answer.found ? 1 : 0, Date.now()).run();
    return r.meta && r.meta.last_row_id;
  } catch (e) {
    console.error('save answer', e && e.message);
    return null;
  }
}

// 分享出去的回答（只有被分享過的才看得到）
export async function getSharedAnswer(env, id) {
  const r = await env.DB.prepare(`SELECT id, game, lang, question, answer, created_at FROM answers WHERE id=? AND shared=1`).bind(id).first();
  if (!r) throw new HttpError(404, '找不到這個分享，可能已經被刪除');
  return { id: r.id, game: r.game, lang: r.lang, question: r.question, answer: JSON.parse(r.answer), created_at: r.created_at };
}

export async function shareAnswer(env, user, id) {
  const r = await env.DB.prepare(`SELECT id FROM answers WHERE id=? AND found=1`).bind(id).first();
  if (!r) throw new HttpError(404, '找不到這個回答');
  await env.DB.prepare(`UPDATE answers SET shared=1 WHERE id=?`).bind(id).run();
  return { id };
}

function checkImage(img) {
  if (img == null || img === '') return null;
  if (typeof img !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img)) throw new HttpError(400, '圖片格式不正確，請用 JPG 或 PNG');
  if (img.length > MAX_IMAGE_CHARS) throw new HttpError(400, '圖片太大了，請換一張小一點的');
  return img;
}

// 問答前半段：檢查、找頁面、搜尋。回傳 { done: 結果 } 或 { messages, sources, ... }
async function prepare(env, user, body) {
  const game = body.game;
  const lang = normLang(body.lang);
  if (!GAMES[game]) throw new HttpError(400, '遊戲不正確');
  const image = checkImage(body.image);
  let q = typeof body.question === 'string' ? body.question.trim() : '';
  if (!q && image) q = tr(lang, '這是什麼？要怎麼取得或使用？');
  if (!q) throw new HttpError(400, '請輸入問題');
  if (q.length > 300) throw new HttpError(400, '問題最多 300 個字');
  const hist = historyMessages(body.history);
  // 詞彙表是繁體，簡體的問題先轉成繁體再查
  const glossary = glossaryHits(game, lang === 'en' ? q : toTraditional(q));
  const usage = [];
  const timing = {};
  let t0 = Date.now();

  // 同樣的問題最近有人問過（同遊戲、同語言、同進度、資料沒更新），直接用之前的答案，不花 AI 額度
  const prog = await progressText(env, user, game);
  let cacheKey = null;
  if (!image && !hist.length) {
    const kbv = await env.DB.prepare(`SELECT value FROM meta WHERE key='kb_version'`).first();
    cacheKey = await sha256(`${game}|${lang}|${normQuestion(q)}|${prog}|${kbv ? kbv.value : ''}`);
    const hit = await env.DB.prepare(`SELECT id, answer FROM answers WHERE key=? AND found=1 AND created_at>? ORDER BY id DESC LIMIT 1`)
      .bind(cacheKey, Date.now() - CACHE_DAYS * 86400000).first();
    if (hit) {
      try { return { done: { ...JSON.parse(hit.answer), cached: true, answer_id: hit.id } }; } catch { /* 壞掉就重問 */ }
    }
  }

  const quota = await checkQuota(env, user, lang);
  if (!quota.ok) {
    if (image) return { done: { mode: 'search', found: false, summary: quota.reason, steps: [], sources: [] } };
    const chunks = await searchKb(env, game, { pages: glossary, keywords: [] });
    return { done: fallbackAnswer(chunks, quota.reason, { pages: glossary, keywords: [] }, lang) };
  }
  await countUse(env, user);

  let plan = { on_topic: true, pages: [], keywords: [], seen: '' };
  // 詞彙表已經認出要查的頁面時，不用再請 AI 找關鍵字（省一次 AI 呼叫）
  const skipPlan = !image && glossary.length > 0 && !hist.length;
  try {
    let r = null;
    if (skipPlan) {
      r = null;
    } else if (image) {
      r = await runModel(env, [
        { role: 'system', content: VISION_PROMPT(game, lang) },
        { role: 'user', content: [{ type: 'text', text: q }, { type: 'image_url', image_url: { url: image } }] },
      ], 250, env.MOCK_AI === '1' ? undefined : visionModel(env));
    } else {
      r = await runModel(env, [
        { role: 'system', content: KEYWORD_PROMPT(game) },
        ...hist,
        { role: 'user', content: q },
      ], 200);
    }
    const p = r ? parseJsonLoose(r.text) : null;
    if (r) usage.push(r.usage);
    if (p) plan = { on_topic: p.on_topic !== false, pages: arr(p.pages).map(String), keywords: arr(p.keywords).map(String), seen: typeof p.seen === 'string' ? script(lang, p.seen.slice(0, 200)) : '' };
  } catch (e) {
    const out = e instanceof AiQuotaError;
    if (image) return { done: { mode: 'ai', found: false, summary: tr(lang, out ? '今天全站的免費 AI 額度用完了，明天早上 8 點會恢復。' : 'AI 暫時看不了圖片，請改用文字描述問問看。'), steps: [], sources: [] } };
    const chunks = await searchKb(env, game, { pages: glossary, keywords: [] });
    return { done: fallbackAnswer(chunks, tr(lang, out ? '今天全站的免費 AI 額度用完了，先用一般搜尋幫你找（明天早上 8 點恢復）。' : 'AI 暫時沒有回應，先用一般搜尋幫你找。'), { pages: glossary, keywords: [] }, lang) };
  }
  timing.keywords = Date.now() - t0; t0 = Date.now();

  if (!plan.on_topic && !glossary.length) {
    return { done: {
      mode: 'ai', found: false, off_topic: true,
      summary: image ? tr(lang, '這張圖看起來不是{game}的畫面，可以換一張試試。', { game: GAMES[game] }) : tr(lang, '這個問題好像跟{game}無關，我只能回答遊戲攻略喔。', { game: GAMES[game] }),
      steps: [], sources: [], seen: plan.seen,
    } };
  }

  const pages = uniq([...glossary, ...plan.pages]).slice(0, 4);
  const intent = intentWords(q);
  const keywords = uniq([...plan.keywords, ...(skipPlan ? intent.slice(0, 2) : [])]).slice(0, 5);
  const chunks = await searchKb(env, game, { pages, keywords, intent });
  timing.search = Date.now() - t0;
  if (!chunks.length) return { done: { ...fallbackAnswer([], '', { pages, keywords }, lang), mode: 'ai', seen: plan.seen } };

  let total = 0;
  const used = [];
  for (const c of chunks) {
    const b = c.body.slice(0, MAX_SOURCE_CHARS);
    if (total + b.length > MAX_TOTAL_CHARS && used.length) break;
    used.push({ ...c, body: b });
    total += b.length;
  }
  const label = { en: '英文 wiki', zh: '中文 wiki', official: '官方更新公告', community: '玩家提供' };
  const data = used.map((c, i) => `[${i + 1}]（${label[sourceKind(c.revid)]}）${c.page}${c.heading ? ' > ' + c.heading : ''}\n${c.body}`).join('\n\n');
  const hints = lang === 'en' ? '' : nameHints(game, data);
  const userMsg = `<資料>\n${data}\n</資料>\n` +
    (hints ? `\n中文譯名（請照這個翻）：${hints}\n` : '') +
    (prog ? `\n玩家目前的通關進度：${prog}\n` : '') +
    (plan.seen ? `\n玩家上傳的截圖內容：${plan.seen}\n` : '') +
    `\n問題：${q}` + (lang === 'en' ? '\n\n(Answer in English.)' : '');
  return {
    game, q, lang, usage, timing, seen: plan.seen, cacheKey, user,
    plan: { pages, keywords },
    sources: sourceList(used, lang),
    messages: [{ role: 'system', content: ANSWER_PROMPT(game, lang) }, ...hist, { role: 'user', content: userMsg }],
  };
}

function finish(prep, text, model) {
  const L = prep.lang;
  const a = parseAnswerText(text);
  // 不管 AI 寫了繁體還是簡體，都轉成使用者選的字體
  for (const k of ['summary', 'time', 'version_note', 'progress_note']) a[k] = script(L, a[k]);
  a.steps = a.steps.map((x) => script(L, x));
  const all = prep.sources;
  const nums = a.nums.filter((n) => n >= 1 && n <= all.length);
  return {
    mode: 'ai',
    found: a.found,
    summary: a.found ? a.summary : tr(L, '平台資料裡沒有找到這個問題的答案。'),
    steps: a.found ? a.steps : [],
    time: a.found ? a.time : '',
    version_note: a.found ? a.version_note : '',
    progress_note: a.found ? a.progress_note : '',
    seen: prep.seen || '',
    sources: a.found ? dedupeSources(nums.length ? all.filter((s) => nums.includes(s.n)) : all.slice(0, 2)) : [],
    plan: prep.plan,
    meta: { model, usage: prep.usage, timing: prep.timing },
  };
}

// 一般（不串流）問答，給測試和管理員工具用
export async function ask(env, user, body, opts = {}) {
  const prep = await prepare(env, user, body);
  if (prep.done) return prep.done;
  try {
    const t0 = Date.now();
    const r = await runModel(env, prep.messages, 700, opts.answerModel);
    prep.usage.push(r.usage);
    prep.timing.answer = Date.now() - t0;
    const a = finish(prep, r.text, r.model);
    a.answer_id = await saveAnswer(env, prep, a);
    return a;
  } catch (e) {
    const msg = e instanceof AiQuotaError ? '今天全站的免費 AI 額度用完了，明天早上 8 點會恢復。' : 'AI 暫時沒有回應，請再試一次。';
    return { mode: 'ai', found: false, summary: tr(prep.lang, msg), steps: [], sources: [], plan: prep.plan };
  }
}

// 串流問答：回傳 text/event-stream
export function askStream(env, user, body, ctx) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  const send = (event, data) => writer.write(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));

  const lang = normLang(body.lang);
  const work = (async () => {
    try {
      await send('status', { text: tr(lang, body.image ? '正在看你的截圖…' : '正在查 wiki 攻略…') });
      const prep = await prepare(env, user, body);
      if (prep.done) { await send('done', prep.done); return; }
      if (prep.seen) await send('status', { text: tr(lang, '看到了：{x}', { x: prep.seen }) });
      await send('sources', { sources: prep.sources });
      let text = '';
      let model = '';
      const t0 = Date.now();
      try {
        ({ text, model } = await streamModel(env, prep.messages, 700, (delta) => send('delta', { text: script(lang, delta) }),
          () => send('status', { text: tr(lang, 'AI 正在整理答案…') })));
      } catch (e) {
        console.error('stream error', e && e.message);
        await send('reset', {});
        let quotaOut = e instanceof AiQuotaError;
        const r = quotaOut ? null : await runModel(env, prep.messages, 700).catch((x) => { quotaOut = x instanceof AiQuotaError; return null; });
        if (!r) { await send('done', { mode: 'ai', found: false, summary: tr(lang, quotaOut ? '今天全站的免費 AI 額度用完了，明天早上 8 點會恢復。' : 'AI 暫時沒有回應，請再試一次。'), steps: [], sources: [] }); return; }
        text = r.text; model = r.model;
        await send('delta', { text: script(lang, text) });
      }
      prep.timing.answer = Date.now() - t0;
      const a = finish(prep, text, model);
      a.answer_id = await saveAnswer(env, prep, a);
      await send('done', a);
    } catch (e) {
      const msg = e instanceof HttpError ? tr(lang, e.key || e.message, e.params) : tr(lang, '伺服器出了點問題，請稍後再試');
      if (!(e instanceof HttpError)) console.error(e && e.stack || e);
      await send('error', { error: msg }).catch(() => {});
    } finally {
      await writer.close().catch(() => {});
    }
  })();
  if (ctx && ctx.waitUntil) ctx.waitUntil(work);
  return new Response(readable, {
    headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' },
  });
}

// 呼叫第一個模型並串流；20 秒內沒有開始回答就丟錯，讓外面改用一般呼叫
async function streamModel(env, messages, maxTokens, onDelta, onThinking) {
  if (env.MOCK_AI === '1') {
    const { text } = mockAi(messages);
    for (let i = 0; i < text.length; i += 6) await onDelta(text.slice(i, i + 6));
    return { text, model: 'mock' };
  }
  const m = models(env)[0];
  let stream;
  try {
    stream = await withTimeout(env.AI.run(m, { ...modelOptions(env, m, messages, maxTokens), stream: true }), TIMEOUT_MS, `${m} 超過 20 秒沒回應`);
  } catch (e) {
    if (isAiQuotaError(e)) throw new AiQuotaError(e.message);
    throw e;
  }
  const reader = stream.getReader();
  const dec = new TextDecoder();
  let buf = '', text = '', thinkingSent = false, gotContent = false;
  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const left = gotContent ? 60000 : Math.max(1000, deadline - Date.now());
    const { done, value } = await withTimeout(reader.read(), left, `${m} 回答太慢`);
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;
      let j;
      try { j = JSON.parse(payload); } catch { continue; }
      const d = j.choices && j.choices[0] && j.choices[0].delta;
      const piece = typeof j.response === 'string' ? j.response : (d && typeof d.content === 'string' ? d.content : '');
      if (piece) { gotContent = true; text += piece; await onDelta(piece); }
      else if (!thinkingSent && d && (d.reasoning || d.reasoning_content)) { thinkingSent = true; await onThinking(); }
    }
  }
  if (!text) throw new Error(`${m} 沒有回答內容`);
  return { text, model: m };
}

// 管理員用：逐一測試模型能不能用（含看圖）
const TEST_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAZ0lEQVR4Xu3RAQkAIAADQTWI/UMZRkxxCH8JNn6evcfP1s/jnw5oFdAqoFVAq4BWAa0CWgW0CmgV0CqgVUCrgFYBrQJaBbQKaBXQKqBVQKuAVgGtAloFtApoFdAqoFVAq4BWAa0C2gUInQGYWlmBJQAAAABJRU5ErkJggg==';
export async function aiCheck(env) {
  const list = [...new Set([...models(env), visionModel(env)])];
  const out = [];
  for (const m of list) {
    const t = Date.now();
    try {
      const res = await withTimeout(env.AI.run(m, { messages: [
        { role: 'system', content: 'Reply with JSON only.' },
        { role: 'user', content: '把「烹飪鍋」翻成英文，回覆 {"en": "..."}' },
      ], max_tokens: 300, temperature: 0.2 }), 30000, 'timeout');
      out.push({ model: m, ms: Date.now() - t, text: textOf(res).slice(0, 200) });
    } catch (e) {
      out.push({ model: m, ms: Date.now() - t, error: String(e && e.message || e).slice(0, 300) });
    }
  }
  const t = Date.now();
  try {
    const res = await withTimeout(env.AI.run(visionModel(env), { messages: [
      { role: 'user', content: [{ type: 'text', text: 'What color is this image? One word.' }, { type: 'image_url', image_url: { url: TEST_PNG } }] },
    ], max_tokens: 50 }), 30000, 'timeout');
    out.push({ model: visionModel(env) + ' (vision)', ms: Date.now() - t, text: textOf(res).slice(0, 200) });
  } catch (e) {
    out.push({ model: visionModel(env) + ' (vision)', ms: Date.now() - t, error: String(e && e.message || e).slice(0, 300) });
  }
  return { models: out };
}

const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' || typeof x === 'number') : []);
const uniq = (a) => [...new Map(a.map((x) => [String(x).toLowerCase(), x])).values()];

// 本機測試用的假 AI
function mockAi(messages) {
  const sys = messages[0].content;
  const last = messages[messages.length - 1].content;
  const user = typeof last === 'string' ? last : last.map((x) => x.text || '').join(' ');
  if (sys.startsWith('You help search') || sys.startsWith('This is a screenshot')) {
    if (/天氣|股票|作業/.test(user)) return { text: '{"on_topic": false, "pages": [], "keywords": []}', model: 'mock' };
    if (/冷門|不存在的東西/.test(user)) return { text: '{"on_topic": true, "pages": ["Nonexistent Thing"], "keywords": ["zzzz"]}', model: 'mock' };
    const seen = sys.startsWith('This is a screenshot') ? (sys.includes('English sentence') ? ', "seen": "a crafting table"' : ', "seen": "一个工作台"') : '';
    return { text: `{"on_topic": true, "pages": [], "keywords": ["crafting"]${seen}}`, model: 'mock' };
  }
  const hasData = /\[1\]/.test(user);
  // 故意混用簡體字，測試會檢查有沒有轉成使用者選的字體
  if (/Answer entirely in English/.test(sys)) {
    return { text: hasData ? 'Summary: Test answer: use 4 planks.\n- Turn logs into planks\n- Fill the 2×2 grid with planks\nTime: about 1 minute\nVersion: none\nProgress: none\nSources: 1' : '找不到', model: 'mock' };
  }
  const prog = /通關進度/.test(user) ? '進度：你已經完成第一天，可以接著準備食物。' : '進度：無';
  return {
    text: hasData
      ? `摘要：测试回答：用 4 块木板就能做。\n- 把原木做成木板\n- 2×2 放满木板\n時間：約 1 分鐘\n版本：無\n${prog}\n出處：1`
      : '找不到',
    model: 'mock',
  };
}
