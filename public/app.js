// 好查攻略 前端（單頁 App）。所有使用者內容都用 textContent 放進畫面，避免被插入程式碼。
// 介面文字都寫成繁體中文，用 t() 換成使用者選的語言（翻譯在 /i18n/）。
import EN from './i18n/en.js';
import HANS from './i18n/zh-Hans.js';
import { RECIPES, countMaterials } from './recipes.js';

const GAMES = { mc: 'Minecraft', dst: '饑荒聯機版', ter: '泰拉瑞亞', sdv: '星露谷物語' };
const GAME_ICON = { mc: '🌲', dst: '🔥', ter: '⛏️', sdv: '🌾' };
const CATEGORIES = { guide: '攻略分享', help: '求助', chat: '心得閒聊', bug: 'Bug 回報' };
const BUG_TYPES = { wrong: '攻略錯誤', outdated: '攻略過期', app: 'App 問題' };
const BUG_STATUS = { open: '待處理', doing: '處理中', fixed: '已修正', rejected: '不處理' };
const GOAL = { mc: '從出生到拿鞘翅', dst: '從出生到挺過第一年', ter: '從出生到打敗月亮領主', sdv: '從第一個春天到薑島' };
const HOT = {
  mc: ['工作台怎麼做？', '鑽石在哪一層最多？', '地獄傳送門怎麼做？', '終界龍怎麼打？', '鞘翅在哪裡拿？'],
  dst: ['烹飪鍋怎麼做？', '理智太低怎麼辦？', '冬天要怎麼保暖？', '鹿角怪怎麼打？', '肉丸要放什麼？'],
  ter: ['第一天要做什麼？', '克蘇魯之眼怎麼打？', '生命水晶在哪裡找？', '血肉牆怎麼召喚？', '翅膀怎麼拿？'],
  sdv: ['春天種什麼最賺錢？', '灑水器怎麼做？', '社區中心的獻祭怎麼完成？', '怎麼釣魚比較容易？', '怎麼跟村民變熟？'],
};
const WIKI = {
  mc: { name: 'Minecraft Wiki', url: 'https://minecraft.wiki/', license: 'CC BY-NC-SA 3.0', zh: '中文 Minecraft Wiki', zhUrl: 'https://zh.minecraft.wiki/', official: 'Minecraft 官方更新日誌' },
  dst: { name: "Don't Starve Wiki", url: 'https://dontstarve.wiki.gg/', license: 'CC BY-SA 4.0', zh: '饑荒中文 Wiki', zhUrl: 'https://dontstarve.wiki.gg/zh/', official: '饑荒聯機版官方更新公告' },
  ter: { name: 'Terraria Wiki', url: 'https://terraria.wiki.gg/', license: 'CC BY-NC-SA 4.0', zh: '泰拉瑞亞中文 Wiki', zhUrl: 'https://terraria.wiki.gg/zh/', official: '泰拉瑞亞官方更新公告' },
  sdv: { name: 'Stardew Valley Wiki', url: 'https://stardewvalleywiki.com/', license: 'CC BY-NC-SA', zh: '星露谷物語中文 Wiki', zhUrl: 'https://zh.stardewvalleywiki.com/', official: '星露谷物語官方更新公告' },
};

function emptyChats() { return Object.fromEntries(Object.keys(GAMES).map((g) => [g, []])); }

const state = {
  game: load('hc-game', 'mc'),
  user: null,
  userLoaded: false,
  chats: emptyChats(),         // 每款遊戲各自的對話
  asking: false,
  pendingBug: null,            // 從回答按「回報錯誤」帶過來的內容
};
if (!GAMES[state.game]) state.game = 'mc';

// ---------- 語言 ----------
const LANGS = { 'zh-Hant': '繁體中文', 'zh-Hans': '简体中文', en: 'English' };
const LANG_SHORT = { 'zh-Hant': '繁', 'zh-Hans': '简', en: 'EN' };
function defaultLang() {
  const nav = (navigator.languages && navigator.languages[0]) || navigator.language || '';
  if (/^zh-(cn|sg|hans)/i.test(nav)) return 'zh-Hans';
  return 'zh-Hant'; // 預設繁體；英文介面要自己選
}
let lang = load('hc-lang', '') || defaultLang();
if (!LANGS[lang]) lang = 'zh-Hant';
const DICT = { en: EN, 'zh-Hans': HANS };
// t('{n} 分鐘前', { n: 3 })：找不到翻譯時直接用繁體原文
function t(key, params) {
  const d = DICT[lang];
  let s = (d && d[key]) || key;
  // 中文句子裡的遊戲名稱：英文名前後留空格，中文名前後不留
  if (params && params.game && lang !== 'en') s = s.replace(/([\u4e00-\u9fff]?) ?\{game\} ?([\u4e00-\u9fff]?)/, (m, a, b) => (/^[\x20-\x7e]+$/.test(params.game) ? `${a}${a && ' '}{game}${b && ' '}${b}` : `${a}{game}${b}`));
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? String(params[k]) : m));
  return s;
}
const locale = () => (lang === 'en' ? 'en-US' : lang === 'zh-Hans' ? 'zh-CN' : 'zh-TW');
const gname = (g) => t(GAMES[g] || g);

function load(k, d) { try { return localStorage.getItem(k) || d; } catch { return d; } }
function save(k, v) { try { localStorage.setItem(k, v); } catch { /* 無痕模式 */ } }

// ---------- 小工具 ----------
const $ = (s, el = document) => el.querySelector(s);

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') throw new Error('no html');
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

function svgIcon(path) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2.2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path'); p.setAttribute('d', path); s.append(p);
  return s;
}
const SEND = 'M5 12h14M13 6l6 6-6 6';
const CAMERA = 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z';

function logoMini() {
  const span = h('span', { class: 'logo', 'aria-hidden': 'true' });
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', '#FDE68A'); s.setAttribute('stroke-width', '2.6'); s.setAttribute('stroke-linecap', 'round');
  const c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', '10.5'); c.setAttribute('cy', '10.5'); c.setAttribute('r', '6');
  const p = document.createElementNS(ns, 'path'); p.setAttribute('d', 'M15 15l5 5');
  s.append(c, p); span.append(s);
  return span;
}

function safeUrl(u) { return typeof u === 'string' && /^https:\/\//.test(u) ? u : null; }

function timeAgo(ms) {
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60) return t('剛剛');
  if (s < 3600) return t('{n} 分鐘前', { n: Math.floor(s / 60) });
  if (s < 86400) return t('{n} 小時前', { n: Math.floor(s / 3600) });
  if (s < 86400 * 30) return t('{n} 天前', { n: Math.floor(s / 86400) });
  return new Date(ms).toLocaleDateString(locale());
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

async function api(path, { method = 'GET', body } = {}) {
  const opt = { method, headers: { 'x-hc-lang': lang } };
  if (body !== undefined) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
  let res;
  try { res = await fetch(path, opt); } catch { throw new Error(t('網路連線有問題，請再試一次')); }
  let data = {};
  try { data = await res.json(); } catch { /* 沒有內容 */ }
  if (!res.ok) {
    const e = new Error(data.error || t('發生錯誤（{status}）', { status: res.status }));
    e.status = res.status;
    throw e;
  }
  return data;
}

async function refreshUser() {
  try { const r = await api('/api/me'); state.user = r.user; state.quota = r.quota; setBell(r.unread || 0); } catch { state.user = null; state.quota = null; }
  state.userLoaded = true;
}

function setBell(n) {
  const bell = $('#bell');
  bell.hidden = !state.user;
  const c = $('#bellCount');
  c.textContent = n > 99 ? '99+' : String(n);
  c.hidden = !n;
  bell.setAttribute('aria-label', n ? t('通知（{n} 則未讀）', { n }) : t('通知'));
}

function needLogin(msg = t('登入後才能使用這個功能')) {
  return h('div', { class: 'card stack' },
    h('p', { style: 'margin:0' }, msg),
    h('a', { class: 'btn', href: '#/me' }, t('登入或註冊')));
}

// 頁面上固定的文字（index.html 裡標了 data-i18n 的地方）
const STATIC = new Map();
function applyStatic() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    if (!STATIC.has(el)) STATIC.set(el, el.textContent);
    el.textContent = t(STATIC.get(el));
  });
  document.querySelectorAll('[data-i18n-label]').forEach((el) => {
    if (!el.dataset.labelKey) el.dataset.labelKey = el.getAttribute('aria-label');
    el.setAttribute('aria-label', t(el.dataset.labelKey));
  });
  $('#langShort').textContent = LANG_SHORT[lang];
}
// 上方的遊戲名稱和整個介面的風格跟著目前的遊戲走
function syncGame() {
  document.documentElement.dataset.game = state.game;
  $('#gameName').textContent = gameShort(state.game);
}
const EN_SHORT = { dst: "Don't Starve", sdv: 'Stardew' };
const gameShort = (g) => (lang === 'en' && EN_SHORT[g]) || gname(g);

// ---------- 語言切換 ----------
function setLang(l) {
  if (!LANGS[l]) return;
  lang = l; save('hc-lang', l);
  $('#langSheet').hidden = true;
  applyStatic();
  route();
}
$('#langBtn').addEventListener('click', () => {
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  $('#langSheet').hidden = false;
  $('[data-lang][aria-pressed="true"]').focus();
});
$('#langSheet').addEventListener('click', (e) => {
  const b = e.target.closest('[data-lang]');
  if (b) { setLang(b.dataset.lang); toast(t('已切換成{name}', { name: LANGS[b.dataset.lang] })); return; }
  if (e.target.id === 'langSheet') $('#langSheet').hidden = true;
});

// ---------- 遊戲切換 ----------
function setGame(g) {
  if (!GAMES[g]) return;
  state.game = g; save('hc-game', g);
  syncGame();
  $('#sheet').hidden = true;
  route();
}
$('#gameBtn').addEventListener('click', () => {
  document.querySelectorAll('.gopt').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.game === state.game)));
  $('#sheet').hidden = false;
  $('.gopt[aria-pressed="true"]').focus();
});
$('#sheet').addEventListener('click', (e) => {
  const b = e.target.closest('[data-game]');
  if (b) { setGame(b.dataset.game); toast(t('已切換到 {game}', { game: gname(b.dataset.game) })); return; }
  if (e.target.id === 'sheet') $('#sheet').hidden = true;
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('#sheet').hidden = true; $('#langSheet').hidden = true; } });

// ---------- 路由 ----------
const routes = [
  [/^\/home$/, viewHome, 'home'],
  [/^\/ask$/, viewAsk, 'ask'],
  [/^\/forum$/, viewForum, 'forum'],
  [/^\/post\/(\d+)$/, viewPost, 'forum'],
  [/^\/new$/, viewNewPost, 'forum'],
  [/^\/route$/, viewRoute, 'route'],
  [/^\/plan$/, viewPlan, 'route'],
  [/^\/calc$/, viewCalc, 'route'],
  [/^\/me$/, viewMe, 'me'],
  [/^\/admin$/, viewAdmin, 'me'],
  [/^\/notices$/, viewNotices, 'me'],
  [/^\/rank$/, viewRank, 'me'],
  [/^\/s\/(\d+)$/, viewShare, 'ask'],
];

let renderId = 0;
async function route() {
  const path = (location.hash || '#/home').slice(1) || '/home';
  const id = ++renderId;
  let found = routes.find(([re]) => re.test(path));
  if (!found) { location.hash = '#/home'; return; }
  const [re, fn, tab] = found;
  document.querySelectorAll('.tab').forEach((t) => {
    if (t.dataset.tab === tab) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  syncGame();
  if (!state.userLoaded) await refreshUser();
  else if (state.user) api('/api/me').then((r) => { setBell(r.unread || 0); state.quota = r.quota; }).catch(() => {});
  else setBell(0);
  const view = $('#view');
  const out = h('div', { class: 'stack', style: 'gap:18px' });
  try {
    await fn(out, ...path.match(re).slice(1));
  } catch (e) {
    out.replaceChildren(h('div', { class: 'card' }, e.message || t('載入失敗')));
  }
  if (id !== renderId) return; // 使用者已經切到別頁
  view.classList.toggle('narrow', out.classList.contains('narrow'));
  view.replaceChildren(...out.childNodes);
  const msgs = fn === viewAsk && $('#msgs');
  document.documentElement.classList.toggle('chatting', !!msgs);
  window.scrollTo(0, 0);
  if (msgs) msgs.scrollTop = msgs.scrollHeight; // 回到問答頁時停在最新的對話
}
window.addEventListener('hashchange', route);

// ---------- 首頁 ----------
async function viewHome(out) {
  const g = state.game;
  const input = h('input', { id: 'homeQ', type: 'text', placeholder: t('例如：{q}', { q: t(HOT[g][0]) }), autocomplete: 'off', 'aria-label': t('輸入問題'), maxlength: '300' });
  const form = h('form', { class: 'askbox', onsubmit: (e) => { e.preventDefault(); goAsk(input.value); } },
    input, h('button', { class: 'iconbtn', type: 'submit', 'aria-label': t('送出問題') }, svgIcon(SEND)));
  out.append(h('section', { class: 'hero' },
    h('span', { class: 'eyebrow' }, GAME_ICON[g] + ' ' + t('{game} 攻略', { game: gname(g) })),
    h('div', null,
      h('h1', null, state.user ? t('{name}，今天卡在哪裡？', { name: state.user.username }) : t('今天卡在哪裡？')),
      h('p', { class: 'sub' }, t('問一句，AI 幫你從 wiki 和官方公告找答案。'))),
    form,
    h('div', null, h('p', { class: 'label' }, t('熱門提問')),
      h('div', { class: 'chips' }, HOT[g].map((q, i) => h('button', { class: 'chip', type: 'button', onclick: () => goAsk(t(q)) }, h('span', { class: 'n' }, i + 1), t(q)))))));

  out.append(toolCards());

  const latest = h('div', { class: 'grid-posts' }, h('p', { class: 'muted small' }, t('載入中…')));
  const main = h('div', { class: 'main' },
    h('div', null, h('div', { class: 'spread' }, h('h2', null, t('論壇最新文章')), h('a', { href: '#/forum', class: 'small' }, t('看全部'))), h('div', { style: 'height:12px' }), latest));
  const aside = h('div', { class: 'aside' });
  if (state.user) aside.append(levelCard());
  aside.append(routeMini(), rankCard());
  out.append(h('div', { class: 'cols' }, main, aside), footer());
  api(`/api/posts?game=${g}`).then((d) => {
    latest.replaceChildren(...(d.items.length ? d.items.slice(0, 6).map(postCard) : [h('div', { class: 'empty' }, t('還沒有人發文，來當第一個吧！'))]));
  }).catch(() => latest.replaceChildren(h('p', { class: 'muted small' }, t('論壇暫時載入不了'))));
}

function footer() {
  const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
  const credit = Object.values(WIKI).flatMap((w, i) => [i ? t('、') : null, link(w.url, w.name), t('、'), link(w.zhUrl, t(w.zh)), t('（{license}）', { license: w.license })]);
  return h('p', { class: 'foot' },
    t('攻略內容整理自 '), ...credit, t('，'),
    t('以及各遊戲的官方更新公告（只摘錄重點並附原文連結）。'), h('br'),
    t('好查攻略是學生期末專題，與遊戲公司無關。'));
}

// ---------- 等級、排行榜的小卡片 ----------
const LEVEL_NAMES = ['新手冒險者', '見習探索者', '熟練玩家', '攻略達人', '資深嚮導', '傳說攻略王'];
const levelName = (lv) => t(LEVEL_NAMES[Math.max(0, Math.min(LEVEL_NAMES.length - 1, (lv || 1) - 1))]);
function lvBadge(lv) {
  if (!lv) return null;
  return h('span', { class: `lv l${lv}`, title: levelName(lv) }, 'Lv' + lv);
}

let rankCache = null;
async function loadRank(force) {
  if (!rankCache || force || Date.now() - rankCache.at > 30000) rankCache = { at: Date.now(), p: api('/api/leaderboard') };
  return rankCache.p;
}

function levelCard() {
  const box = h('div', { class: 'card levelcard' }, h('p', { class: 'muted small', style: 'margin:0' }, t('載入中…')));
  loadRank().then((d) => {
    const m = d.mine;
    if (!m) { box.remove(); return; }
    const prev = d.levels[m.level - 1] || 0;
    const pct = m.next ? Math.round((m.points - prev) / (m.next - prev) * 100) : 100;
    box.replaceChildren(
      h('div', { class: 'spread' }, h('h3', null, '🌱 ' + t('我的等級')), h('a', { href: '#/rank', class: 'small' }, t('排行榜'))),
      h('div', { class: 'big' }, h('b', null, 'Lv' + m.level), h('span', null, levelName(m.level))),
      h('div', { class: 'bar' }, h('span', { style: `width:${pct}%` })),
      h('div', { class: 'muted small' }, m.next ? t('{p} 分，再 {n} 分升級', { p: m.points, n: m.next - m.points }) : t('{p} 分，已經是最高等級！', { p: m.points })),
      h('div', { class: 'muted small' }, t('回答被選為最佳解答 +10、被收進 AI 資料庫再 +20、發文 +2、回覆 +1、被按讚 +1')));
  }).catch(() => box.remove());
  return box;
}

function rankList(rows) {
  if (!rows.length) return h('div', { class: 'empty', style: 'padding:14px' }, t('還沒有人上榜，快去論壇回答問題吧！'));
  return h('div', { class: 'rank' }, rows.map((r, i) => h('div', { class: r.me ? 'rank-row mine' : 'rank-row' },
    h('span', { class: 'pos' }, i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1),
    h('span', { class: 'who2' }, h('span', null, r.username), lvBadge(r.level)),
    h('span', { class: 'pts' }, t('{n} 分', { n: r.points })))));
}

function rankCard() {
  let mode = 'week';
  const body = h('div', null, h('p', { class: 'muted small', style: 'margin:0' }, t('載入中…')));
  const wk = h('button', { type: 'button', 'aria-pressed': 'true' }, t('本週'));
  const all = h('button', { type: 'button', 'aria-pressed': 'false' }, t('總榜'));
  let data = null;
  const draw = () => {
    wk.setAttribute('aria-pressed', String(mode === 'week')); all.setAttribute('aria-pressed', String(mode === 'all'));
    if (data) body.replaceChildren(rankList((mode === 'week' ? data.week : data.all).slice(0, 5)));
  };
  wk.addEventListener('click', () => { mode = 'week'; draw(); });
  all.addEventListener('click', () => { mode = 'all'; draw(); });
  loadRank().then((d) => { data = d; draw(); }).catch(() => body.replaceChildren(h('p', { class: 'muted small' }, t('載入失敗'))));
  return h('div', { class: 'card' },
    h('div', { class: 'card-title' }, h('h3', null, '🏆 ' + t('熱心玩家')), h('div', { class: 'seg' }, wk, all)),
    body, h('a', { href: '#/rank', class: 'small', style: 'display:block;margin-top:8px' }, t('看完整排行榜 ›')));
}

function routeMini() {
  const g = state.game;
  const box = h('a', { class: 'card', href: '#/route', style: 'text-decoration:none;color:inherit;display:block' },
    h('h3', null, '🗺️ ' + t('通關路線')), h('p', { class: 'muted small', style: 'margin:6px 0 0' }, t(GOAL[g])));
  api(`/api/progress?game=${g}`).then((d) => {
    const n = d.done.length, total = d.stages.length;
    const next = d.stages.find((s) => !d.done.includes(s.id));
    box.append(h('div', { class: 'bar', style: 'margin-top:10px' }, h('span', { style: `width:${Math.round(n / total * 100)}%` })),
      h('div', { class: 'spread small', style: 'margin-top:6px' }, h('span', { class: 'muted' }, `${n} / ${total}`), next ? h('span', null, t('下一步：{x}', { x: next.t })) : h('span', null, t('全部完成！'))));
  }).catch(() => {});
  return box;
}

// ---------- 排行榜頁 ----------
async function viewRank(out) {
  const d = await loadRank(true);
  out.append(h('div', null, h('h1', null, '🏆 ' + t('熱心玩家排行榜')), h('p', { class: 'sub' }, t('在論壇幫忙回答問題就能累積分數、升級。'))));
  const main = h('div', { class: 'main' },
    h('div', { class: 'card' }, h('div', { class: 'card-title' }, h('h3', null, t('本週'))), rankList(d.week)),
    h('div', { class: 'card' }, h('div', { class: 'card-title' }, h('h3', null, t('總榜'))), rankList(d.all)));
  const aside = h('div', { class: 'aside' });
  if (state.user) aside.append(levelCard());
  aside.append(h('div', { class: 'card' }, h('h3', null, t('等級怎麼算？')),
    h('ul', { class: 'tips', style: 'margin-top:8px' },
      h('li', null, t('回答被選為最佳解答 +10')), h('li', null, t('最佳解答被收進 AI 資料庫再 +20')),
      h('li', null, t('發文 +2、回覆 +1、文章被按讚 +1'))),
    h('div', { class: 'stack', style: 'margin-top:12px;gap:6px' }, d.levels.map((pts, i) => h('div', { class: 'spread small' },
      h('span', { class: 'row', style: 'gap:6px' }, lvBadge(i + 1), levelName(i + 1)), h('span', { class: 'muted' }, t('{n} 分', { n: pts })))))));
  out.append(h('div', { class: 'cols' }, main, aside));
}

function goAsk(q) {
  q = (q || '').trim();
  if (!q) return;
  state.queued = q;
  if (location.hash !== '#/ask') location.hash = '#/ask'; else route();
}

// ---------- 問答 ----------
async function viewAsk(out) {
  const g = state.game;
  if (!state.user) {
    out.append(h('h1', null, t('{game} 攻略問答', { game: gname(g) })), needLogin(t('登入後就能問 AI，註冊只要暱稱和密碼。')));
    return;
  }
  const msgs = h('div', { class: 'msgs', id: 'msgs', 'aria-live': 'polite' });
  const chat = state.chats[g];
  if (!chat.length) {
    msgs.append(h('div', { class: 'bot' }, h('div', { class: 'who' }, logoMini(), t('好查攻略 AI')),
      h('div', null, t('嗨！想查{game}的什麼？我會從 {wiki}、{zh} 和官方更新公告找答案並附上出處。也可以按 📷 傳遊戲截圖問我。', { game: gname(g), wiki: WIKI[g].name, zh: t(WIKI[g].zh) })),
      h('div', { class: 'chips' }, HOT[g].slice(0, 3).map((q) => h('button', { class: 'chip', type: 'button', onclick: () => send(t(q)) }, t(q))))));
  }
  const fixSeen = () => { input.value = t('截圖裡其實是：'); input.focus(); input.setSelectionRange(input.value.length, input.value.length); };
  for (const m of chat) msgs.append(m.role === 'user' ? userBubble(m.text, m.image) : answerCard(m.q, m.data, { onFix: fixSeen }));

  let image = null;
  const preview = h('div', { class: 'imgprev', hidden: true });
  const file = h('input', { id: 'askImg', type: 'file', accept: 'image/*', hidden: true });
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    file.value = '';
    if (!f) return;
    try {
      image = await shrinkImage(f);
      preview.replaceChildren(h('img', { src: image, alt: t('要問的截圖') }),
        h('span', null, t('已附上截圖')), h('button', { class: 'btn small secondary', type: 'button', onclick: () => { image = null; preview.hidden = true; } }, t('移除')));
      preview.hidden = false;
    } catch (e) { toast(e.message); }
  });
  const camBtn = h('button', { class: 'iconbtn ghost', type: 'button', 'aria-label': t('附上遊戲截圖'), onclick: () => file.click() }, svgIcon(CAMERA));
  const input = h('input', { id: 'askQ', type: 'text', placeholder: t('輸入問題，或附上截圖…'), autocomplete: 'off', 'aria-label': t('輸入問題'), maxlength: '300' });
  const btn = h('button', { class: 'iconbtn', type: 'submit', 'aria-label': t('送出問題') }, svgIcon(SEND));
  const form = h('form', { class: 'askbox', onsubmit: (e) => { e.preventDefault(); const v = input.value; input.value = ''; const img = image; image = null; preview.hidden = true; send(v, img); } }, camBtn, input, btn, file);
  const quota = h('p', { class: 'quota', id: 'quota' });
  const drawQuota = () => {
    const q = state.quota;
    quota.textContent = q && q.limit ? t('今天還可以問 AI {n} 題（之前有人問過的問題不扣次數）', { n: q.left }) : '';
  };
  drawQuota();
  const main = h('div', { class: 'main' }, h('h1', null, t('{game} 攻略問答', { game: gname(g) })), msgs, h('div', { class: 'composer' }, preview, form, quota));
  const aside = h('div', { class: 'aside only-wide' },
    h('div', { class: 'card' }, h('h3', null, '💡 ' + t('怎麼問比較準？')),
      h('ul', { class: 'tips', style: 'margin-top:8px' },
        h('li', null, t('一次問一件事，例如「{q}」', { q: t(HOT[g][0]).replace(/[？?]$/, '') })),
        h('li', null, t('用遊戲裡的名稱，中文或英文都可以')),
        h('li', null, t('截圖時把想問的東西放在畫面中間，旁邊的提示文字也一起截進去')),
        h('li', null, t('AI 看錯截圖時，直接打字告訴它正確名稱')))),
    h('div', { class: 'card' }, h('h3', null, '🔥 ' + t('熱門提問')), h('div', { class: 'chips', style: 'margin-top:10px' },
      HOT[g].map((q) => h('button', { class: 'chip', type: 'button', onclick: () => send(t(q)) }, t(q))))),
    routeMini());
  out.append(h('div', { class: 'cols' }, main, aside));

  async function send(q, img) {
    q = (q || '').trim();
    if ((!q && !img) || state.asking) return;
    if (q.length > 300) { toast(t('問題最多 300 個字')); return; }
    state.asking = true; btn.disabled = true;
    const box = $('#msgs') || msgs;
    const shownQ = q || t('（看這張截圖）');
    chat.push({ role: 'user', text: shownQ, image: img });
    box.append(userBubble(shownQ, img));
    const live = h('div', { class: 'bot' }, h('div', { class: 'who' }, logoMini(), t('好查攻略 AI')));
    const status = h('div', { class: 'typing inline' }, h('i'), h('i'), h('i'), h('span', null, t('正在查 wiki 攻略…')));
    const body = h('div', { class: 'livebody' });
    live.append(status, body);
    box.append(live);
    box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    const history = [];
    for (let i = 0; i < chat.length - 1; i++) {
      if (chat[i].role === 'user' && chat[i + 1] && chat[i + 1].role === 'bot') history.push({ q: chat[i].text, a: plainAnswer(chat[i + 1].data) });
    }
    let data = null;
    let text = '';
    try {
      await streamAsk({ game: g, question: q, image: img || undefined, history: history.slice(-2) }, {
        status: (d) => { status.querySelector('span').textContent = d.text; },
        delta: (d) => { text += d.text; renderLive(body, text); },
        reset: () => { text = ''; body.replaceChildren(); },
        done: (d) => { data = d; },
        error: (d) => { data = { error: d.error }; },
      });
    } catch (e) {
      data = { error: e.message };
    }
    if (!data) data = { error: t('連線中斷了，請再試一次') };
    chat.push({ role: 'bot', q: q || t('（截圖）'), data });
    const card = answerCard(q || t('（截圖）'), data, { onFix: fixSeen });
    live.replaceWith(card);
    // 只捲動對話，輸入框不動；停在這一題的問題，從答案開頭往下讀
    const asked = card.previousElementSibling || card;
    box.scrollTo({ top: box.scrollTop + asked.getBoundingClientRect().top - box.getBoundingClientRect().top - 4, behavior: 'smooth' });
    state.asking = false; btn.disabled = false;
    api('/api/me').then((r) => { state.quota = r.quota; const el = $('#quota'); if (el) drawQuota(); }).catch(() => {});
  }
  if (state.queued) { const q = state.queued; state.queued = null; setTimeout(() => send(q), 0); }
}

function userBubble(text, img) {
  return h('div', { class: 'me' }, img ? h('img', { src: img, alt: t('附上的截圖'), class: 'shot' }) : null, text);
}

// 讀取伺服器送來的串流事件
async function streamAsk(payload, handlers) {
  const res = await fetch('/api/ask/stream', { method: 'POST', headers: { 'content-type': 'application/json', 'x-hc-lang': lang }, body: JSON.stringify({ ...payload, lang }) });
  if (!res.ok || !res.body) {
    let msg = t('發生錯誤（{status}）', { status: res.status });
    try { msg = (await res.json()).error || msg; } catch { /* 不是 JSON */ }
    throw new Error(msg);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      let event = 'message', data = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      let d = {};
      try { d = JSON.parse(data || '{}'); } catch { continue; }
      if (handlers[event]) handlers[event](d);
    }
  }
}

// 串流中的回答：先顯示摘要和重點，其他欄位等完成後再整理
function renderLive(el, text) {
  const nodes = [];
  const items = [];
  for (let line of text.split('\n')) {
    line = line.trim();
    if (!line) continue;
    if (/^(出處|時間|版本|進度|sources?|time|version|progress)[:：]/i.test(line)) continue;
    const m1 = line.match(/^(?:摘要|summary)[:：]\s*(.*)$/i);
    if (m1) { nodes.push(h('div', { class: 'sum' }, m1[1])); continue; }
    const m2 = line.match(/^(?:[-•*]|\d+[.、)])\s*(.+)$/);
    if (m2) { items.push(m2[1].replace(/\*\*/g, '')); continue; }
    if (/^找不到/.test(line)) continue;
    nodes.push(h('div', null, line.replace(/\*\*/g, '')));
  }
  if (items.length) nodes.push(h('ol', null, items.map((s) => h('li', null, s))));
  el.replaceChildren(...nodes);
}

// 把照片縮小成 1024 像素以內的 JPEG
async function shrinkImage(file, max = 1024, quality = 0.82) {
  if (!/^image\//.test(file.type)) throw new Error(t('請選擇圖片檔'));
  if (file.size > 15e6) throw new Error(t('圖片太大了'));
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(t('讀不到這張圖片'))); i.src = url; });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  } finally { URL.revokeObjectURL(url); }
}

function plainAnswer(d) {
  if (!d || d.error) return '';
  return [d.summary, ...(d.steps || [])].filter(Boolean).join('\n');
}

function answerCard(q, d, opts = {}) {
  const card = h('div', { class: 'bot' }, h('div', { class: 'who' }, logoMini(), d && d.mode === 'search' ? t('好查攻略 · 一般搜尋') : t('好查攻略 AI'),
    d && d.cached ? h('span', { class: 'pill green', style: 'margin-left:auto' }, '⚡ ' + t('之前有人問過，不扣次數')) : null));
  if (!d || d.error) {
    card.append(h('div', null, (d && d.error) || t('發生錯誤，請再試一次。')));
    return card;
  }
  if (d.notice) card.append(h('div', { class: 'note' }, d.notice));
  if (d.seen) {
    card.append(h('div', { class: 'seen' }, h('span', null, '👀 ' + t('截圖裡看到：{x}', { x: d.seen })),
      opts.onFix ? h('button', { class: 'btn small secondary', type: 'button', onclick: opts.onFix }, t('看錯了？告訴 AI 正確名稱')) : null));
  }
  card.append(h('div', { class: 'sum' }, d.summary || t('（沒有內容）')));
  if (d.steps && d.steps.length) card.append(h('ol', null, d.steps.map((s) => h('li', null, s))));
  if (d.excerpts && d.excerpts.length) {
    for (const x of d.excerpts) card.append(h('div', { class: 'excerpt' }, h('b', null, `[${x.n}] ${x.page}${x.heading ? ' › ' + x.heading : ''}`), h('br'), x.text));
  }
  const chips = h('div', { class: 'row' });
  if (d.time) chips.append(h('span', { class: 'pill' }, '⏱ ' + t('{time}（AI 估計）', { time: d.time })));
  if (chips.childNodes.length) card.append(chips);
  if (d.progress_note) card.append(h('div', { class: 'note ok' }, h('b', null, t('依你的進度：')), d.progress_note));
  if (d.version_note) card.append(h('div', { class: 'note' }, h('b', null, t('版本提醒：')), d.version_note));
  if (d.sources && d.sources.length) {
    const used = [...new Map(d.sources.map((s) => [s.source || '', s])).values()].filter((s) => s.source);
    card.append(h('div', { class: 'src' },
      h('div', { class: 'label', style: 'margin:0' }, t('出處：') + used.map((s) => t(s.source) + (s.license && s.license !== '玩家提供' ? t('（{x}）', { x: t(s.license) }) : '')).join(t('、'))),
      d.sources.map((s) => {
        const url = safeUrl(s.url);
        const icon = s.kind === 'community' ? '🧑‍🤝‍🧑' : s.kind === 'official' ? '📢' : s.kind === 'zh' ? '📘' : '📄';
        const name = s.kind === 'community' || s.kind === 'zh' || s.kind === 'official' ? s.heading : s.page + (s.heading ? ' › ' + s.heading : '');
        const note = s.kind === 'community' ? t('玩家提供') : s.kind === 'official' ? t('官方公告') : s.fetched ? t('資料日期 {d}', { d: s.fetched }) : '';
        return h('div', null, url ? h('a', { href: url, target: s.community ? null : '_blank', rel: 'noopener' }, `${icon} ${name}`) : `${icon} ${name}`,
          note ? h('span', { class: 'muted small' }, '  ' + note) : null);
      })));
  }
  if (opts.readonly) return card;
  if (d.found && !d.off_topic) {
    const favBtn = h('button', { class: 'btn small secondary', type: 'button' }, t('☆ 收藏'));
    favBtn.addEventListener('click', async () => {
      favBtn.disabled = true;
      try {
        await api('/api/favorites', { method: 'POST', body: { game: state.game, question: q, answer: plainAnswer(d) || d.summary, sources: (d.sources || []).map((s) => ({ page: s.community ? s.heading : s.page, url: s.url })) } });
        favBtn.textContent = t('★ 已收藏'); toast(t('已加入收藏'));
      } catch (e) { favBtn.disabled = false; toast(e.message); }
    });
    const bugBtn = h('button', { class: 'btn small secondary', type: 'button', onclick: () => {
      state.pendingBug = { question: q, answer: plainAnswer(d) || d.summary };
      location.hash = '#/new';
    } }, t('⚑ 回報錯誤'));
    const acts = h('div', { class: 'acts' }, favBtn);
    if (d.answer_id) acts.append(shareButton(d.answer_id, q));
    acts.append(bugBtn);
    card.append(acts);
  } else if (!d.off_topic && q && q !== t('（截圖）')) {
    // 找不到答案：發起懸賞提問
    const bountyBtn = h('button', { class: 'btn small wood', type: 'button' }, t('🙋 發起懸賞提問，請玩家幫忙'));
    bountyBtn.addEventListener('click', async () => {
      bountyBtn.disabled = true;
      try {
        const r = await api('/api/bounty', { method: 'POST', body: { game: state.game, question: q, plan: d.plan || {} } });
        toast(t('已發到論壇，有人回答會通知你'));
        location.hash = `#/post/${r.id}`;
      } catch (e) { bountyBtn.disabled = false; toast(e.message); }
    });
    card.append(h('p', { class: 'muted small', style: 'margin:0' }, t('玩家的回答被選為最佳解答、經管理員確認後，會收進 AI 資料庫。')), h('div', { class: 'acts' }, bountyBtn));
  }
  return card;
}

// 分享：產生連結，手機上直接叫出分享選單，電腦上複製連結
function shareButton(id, q) {
  const b = h('button', { class: 'btn small secondary', type: 'button' }, '🔗 ' + t('分享'));
  b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      await api(`/api/answers/${id}/share`, { method: 'POST', body: {} });
      const url = `${location.origin}/#/s/${id}`;
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        try { await navigator.share({ title: t('好查攻略'), text: q, url }); } catch { /* 使用者取消 */ }
      } else {
        try { await navigator.clipboard.writeText(url); toast(t('連結已複製，貼給朋友就能看')); }
        catch { b.replaceWith(h('input', { class: 'mini-select', value: url, readonly: true, style: 'min-width:220px', onfocus: (e) => e.target.select() })); }
      }
    } catch (e) { toast(e.message); }
    b.disabled = false;
  });
  return b;
}

// ---------- 別人分享的回答 ----------
async function viewShare(out, id) {
  const d = await api(`/api/answers/${id}`);
  out.append(h('div', null, h('span', { class: 'pill green' }, '🔗 ' + t('朋友分享的攻略')),
    h('h1', { style: 'margin-top:10px' }, d.question), h('p', { class: 'sub' }, gname(d.game) + ' · ' + timeAgo(d.created_at))));
  const main = h('div', { class: 'main' }, h('div', { class: 'msgs' }, userBubble(d.question), answerCard(d.question, d.answer, { readonly: true })));
  const aside = h('div', { class: 'aside' }, h('div', { class: 'card stack' },
    h('h3', null, '🌲 ' + t('好查攻略是什麼？')),
    h('p', { class: 'muted small', style: 'margin:0' }, t('問一句，AI 幫你從 wiki 和官方公告找答案。')),
    h('button', { class: 'btn block', type: 'button', onclick: () => { if (GAMES[d.game]) { state.game = d.game; save('hc-game', d.game); } location.hash = '#/ask'; } }, t('我也要問問題'))));
  out.append(h('div', { class: 'cols' }, main, aside));
}

// ---------- 論壇 ----------
function postCard(p) {
  return h('a', { class: 'post', href: `#/post/${p.id}` },
    h('div', { class: 'row', style: 'gap:6px' },
      p.bounty ? h('span', { class: 'tag bounty' }, t('🙋 懸賞')) : null,
      h('span', { class: p.category === 'bug' ? 'tag bug' : 'tag' }, t(CATEGORIES[p.category] || p.category)),
      p.category === 'bug' && p.bug_status ? h('span', { class: `status ${p.bug_status}` }, t(BUG_STATUS[p.bug_status])) : null,
      p.best_reply_id ? h('span', { class: 'status fixed' }, t('✓ 已解決')) : null,
      p.kb_status === 'added' ? h('span', { class: 'status fixed' }, t('已收進 AI')) : null,
      p.image_id ? h('span', { class: 'muted small', title: t('有附圖') }, '🖼') : null),
    h('div', { class: 't', style: 'margin-top:6px' }, p.title),
    p.preview && !p.bounty ? h('div', { class: 'p' }, p.preview) : null,
    h('div', { class: 'meta' }, h('span', { class: 'row', style: 'gap:4px' }, p.username, lvBadge(p.level)), h('span', null, timeAgo(p.created_at)),
      h('span', null, `💬 ${p.reply_count}`), h('span', null, `👍 ${p.like_count}`)));
}

async function viewForum(out) {
  const g = state.game;
  const cat = state.forumCat || '';
  const q = state.forumQ || '';
  out.append(h('div', null, h('h1', null, t('{game} 論壇', { game: gname(g) })), h('p', { class: 'sub' }, t('分享攻略、發問、回答懸賞，或回報攻略和 App 的問題。'))));
  const search = h('input', { id: 'forumQ', type: 'search', value: q, placeholder: t('搜尋文章標題或內容…'), 'aria-label': t('搜尋文章'), maxlength: '50' });
  const searchForm = h('form', { class: 'searchbar', role: 'search', onsubmit: (e) => { e.preventDefault(); state.forumQ = search.value.trim(); route(); } },
    svgIcon('M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4'), search,
    q ? h('button', { class: 'btn small secondary', type: 'button', onclick: () => { state.forumQ = ''; route(); } }, t('清除')) : null,
    h('button', { class: 'btn small', type: 'submit' }, t('搜尋')));
  const chips = h('div', { class: 'chips' },
    [['', t('全部')], ['bounty', t('🙋 懸賞')], ...Object.entries(CATEGORIES)].map(([k, v]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(k === cat), onclick: () => { state.forumCat = k; route(); } }, t(v))));
  const qs = `/api/posts?game=${g}${cat === 'bounty' ? '&bounty=1' : cat ? '&category=' + cat : ''}${q ? '&q=' + encodeURIComponent(q) : ''}`;
  const list = h('div', { class: 'stack' });
  const d = await api(qs);
  if (q) list.append(h('p', { class: 'muted small', style: 'margin:0' }, t('「{q}」的搜尋結果：{n} 篇', { q, n: d.items.length + (d.more ? '+' : '') })));
  if (!d.items.length) list.append(h('div', { class: 'empty' }, q ? t('找不到符合的文章，換個關鍵字試試，或直接發文問大家。') : cat === 'bounty' ? t('目前沒有懸賞提問。AI 答不出來的問題會出現在這裡。') : cat ? t('「{cat}」還沒有文章。', { cat: t(CATEGORIES[cat]) }) : t('還沒有人發文，來當第一個吧！')));
  else list.append(...d.items.map(postCard));
  if (d.more) {
    let last = d.items[d.items.length - 1].id;
    const more = h('button', { class: 'btn secondary block', type: 'button' }, t('載入更多'));
    more.addEventListener('click', async () => {
      more.disabled = true;
      const n = await api(`${qs}&before=${last}`);
      more.before(...n.items.map(postCard));
      if (n.items.length) last = n.items[n.items.length - 1].id;
      if (!n.more) more.remove(); else more.disabled = false;
    });
    list.append(more);
  }
  const main = h('div', { class: 'main' }, searchForm, chips, list);
  const aside = h('div', { class: 'aside' },
    h('a', { class: 'btn block only-wide', href: '#/new' }, t('＋ 發文')),
    rankCard());
  out.append(h('div', { class: 'cols' }, main, aside), h('a', { class: 'btn fab', href: '#/new' }, t('＋ 發文')));
}

// 選一張圖（發文、回覆用）：縮小後先放在畫面上，送出時才上傳
function imagePicker() {
  let data = null;
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const thumb = h('span', { class: 'attach' });
  const pick = h('button', { class: 'btn small secondary', type: 'button', onclick: () => file.click() }, '📷 ' + t('附上截圖'));
  const draw = () => {
    thumb.replaceChildren(...(data ? [h('img', { src: data, alt: t('附上的截圖') }),
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => { data = null; draw(); } }, t('移除'))] : []));
    pick.hidden = !!data;
  };
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0]; file.value = '';
    if (!f) return;
    try { data = await shrinkImage(f, 1280, 0.8); draw(); } catch (e) { toast(e.message); }
  });
  return {
    el: h('div', { class: 'attach' }, pick, thumb, file),
    async upload() { return data ? (await api('/api/images', { method: 'POST', body: { image: data } })).id : undefined; },
    clear() { data = null; draw(); },
  };
}

function postImage(id) {
  if (!id) return null;
  const src = `/api/images/${Number(id)}`;
  return h('a', { class: 'postimg', href: src, target: '_blank', rel: 'noopener' }, h('img', { src, alt: t('附上的截圖'), loading: 'lazy' }));
}

// 懸賞提問的固定說明是伺服器用繁體寫的，換成目前的語言
const BOUNTY_TEXT = 'AI 在 wiki 裡找不到這個問題的答案，懂的玩家幫忙回答！\n回答被選為最佳解答、經管理員確認後，會收進好查攻略的 AI 資料庫，之後大家問到就答得出來。';
function bountyBody(body) {
  if (!body.startsWith(BOUNTY_TEXT)) return body;
  const rest = body.slice(BOUNTY_TEXT.length).replace(/^\n\n補充說明：/, '');
  return t(BOUNTY_TEXT) + (rest ? '\n\n' + t('補充說明：') + rest : '');
}

// 檢舉：在按鈕旁邊展開選原因
function flagButton(type, id) {
  const wrap = h('span', { class: 'row', style: 'gap:6px' });
  const btn = h('button', { class: 'btn small ghost', type: 'button' }, t('檢舉'));
  btn.addEventListener('click', () => {
    if (!state.user) { toast(t('登入後才能檢舉')); return; }
    const sel = h('select', { 'aria-label': t('檢舉原因'), class: 'mini-select' }, [t('廣告或洗版'), t('不雅或攻擊言論'), t('錯誤或誤導的攻略'), t('其他')].map((r) => h('option', { value: t(r) }, t(r))));
    const ok = h('button', { class: 'btn small danger', type: 'button' }, t('送出'));
    ok.addEventListener('click', async () => {
      ok.disabled = true;
      try { await api('/api/flags', { method: 'POST', body: { type, id, reason: sel.value } }); wrap.replaceChildren(h('span', { class: 'muted small' }, t('已檢舉，管理員會處理'))); }
      catch (e) { toast(e.message); ok.disabled = false; }
    });
    wrap.replaceChildren(sel, ok, h('button', { class: 'btn small secondary', type: 'button', onclick: () => wrap.replaceChildren(btn) }, t('取消')));
  });
  wrap.append(btn);
  return wrap;
}

async function viewPost(out, id) {
  const d = await api(`/api/posts/${id}`);
  const p = d.post;
  if (p.game !== state.game) { state.game = p.game; save('hc-game', p.game); syncGame(); }
  const canPick = (p.mine || d.canModerate) && p.kb_status !== 'added';
  out.append(h('a', { href: '#/forum', class: 'small' }, t('‹ 回論壇')));
  out.classList.add('narrow');
  const likeBtn = h('button', { class: p.liked ? 'btn small accent' : 'btn small secondary', type: 'button' }, `👍 ${p.like_count}`);
  likeBtn.addEventListener('click', async () => {
    if (!state.user) { toast(t('登入後才能按讚')); return; }
    likeBtn.disabled = true;
    try {
      const r = await api(`/api/posts/${p.id}/like`, { method: 'POST', body: {} });
      likeBtn.textContent = `👍 ${r.like_count}`; likeBtn.className = r.liked ? 'btn small accent' : 'btn small secondary';
    } catch (e) { toast(e.message); }
    likeBtn.disabled = false;
  });
  const head = h('div', { class: 'card stack' },
    h('div', { class: 'row', style: 'gap:6px' },
      p.bounty ? h('span', { class: 'tag bounty' }, t('🙋 懸賞提問')) : null,
      h('span', { class: p.category === 'bug' ? 'tag bug' : 'tag' }, t(CATEGORIES[p.category])),
      p.category === 'bug' ? h('span', { class: 'tag' }, t(BUG_TYPES[p.bug_type] || '')) : null,
      p.category === 'bug' ? h('span', { class: `status ${p.bug_status}`, id: 'bugStatus' }, t(BUG_STATUS[p.bug_status])) : null,
      p.kb_status === 'added' ? h('span', { class: 'status fixed' }, t('已收進 AI 資料庫')) : null),
    h('h2', null, p.bounty && p.ref_question ? p.ref_question : p.title),
    h('div', { class: 'meta', style: 'margin-top:0' }, h('span', { class: 'row', style: 'gap:4px' }, p.username, lvBadge(p.level)), h('span', null, timeAgo(p.created_at))),
    h('div', { class: 'body' }, p.bounty ? bountyBody(p.body) : p.body), postImage(p.image_id));
  if (p.ref_question && !p.bounty) {
    head.append(h('div', { class: 'note' }, h('b', null, t('回報的 AI 回答')), h('br'), t('問題：{q}', { q: p.ref_question }), h('br'), p.ref_answer || ''));
  }
  const actions = h('div', { class: 'acts' }, likeBtn);
  if (p.mine || d.canModerate) {
    actions.append(h('button', { class: 'btn small danger', type: 'button', onclick: () => confirmDelete(actions, async () => {
      await api(`/api/posts/${p.id}`, { method: 'DELETE' }); toast(t('文章已刪除')); location.hash = '#/forum';
    }) }, t('刪除文章')));
  }
  if (!p.mine) actions.append(flagButton('post', p.id));
  head.append(actions);
  if (p.category === 'bug' && d.canModerate) {
    const sel = h('select', { id: 'statusSel', 'aria-label': t('處理狀態') }, Object.entries(BUG_STATUS).map(([k, v]) => {
      const o = h('option', { value: k }, t(v)); if (k === p.bug_status) o.selected = true; return o;
    }));
    sel.addEventListener('change', async () => {
      try {
        await api(`/api/posts/${p.id}/status`, { method: 'POST', body: { status: sel.value } });
        const b = $('#bugStatus'); if (b) { b.textContent = t(BUG_STATUS[sel.value]); b.className = `status ${sel.value}`; }
        toast(t('狀態已更新，已通知回報的人'));
      } catch (e) { toast(e.message); }
    });
    head.append(h('label', { class: 'field' }, h('span', null, t('管理員：更新處理狀態')), sel));
  }
  if (d.canModerate && p.best_reply_id && p.kb_status !== 'added') {
    const kbBtn = h('button', { class: 'btn accent', type: 'button' }, t('把最佳解答收進 AI 資料庫'));
    kbBtn.addEventListener('click', async () => {
      kbBtn.disabled = true;
      try { await api(`/api/posts/${p.id}/kb`, { method: 'POST', body: {} }); toast(t('已收進 AI 資料庫')); route(); }
      catch (e) { toast(e.message); kbBtn.disabled = false; }
    });
    head.append(h('div', { class: 'note ok' }, t('管理員：確認最佳解答正確後，收進資料庫，之後 AI 就能用它回答。')), kbBtn);
  }
  out.append(head);

  const sorted = [...d.replies].sort((a, b) => (b.id === p.best_reply_id) - (a.id === p.best_reply_id));
  const replies = h('div', { class: 'card' });
  if (!sorted.length) replies.append(h('p', { class: 'muted', style: 'margin:0' }, p.bounty ? t('還沒有人回答，知道答案就來幫忙吧！') : t('還沒有回覆。')));
  for (const r of sorted) {
    const isBest = r.id === p.best_reply_id;
    const tools = h('div', { class: 'row', style: 'gap:6px' });
    if (canPick && !isBest && !r.mine) {
      tools.append(h('button', { class: 'btn small accent', type: 'button', onclick: async (e) => {
        e.target.disabled = true;
        try { await api(`/api/posts/${p.id}/best`, { method: 'POST', body: { reply_id: r.id } }); toast(t('已選為最佳解答')); route(); }
        catch (x) { toast(x.message); e.target.disabled = false; }
      } }, t('✓ 選為最佳解答')));
    }
    if (r.mine || d.canModerate) {
      tools.append(h('button', { class: 'btn small secondary', type: 'button', onclick: () => confirmDelete(tools, async () => {
        await api(`/api/replies/${r.id}`, { method: 'DELETE' }); toast(t('回覆已刪除')); route();
      }) }, t('刪除')));
    }
    if (!r.mine) tools.append(flagButton('reply', r.id));
    replies.append(h('div', { class: isBest ? 'reply best' : 'reply' },
      isBest ? h('div', { class: 'bestlabel' }, t('✓ 最佳解答')) : null,
      h('div', { class: 'meta', style: 'margin:0' }, h('b', null, r.username), lvBadge(r.level), h('span', null, timeAgo(r.created_at))),
      h('div', { class: 'body' }, r.body), postImage(r.image_id), tools));
  }
  out.append(h('h2', null, t(p.bounty ? t('回答（{n}）') : t('回覆（{n}）'), { n: d.replies.length })), replies);

  if (state.user) {
    const ta = h('textarea', { id: 'replyBody', maxlength: '1500', placeholder: p.bounty ? t('寫下你的答案，越清楚越好…') : t('寫下你的回覆…'), style: 'min-height:80px' });
    const err = h('p', { class: 'err' });
    const sendBtn = h('button', { class: 'btn', type: 'submit' }, p.bounty ? t('送出答案') : t('送出回覆'));
    const pic = imagePicker();
    out.append(h('form', { class: 'stack', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = ''; sendBtn.disabled = true;
      try {
        const image_id = await pic.upload();
        await api(`/api/posts/${p.id}/replies`, { method: 'POST', body: { body: ta.value, image_id } }); toast(t('已送出')); route();
      } catch (x) { err.textContent = x.message; sendBtn.disabled = false; }
    } }, h('label', { class: 'field' }, h('span', null, p.bounty ? t('我知道答案') : t('回覆')), ta), pic.el, err, h('div', null, sendBtn)));
  } else {
    out.append(needLogin(t('登入後就能回覆和按讚。')));
  }
}

// 頁面上的確認步驟（不用瀏覽器的 confirm 視窗）
function confirmDelete(container, action) {
  if (container.querySelector('.confirm')) return;
  const box = h('span', { class: 'confirm row' }, h('span', { class: 'small' }, t('確定刪除？')),
    h('button', { class: 'btn small danger', type: 'button', onclick: async () => { try { await action(); } catch (e) { toast(e.message); } } }, t('刪除')),
    h('button', { class: 'btn small secondary', type: 'button', onclick: () => box.remove() }, t('取消')));
  container.append(box);
}

async function viewNewPost(out) {
  const g = state.game;
  if (!state.user) { out.append(h('h1', null, t('發表文章')), needLogin(t('登入後才能發文。'))); return; }
  const bug = state.pendingBug;
  const catSel = h('select', { id: 'postCat' }, Object.entries(CATEGORIES).map(([k, v]) => {
    const o = h('option', { value: k }, t(v)); if (bug ? k === 'bug' : k === 'guide') o.selected = true; return o;
  }));
  const typeSel = h('select', { id: 'bugType' }, Object.entries(BUG_TYPES).map(([k, v]) => h('option', { value: k }, t(v))));
  const typeField = h('label', { class: 'field' }, h('span', null, t('問題類型')), typeSel);
  const title = h('input', { id: 'postTitle', type: 'text', maxlength: '60', value: bug ? t('AI 回答有誤：{q}', { q: bug.question }).slice(0, 60) : '' });
  const body = h('textarea', { id: 'postBody', maxlength: '3000', placeholder: bug ? t('哪裡不對？正確的應該是什麼？') : t('分享你的攻略或問題…') });
  const err = h('p', { class: 'err' });
  const submit = h('button', { class: 'btn block', type: 'submit' }, t('發表'));
  const pic = imagePicker();
  out.classList.add('narrow');
  const sync = () => { typeField.hidden = catSel.value !== 'bug'; };
  catSel.addEventListener('change', sync); sync();
  out.append(h('h1', null, bug ? t('回報 AI 回答的錯誤') : t('在 {game} 論壇發文', { game: gname(g) })));
  if (bug) out.append(h('div', { class: 'note' }, h('b', null, t('會一起附上這個回答')), h('br'), t('問題：{q}', { q: bug.question }), h('br'), bug.answer));
  out.append(h('form', { class: 'stack', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = ''; submit.disabled = true;
    const payload = { game: g, category: catSel.value, title: title.value, body: body.value };
    if (catSel.value === 'bug') {
      payload.bug_type = typeSel.value;
      if (bug) { payload.ref_question = bug.question; payload.ref_answer = bug.answer.slice(0, 3000); }
    }
    try {
      payload.image_id = await pic.upload();
      const r = await api('/api/posts', { method: 'POST', body: payload });
      state.pendingBug = null; toast(t('已發表')); location.hash = `#/post/${r.id}`;
    } catch (x) { err.textContent = x.message; submit.disabled = false; }
  } },
  h('label', { class: 'field' }, h('span', null, t('分類')), catSel), typeField,
  h('label', { class: 'field' }, h('span', null, t('標題')), title),
  h('label', { class: 'field' }, h('span', null, t('內容')), body), pic.el, err, submit,
  h('a', { href: '#/forum', class: 'btn secondary block', onclick: () => { state.pendingBug = null; } }, t('取消'))));
}

// ---------- 路線 ----------
function toolCards() {
  const card = (href, icon, title, text) => h('a', { class: 'tool', href }, h('span', { class: 'ticon', 'aria-hidden': 'true' }, icon),
    h('span', null, h('b', null, title), h('small', null, text)));
  return h('div', { class: 'tools' },
    card('#/plan', '⏱️', t('今天玩什麼'), t('選你有多少時間，幫你排好要做什麼。')),
    card('#/calc', '🧮', t('材料計算機'), t('選要做的東西，算出總共要收集多少材料。')));
}

// 讀進度，並提供打勾的方法。階段裡的步驟全部打勾，這個階段就算完成。
async function loadProgress(g) {
  const d = await api(`/api/progress?game=${g}`);
  const done = new Set(d.done), steps = new Set(d.steps);
  const post = (body) => api('/api/progress', { method: 'POST', body: { game: g, ...body } });
  return {
    stages: d.stages, done,
    stepDone: (s, i) => done.has(s.id) || steps.has(`${s.id}#${i}`),
    async setStage(s, on) {
      await post({ stage: s.id, done: on });
      if (on) { done.add(s.id); return; }
      done.delete(s.id);
      s.steps.forEach((_, i) => steps.delete(`${s.id}#${i}`));
    },
    async setStep(s, i, on) {
      if (on) {
        await post({ stage: s.id, step: i, done: true });
        steps.add(`${s.id}#${i}`);
        if (s.steps.every((_, k) => steps.has(`${s.id}#${k}`))) { await this.setStage(s, true); toast(t('階段完成：{x}', { x: s.t })); }
        return;
      }
      // 階段已經完成時取消其中一步：階段變回沒完成，其他步驟保持打勾
      if (done.has(s.id)) {
        await this.setStage(s, false);
        for (let k = 0; k < s.steps.length; k++) if (k !== i) { await post({ stage: s.id, step: k, done: true }); steps.add(`${s.id}#${k}`); }
        return;
      }
      await post({ stage: s.id, step: i, done: false });
      steps.delete(`${s.id}#${i}`);
    },
  };
}

// 一個可以打勾的步驟。over：這一步會超過選的時間
function stepRow(p, s, i, onChange, over) {
  const box = h('input', { type: 'checkbox' });
  box.checked = p.stepDone(s, i);
  box.addEventListener('change', async () => {
    if (!state.user) { box.checked = !box.checked; toast(t('登入後才能記錄進度')); return; }
    box.disabled = true;
    try { await p.setStep(s, i, box.checked); } catch (e) { box.checked = !box.checked; toast(e.message); }
    box.disabled = false;
    onChange();
  });
  return h('li', null, h('label', { class: 'step' }, box, h('span', { class: 'stext' }, s.steps[i].t,
    h('span', { class: 'smin' }, t('約 {m} 分鐘', { m: s.steps[i].m })),
    over ? h('span', { class: 'sover' }, t('這一步會超過你選的時間，可以先做一部分，下次再接著玩。')) : null)));
}

const sumMin = (list) => list.reduce((a, x) => a + x.m, 0);

async function viewRoute(out) {
  const g = state.game;
  const p = await loadProgress(g);
  const total = p.stages.length;
  const goal = t(GOAL[g]);
  const barFill = h('span'), count = h('span');
  out.append(h('div', null, h('h1', null, t('通關路線')), h('p', { class: 'sub' }, gname(g) + t('：') + goal)), toolCards());
  const progCard = h('div', { class: 'card prog' }, h('div', { class: 'spread' }, h('b', null, t('完成進度')), count), h('div', { class: 'bar' }, barFill),
    state.user ? h('p', { class: 'muted small', style: 'margin:10px 0 0' }, t('AI 回答時會參考你的進度，提醒你下一步還缺什麼。'))
      : h('p', { class: 'muted small', style: 'margin:10px 0 0' }, t('登入後可以把完成的階段存起來。')),
    h('p', { class: 'muted small', style: 'margin:6px 0 0' }, t('時間是大概的估計，實際會依你的熟練度和運氣不同。')));
  const list = h('div');
  const draws = [];
  const refresh = () => {
    barFill.style.width = Math.round(p.done.size / total * 100) + '%';
    count.textContent = `${p.done.size} / ${total}`;
    draws.forEach((f) => f());
  };
  const next = p.stages.find((s) => !p.done.has(s.id));
  p.stages.forEach((s, i) => {
    const mark = h('button', { class: 'btn small secondary', type: 'button' });
    const stepCount = h('span', { class: 'pill green' });
    const steps = h('ol', { class: 'steps' });
    const detail = h('details', { class: 'detail', open: s === next },
      h('summary', null, h('span', null, t('詳細做法（{n} 步，約 {m} 分鐘）', { n: s.steps.length, m: sumMin(s.steps) })), stepCount),
      h('div', { class: 'dbody' }, steps,
        h('div', { class: 'note' }, h('b', null, t('注意')), h('ul', { class: 'tips', style: 'margin-top:6px' }, s.tips.map((x) => h('li', null, x)))),
        h('div', null, h('p', { class: 'label', style: 'margin-bottom:6px' }, t('這階段要做的東西')),
          h('ul', { class: 'makes' }, s.make.map(([id, n]) => h('li', null, h('b', null, itemName(g, id) + (n > 1 ? ` ×${n}` : '')), h('span', { class: 'muted' }, recipeText(g, id, n))))),
          h('button', { class: 'btn small wood', type: 'button', style: 'margin-top:8px', onclick: () => { saveCalc(g, s.make); location.hash = '#/calc'; } }, '🧮 ' + t('算出總共要多少材料'))),
        h('p', { class: 'small muted srcline' }, t('資料來源：'), s.src.map((x, k) => [k ? t('、') : '', h('a', { href: safeUrl(x.url), target: '_blank', rel: 'noopener' }, x.t)]).flat())));
    const row = h('div', null,
      h('div', { class: 'rail' }, h('span', { class: 'num' }, i + 1), h('span', { class: 'ln' })),
      h('div', { class: 'sbody' }, h('div', { class: 't' }, s.t), h('div', { class: 'muted small' }, s.g),
        h('div', { class: 'need' }, s.need.map((n) => h('span', null, n))), detail,
        h('div', { class: 'acts', style: 'margin-top:10px' },
          h('button', { class: 'btn small accent', type: 'button', onclick: () => goAsk(s.q) }, t('問 AI：') + s.q), mark)));
    draws.push(() => {
      const on = p.done.has(s.id);
      row.className = on ? 'stage done' : 'stage';
      mark.textContent = on ? t('✓ 已完成') : t('標記完成'); mark.setAttribute('aria-pressed', String(on));
      const n = s.steps.filter((_, k) => p.stepDone(s, k)).length;
      stepCount.textContent = t('已做 {n} 步', { n }); stepCount.hidden = !n;
      steps.replaceChildren(...s.steps.map((_, k) => stepRow(p, s, k, refresh)));
    });
    mark.addEventListener('click', async () => {
      if (!state.user) { toast(t('登入後才能記錄進度')); return; }
      mark.disabled = true;
      try {
        await p.setStage(s, !p.done.has(s.id));
        if (p.done.size === total) toast(t('全部完成！'));
      } catch (e) { toast(e.message); }
      mark.disabled = false;
      refresh();
    });
    list.append(row);
  });
  refresh();
  out.append(h('div', { class: 'cols aside-first' }, h('div', { class: 'main' }, list), h('div', { class: 'aside' }, progCard)));
}

// ---------- 今天玩什麼 ----------
const PLAN_TIMES = [15, 30, 60, 120];
async function viewPlan(out) {
  const g = state.game;
  const p = await loadProgress(g);
  let mins = Number(load('hc-plan', '30'));
  if (!PLAN_TIMES.includes(mins)) mins = 30;
  const next = p.stages.findIndex((s) => !p.done.has(s.id));
  let from = Math.max(0, next);
  let picked = false; // 自己選過階段後，就算全部完成也照選的排
  const chips = h('div', { class: 'chips' }), result = h('div', { class: 'stack', style: 'gap:18px' });
  const sel = h('select', { id: 'planStage', onchange: () => { from = Number(sel.value); picked = true; draw(); } },
    p.stages.map((s, i) => h('option', { value: i }, `${i + 1}. ${s.t}` + (p.done.has(s.id) ? t('（已完成）') : ''))));
  sel.value = String(from);

  // 從選的階段開始，把還沒做的步驟照順序放進時間裡，至少會有一步
  const makePlan = () => {
    const plan = [];
    let used = 0;
    for (let i = from; i < p.stages.length; i++) {
      const s = p.stages[i];
      const replay = picked && i === from && p.done.has(s.id);
      if (p.done.has(s.id) && !replay) continue;
      for (let k = 0; k < s.steps.length; k++) {
        if (!replay && p.stepDone(s, k)) continue;
        const m = s.steps[k].m;
        if (used && used + m > mins) return { plan, used };
        if (!plan.length || plan[plan.length - 1].s !== s) plan.push({ s, ks: [] });
        plan[plan.length - 1].ks.push(k);
        used += m;
        if (used >= mins) return { plan, used };
      }
    }
    return { plan, used };
  };
  const draw = () => {
    chips.replaceChildren(...PLAN_TIMES.map((m) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(m === mins), onclick: () => { mins = m; save('hc-plan', String(m)); draw(); } },
      m < 60 ? t('{m} 分鐘', { m }) : t('{h} 小時', { h: m / 60 }))));
    const { plan, used } = makePlan();
    if (!plan.length) { result.replaceChildren(h('div', { class: 'card' }, '🎉 ' + t('這款遊戲的路線全部完成了！想重玩可以在上面選一個階段。'))); return; }
    // 打勾後先留在畫面上，下次打開或換時間再重排
    result.replaceChildren(
      h('h2', null, t('照這個順序玩，大約 {m} 分鐘', { m: used })),
      ...plan.map(({ s, ks }) => h('div', { class: 'card stack' },
        h('div', null, h('h3', null, `${p.stages.indexOf(s) + 1}. ${s.t}`), h('p', { class: 'sub' }, s.g)),
        h('ul', { class: 'steps plain' }, ks.map((k) => stepRow(p, s, k, () => {}, s.steps[k].m > mins))),
        h('div', null, h('p', { class: 'label', style: 'margin-bottom:0' }, t('玩之前先看要準備什麼')), h('div', { class: 'need' }, s.need.map((n) => h('span', null, n)))),
        h('div', { class: 'acts' },
          h('button', { class: 'btn small wood', type: 'button', onclick: () => { saveCalc(g, s.make); location.hash = '#/calc'; } }, '🧮 ' + t('算出總共要多少材料')),
          h('button', { class: 'btn small accent', type: 'button', onclick: () => goAsk(s.q) }, t('問 AI：') + s.q)))),
      h('p', { class: 'muted small', style: 'margin:0' }, (state.user ? t('做完一步就打勾，下次會從沒做完的地方接著排。') : t('登入後打勾會存起來，下次會從沒做完的地方接著排。')), ' ', t('時間是大概的估計，實際會依你的熟練度和運氣不同。')),
      h('a', { href: '#/route', class: 'btn secondary block' }, t('看完整路線')));
  };
  draw();
  out.classList.add('narrow');
  out.append(h('div', null, h('h1', null, '⏱️ ' + t('今天玩什麼')), h('p', { class: 'sub' }, gname(g) + t('：') + t('選你有多少時間，幫你排好要做什麼。'))),
    h('div', { class: 'card stack' }, h('div', { class: 'field' }, h('span', null, t('你有多少時間？')), chips),
      h('label', { class: 'field' }, h('span', null, t('從哪個階段開始？')), sel)),
    result);
}

// ---------- 材料計算機 ----------
const itemName = (g, id) => (lang === 'en' && RECIPES[g][id].e) || t(RECIPES[g][id].n); // 同一個中文名在別款遊戲英文不同時，用 e
// want：要做幾個。配方一次可能做出好幾個，所以先算要做幾次
const recipeText = (g, id, want = 1) => {
  const r = RECIPES[g][id];
  const times = Math.ceil(want / (r.out || 1));
  return Object.entries(r.in).map(([k, n]) => `${itemName(g, k)} ×${n * times}`).join(' + ');
};
const calcKey = (g) => 'hc-calc-' + g;
function saveCalc(g, items) { save(calcKey(g), JSON.stringify(items)); }
function loadCalc(g) {
  try {
    return JSON.parse(load(calcKey(g), '[]')).filter(([id, n]) => Object.hasOwn(RECIPES[g], id) && RECIPES[g][id].in && Number.isInteger(n) && n > 0 && n <= 999);
  } catch { return []; }
}

async function viewCalc(out) {
  const g = state.game;
  const items = loadCalc(g);
  const clamp = (n) => Math.min(999, Math.max(1, Math.floor(Number(n)) || 1));
  const sel = h('select', { id: 'calcItem' }, Object.entries(RECIPES[g]).filter(([, r]) => r.in).map(([id]) => h('option', { value: id }, itemName(g, id))));
  const qty = h('input', { id: 'calcQty', type: 'number', min: '1', max: '999', value: '1', inputmode: 'numeric' });
  const chosen = h('div', { class: 'stack' }), result = h('div', { class: 'stack', style: 'gap:18px' });
  const form = h('form', { class: 'card calcform', onsubmit: (e) => {
    e.preventDefault();
    const old = items.find(([id]) => id === sel.value);
    if (old) old[1] = clamp(old[1] + clamp(qty.value)); else items.push([sel.value, clamp(qty.value)]);
    qty.value = '1';
    draw();
  } },
  h('label', { class: 'field' }, h('span', null, t('要做什麼？')), sel),
  h('label', { class: 'field' }, h('span', null, t('數量')), qty),
  h('button', { class: 'btn', type: 'submit' }, t('加入')));

  const draw = () => {
    saveCalc(g, items);
    chosen.replaceChildren(
      h('div', { class: 'spread' }, h('h2', null, t('要做的東西')), items.length ? h('button', { class: 'btn small secondary', type: 'button', onclick: () => { items.length = 0; draw(); } }, t('全部清除')) : null),
      ...(items.length ? items.map((it) => {
        const name = itemName(g, it[0]);
        const step = (d) => () => { if (it[1] + d < 1) items.splice(items.indexOf(it), 1); else it[1] = clamp(it[1] + d); draw(); };
        return h('div', { class: 'card pick' },
          h('div', null, h('b', null, name), h('div', { class: 'muted small' }, recipeText(g, it[0]) + (RECIPES[g][it[0]].out > 1 ? ` → ×${RECIPES[g][it[0]].out}` : ''))),
          h('div', { class: 'qty' }, h('button', { type: 'button', 'aria-label': t('少一個') + ' ' + name, onclick: step(-1) }, '−'), h('span', null, it[1]), h('button', { type: 'button', 'aria-label': t('多一個') + ' ' + name, onclick: step(1) }, '+')));
      }) : [h('div', { class: 'empty' }, t('還沒有選東西。從上面選一個，按「加入」。'))]));
    if (!items.length) { result.replaceChildren(); return; }
    const c = countMaterials(g, items);
    result.replaceChildren(
      h('div', { class: 'card' }, h('h2', null, t('總共要收集')),
        h('ul', { class: 'mats' }, c.raw.map((r) => h('li', null, h('span', null, h('b', null, itemName(g, r.id)), h('small', null, t(RECIPES[g][r.id].h))), h('span', { class: 'num2' }, '×' + r.qty))))),
      h('div', { class: 'card' }, h('h3', null, t('中間要先做')),
        c.crafts.length ? h('ul', { class: 'mats' }, c.crafts.map((r) => h('li', null, h('span', null, h('b', null, itemName(g, r.id)), h('small', null, recipeText(g, r.id))), h('span', { class: 'small muted' }, t('做 {n} 次，得到 {q} 個', { n: r.times, q: r.qty })))))
          : h('p', { class: 'muted small', style: 'margin:8px 0 0' }, t('直接收集就好，不用先做別的東西。')),
        c.station ? h('p', { class: 'note', style: 'margin:12px 0 0' }, c.station === 2 ? t('有些東西第一次做時，要站在煉金引擎旁邊。') : t('有些東西第一次做時，要站在科學機器旁邊。')) : null));
  };
  draw();
  const w = { wiki: WIKI[g].name };
  out.append(h('div', null, h('h1', null, '🧮 ' + t('材料計算機')), h('p', { class: 'sub' }, gname(g) + t('：') + t('選要做的東西，算出總共要收集多少材料。'))),
    form, h('div', { class: 'cols even' }, h('div', { class: 'main' }, chosen), h('div', { class: 'main' }, result)),
    h('p', { class: 'muted small', style: 'margin:0' }, g === 'dst' ? t('配方來自 {wiki}，跟饑荒單機版的數量可能不同。', w) : t('配方來自 {wiki}。每次合成多出來的材料會先算進後面要用的。', w)));
}

// ---------- 我的 ----------
async function viewMe(out) {
  if (!state.user) { out.append(authForms()); return; }
  const u = state.user;
  out.append(h('div', { class: 'spread' },
    h('div', null, h('h1', null, u.username), h('p', { class: 'sub' }, u.role === 'admin' ? t('管理員') : t('一般會員'))),
    h('button', { class: 'btn secondary small', type: 'button', onclick: async () => {
      await api('/api/logout', { method: 'POST', body: {} }).catch(() => {});
      state.user = null; state.chats = emptyChats(); setBell(0); toast(t('已登出')); route();
    } }, t('登出'))));
  if (u.role === 'admin') out.append(h('a', { class: 'btn accent block', href: '#/admin' }, t('管理後台')));
  const favs = h('div', { class: 'stack' }, h('p', { class: 'muted small' }, t('載入中…')));
  const mine = h('div', { class: 'stack' }, h('p', { class: 'muted small' }, t('載入中…')));
  const main = h('div', { class: 'main' }, h('h2', null, t('我的收藏')), favs, h('h2', null, t('我在 {game} 的文章', { game: gname(state.game) })), mine);
  const aside = h('div', { class: 'aside' }, levelCard(), h('div', { class: 'row' },
    h('a', { class: 'btn secondary', href: '#/rank' }, '🏆 ' + t('排行榜')),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => $('#langBtn').click() }, '🌐 ' + t('語言') + t('：') + LANGS[lang])));
  out.append(h('div', { class: 'cols aside-first' }, main, aside), footer());

  api('/api/favorites').then((d) => {
    if (!d.items.length) { favs.replaceChildren(h('div', { class: 'empty' }, t('還沒有收藏。在 AI 回答下面按「☆ 收藏」就會出現在這裡。'))); return; }
    favs.replaceChildren(...d.items.map((f) => {
      const rm = h('button', { class: 'btn small secondary', type: 'button' }, t('移除'));
      const card = h('div', { class: 'card stack' },
        h('div', { class: 'spread' }, h('span', { class: 'tag' }, gname(f.game)), rm),
        h('b', null, f.question), h('div', { class: 'body small' }, f.answer),
        f.sources.length ? h('div', { class: 'small' }, f.sources.map((s) => {
          const url = safeUrl(s.url); return url ? h('a', { href: url, target: '_blank', rel: 'noopener', style: 'margin-right:10px' }, '📄 ' + s.page) : null;
        })) : null);
      rm.addEventListener('click', async () => {
        try { await api(`/api/favorites/${f.id}`, { method: 'DELETE' }); card.remove(); toast(t('已移除')); } catch (e) { toast(e.message); }
      });
      return card;
    }));
  }).catch((e) => favs.replaceChildren(h('p', { class: 'err' }, e.message)));

  api(`/api/posts?game=${state.game}&mine=1`).then((d) => {
    mine.replaceChildren(...(d.items.length ? d.items.map(postCard) : [h('div', { class: 'empty' }, t('還沒有發過文章。'))]));
  }).catch((e) => mine.replaceChildren(h('p', { class: 'err' }, e.message)));
}

function authForms() {
  let mode = 'login';
  const wrap = h('div', { class: 'stack', style: 'gap:16px' });
  const draw = () => {
    const name = h('input', { id: 'authName', type: 'text', autocomplete: 'username', maxlength: '16', required: true });
    const pw = h('input', { id: 'authPw', type: 'password', autocomplete: mode === 'login' ? 'current-password' : 'new-password', maxlength: '100', required: true });
    const err = h('p', { class: 'err' });
    const btn = h('button', { class: 'btn block', type: 'submit' }, mode === 'login' ? t('登入') : t('註冊並登入'));
    wrap.replaceChildren(
      h('div', null, h('h1', null, mode === 'login' ? t('登入') : t('註冊會員')), h('p', { class: 'sub' }, mode === 'login' ? t('用註冊時的暱稱和密碼登入。') : t('只要暱稱和密碼，十秒完成。'))),
      h('form', { class: 'stack', onsubmit: async (e) => {
        e.preventDefault(); err.textContent = ''; btn.disabled = true;
        try {
          const r = await api(mode === 'login' ? '/api/login' : '/api/register', { method: 'POST', body: { username: name.value.trim(), password: pw.value } });
          state.user = r.user; refreshUser(); toast(mode === 'login' ? t('歡迎回來！') : t('註冊成功！'));
          location.hash = state.afterLogin || '#/home'; state.afterLogin = null; route();
        } catch (x) { err.textContent = x.message; btn.disabled = false; }
      } },
      h('label', { class: 'field' }, h('span', null, t('暱稱')), name, mode === 'register' ? h('small', { class: 'muted' }, t('2–16 個字，會顯示在論壇上')) : null),
      h('label', { class: 'field' }, h('span', null, t('密碼')), pw, mode === 'register' ? h('small', { class: 'muted' }, t('至少 6 個字')) : null),
      err, btn),
      h('button', { class: 'btn secondary block', type: 'button', onclick: () => { mode = mode === 'login' ? 'register' : 'login'; draw(); } },
        mode === 'login' ? t('還沒有帳號？註冊') : t('已經有帳號？登入')));
  };
  draw();
  return wrap;
}

// ---------- 通知 ----------
async function viewNotices(out) {
  if (!state.user) { out.append(h('h1', null, t('通知')), needLogin()); return; }
  const d = await api('/api/notifications');
  out.append(h('h1', null, t('通知')));
  if (!d.items.length) out.append(h('div', { class: 'empty' }, t('還沒有通知。有人回覆你、你的答案被選為最佳解答、Bug 狀態更新時都會通知你。')));
  else out.append(h('div', { class: 'stack' }, d.items.map((n) => h('a', { class: n.read ? 'notice-item' : 'notice-item unread', href: n.link.startsWith('#/') ? n.link : '#/home' },
    h('div', null, n.text), h('div', { class: 'muted small' }, timeAgo(n.created_at))))));
  if (d.items.some((n) => !n.read)) api('/api/notifications/read', { method: 'POST', body: {} }).then(() => setBell(0)).catch(() => {});
}

// ---------- 管理後台 ----------
async function viewAdmin(out) {
  if (!state.user || state.user.role !== 'admin') { out.append(h('div', { class: 'card' }, t('只有管理員可以看這一頁。'))); return; }
  const d = await api('/api/admin');
  out.append(h('a', { href: '#/me', class: 'small' }, t('‹ 回我的')), h('h1', null, t('管理後台')),
    h('div', { class: 'stat' }, h('div', null, h('b', null, d.users), t('會員')), h('div', null, h('b', null, d.posts), t('文章')), h('div', null, h('b', null, d.openBugs.length), t('待處理 Bug'))));

  out.append(h('h2', null, t('待處理的 Bug 回報')));
  out.append(d.openBugs.length ? h('div', { class: 'stack' }, d.openBugs.map((b) => h('a', { class: 'post', href: `#/post/${b.id}` },
    h('div', { class: 'row', style: 'gap:6px' }, h('span', { class: 'tag' }, gname(b.game)), h('span', { class: 'tag bug' }, t(BUG_TYPES[b.bug_type])), h('span', { class: `status ${b.bug_status}` }, t(BUG_STATUS[b.bug_status]))),
    h('div', { class: 't', style: 'margin-top:6px' }, b.title), h('div', { class: 'meta' }, h('span', null, b.username), h('span', null, timeAgo(b.created_at))))))
    : h('div', { class: 'empty' }, t('目前沒有待處理的 Bug。')));

  out.append(h('h2', null, t('待收進 AI 的玩家答案（{n}）', { n: d.pendingKb.length })));
  out.append(d.pendingKb.length ? h('div', { class: 'stack' }, d.pendingKb.map((k) => {
    const btn = h('button', { class: 'btn small accent', type: 'button' }, t('收進 AI 資料庫'));
    const card = h('div', { class: 'card stack' }, h('div', { class: 'row', style: 'gap:6px' }, h('span', { class: 'tag' }, gname(k.game)), h('a', { href: `#/post/${k.id}`, class: 'small' }, t('看文章'))),
      h('b', null, k.ref_question || k.title), h('div', { class: 'body small' }, k.username + t('：') + k.answer), h('div', { class: 'acts' }, btn));
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try { await api(`/api/posts/${k.id}/kb`, { method: 'POST', body: {} }); card.replaceChildren(h('span', { class: 'muted small' }, t('✓ 已收進 AI 資料庫'))); }
      catch (e) { toast(e.message); btn.disabled = false; }
    });
    return card;
  })) : h('p', { class: 'muted small', style: 'margin:0' }, t('目前沒有。懸賞提問被選出最佳解答後會出現在這裡。')));

  out.append(h('h2', null, t('檢舉（{n}）', { n: d.flags.length })));
  out.append(d.flags.length ? h('div', { class: 'stack' }, d.flags.map((f) => {
    const card = h('div', { class: 'card stack small' },
      h('div', null, h('b', null, f.target_type === 'post' ? t('文章') : t('回覆')), t('：') + (f.preview || t('（已刪除）'))),
      h('div', { class: 'muted' }, t('原因：{r}（{who}，{when}）', { r: f.reason, who: f.reporter, when: timeAgo(f.created_at) })));
    const act = (action) => async () => {
      try { await api(`/api/admin/flags/${f.id}`, { method: 'POST', body: { action } }); card.replaceChildren(h('span', { class: 'muted' }, action === 'delete' ? t('✓ 已刪除內容') : t('✓ 已略過'))); }
      catch (e) { toast(e.message); }
    };
    card.append(h('div', { class: 'acts' },
      f.post_id ? h('a', { class: 'btn small secondary', href: `#/post/${f.post_id}` }, t('查看')) : null,
      h('button', { class: 'btn small danger', type: 'button', onclick: act('delete') }, t('刪除內容')),
      h('button', { class: 'btn small secondary', type: 'button', onclick: act('dismiss') }, t('沒問題，略過'))));
    return card;
  })) : h('p', { class: 'muted small', style: 'margin:0' }, t('目前沒有檢舉。')));

  out.append(h('h2', null, t('AI 使用量（每天）')));
  out.append(d.aiUsage.length ? h('div', { class: 'card small' }, d.aiUsage.map((u) => h('div', { class: 'spread' }, h('span', null, u.day), h('b', null, t('{n} 題', { n: u.n }))))) : h('p', { class: 'muted small', style: 'margin:0' }, t('還沒有人問過 AI。')));

  out.append(h('h2', null, t('wiki 攻略資料庫')));
  const kbBox = h('div', { class: 'card stack small' });
  const drawKb = (kb) => {
    kbBox.replaceChildren(
      h('div', null, t('資料版本：{v}', { v: kb.version || t('尚未匯入') })),
      kb.generated ? h('div', null, t('最後抓取：{d}', { d: new Date(kb.generated).toLocaleString(locale()) })) : null,
      ...(kb.games || []).map((x) => h('div', null, t('{game}：{p} 頁，{c} 段', { game: gname(x.game), p: x.pages, c: x.chunks }))));
  };
  drawKb(d.kb);
  const log = h('p', { class: 'muted small', style: 'margin:0' }, t('網站每分鐘會自動匯入一小部分新的 wiki 資料，也可以按下面的按鈕馬上匯入。'));
  const btn = h('button', { class: 'btn block', type: 'button' }, t('立即匯入 wiki 資料'));
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      for (let i = 0; i < 300; i++) {
        const r = await api('/api/admin/import', { method: 'POST', body: {} });
        if (r.message) { log.textContent = r.message; break; }
        log.textContent = r.done ? t('匯入完成！') : t('匯入中…（檔案 {f}/{n}，更新 {c} 頁）', { f: r.progress.file, n: r.progress.files, c: r.progress.changed });
        if (r.done) break;
      }
      drawKb((await api('/api/admin')).kb);
    } catch (e) { log.textContent = e.message; }
    btn.disabled = false;
  });
  out.append(kbBox, log, btn);
}

applyStatic();
route();
