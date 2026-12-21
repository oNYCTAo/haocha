// 好查攻略 前端（單頁 App）。所有使用者內容都用 textContent 放進畫面，避免被插入程式碼。

const GAMES = { mc: 'Minecraft', dst: '饑荒聯機版' };
const CATEGORIES = { guide: '攻略分享', help: '求助', chat: '心得閒聊', bug: 'Bug 回報' };
const BUG_TYPES = { wrong: '攻略錯誤', outdated: '攻略過期', app: 'App 問題' };
const BUG_STATUS = { open: '待處理', doing: '處理中', fixed: '已修正', rejected: '不處理' };
const HOT = {
  mc: ['工作台怎麼做？', '鑽石在哪一層最多？', '地獄傳送門怎麼做？', '終界龍怎麼打？', '鞘翅在哪裡拿？'],
  dst: ['烹飪鍋怎麼做？', '理智太低怎麼辦？', '冬天要怎麼保暖？', '鹿角怪怎麼打？', '肉丸要放什麼？'],
};
const WIKI = {
  mc: { name: 'Minecraft Wiki', url: 'https://minecraft.wiki/', license: 'CC BY-NC-SA 3.0', zh: '中文 Minecraft Wiki', zhUrl: 'https://zh.minecraft.wiki/', official: 'Minecraft 官方更新日誌' },
  dst: { name: "Don't Starve Wiki", url: 'https://dontstarve.wiki.gg/', license: 'CC BY-SA 4.0', zh: '饑荒中文 Wiki', zhUrl: 'https://dontstarve.wiki.gg/zh/', official: '饑荒聯機版官方更新公告' },
};

const state = {
  game: load('hc-game', 'mc'),
  user: null,
  userLoaded: false,
  chats: { mc: [], dst: [] },  // 每款遊戲各自的對話
  asking: false,
  pendingBug: null,            // 從回答按「回報錯誤」帶過來的內容
};
if (!GAMES[state.game]) state.game = 'mc';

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
      else if (k === 'html') throw new Error('不使用 html');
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
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', '#F2994A'); s.setAttribute('stroke-width', '2.6'); s.setAttribute('stroke-linecap', 'round');
  const c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', '10.5'); c.setAttribute('cy', '10.5'); c.setAttribute('r', '6');
  const p = document.createElementNS(ns, 'path'); p.setAttribute('d', 'M15 15l5 5');
  s.append(c, p); span.append(s);
  return span;
}

function safeUrl(u) { return typeof u === 'string' && /^https:\/\//.test(u) ? u : null; }

function timeAgo(ms) {
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60) return '剛剛';
  if (s < 3600) return `${Math.floor(s / 60)} 分鐘前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小時前`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} 天前`;
  return new Date(ms).toLocaleDateString('zh-TW');
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

async function api(path, { method = 'GET', body } = {}) {
  const opt = { method, headers: {} };
  if (body !== undefined) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
  let res;
  try { res = await fetch(path, opt); } catch { throw new Error('網路連線有問題，請再試一次'); }
  let data = {};
  try { data = await res.json(); } catch { /* 沒有內容 */ }
  if (!res.ok) {
    const e = new Error(data.error || `發生錯誤（${res.status}）`);
    e.status = res.status;
    throw e;
  }
  return data;
}

async function refreshUser() {
  try { const r = await api('/api/me'); state.user = r.user; setBell(r.unread || 0); } catch { state.user = null; }
  state.userLoaded = true;
}

function setBell(n) {
  const bell = $('#bell');
  bell.hidden = !state.user;
  const c = $('#bellCount');
  c.textContent = n > 99 ? '99+' : String(n);
  c.hidden = !n;
  bell.setAttribute('aria-label', n ? `通知（${n} 則未讀）` : '通知');
}

function needLogin(msg = '登入後才能使用這個功能') {
  return h('div', { class: 'card stack' },
    h('p', { style: 'margin:0' }, msg),
    h('a', { class: 'btn', href: '#/me' }, '登入或註冊'));
}

// ---------- 遊戲切換 ----------
function setGame(g) {
  if (!GAMES[g]) return;
  state.game = g; save('hc-game', g);
  $('#gameName').textContent = GAMES[g];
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
  if (b) { setGame(b.dataset.game); toast('已切換到 ' + GAMES[b.dataset.game]); return; }
  if (e.target.id === 'sheet') $('#sheet').hidden = true;
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#sheet').hidden = true; });

// ---------- 路由 ----------
const routes = [
  [/^\/home$/, viewHome, 'home'],
  [/^\/ask$/, viewAsk, 'ask'],
  [/^\/forum$/, viewForum, 'forum'],
  [/^\/post\/(\d+)$/, viewPost, 'forum'],
  [/^\/new$/, viewNewPost, 'forum'],
  [/^\/route$/, viewRoute, 'route'],
  [/^\/me$/, viewMe, 'me'],
  [/^\/admin$/, viewAdmin, 'me'],
  [/^\/notices$/, viewNotices, 'me'],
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
  $('#gameName').textContent = GAMES[state.game];
  if (!state.userLoaded) await refreshUser();
  else if (state.user) api('/api/me').then((r) => setBell(r.unread || 0)).catch(() => {});
  else setBell(0);
  const view = $('#view');
  const out = h('div', { class: 'stack', style: 'gap:18px' });
  try {
    await fn(out, ...path.match(re).slice(1));
  } catch (e) {
    out.replaceChildren(h('div', { class: 'card' }, e.message || '載入失敗'));
  }
  if (id !== renderId) return; // 使用者已經切到別頁
  view.replaceChildren(...out.childNodes);
  if (fn !== viewAsk) window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

// ---------- 首頁 ----------
async function viewHome(out) {
  const g = state.game;
  const input = h('input', { id: 'homeQ', type: 'text', placeholder: `例如：${HOT[g][0]}`, autocomplete: 'off', 'aria-label': '輸入問題', maxlength: '300' });
  const form = h('form', { class: 'askbox', onsubmit: (e) => { e.preventDefault(); goAsk(input.value); } },
    input, h('button', { class: 'iconbtn', type: 'submit', 'aria-label': '送出問題' }, svgIcon(SEND)));
  out.append(
    h('div', null,
      h('h1', null, state.user ? `${state.user.username}，今天卡在哪裡？` : '今天卡在哪裡？'),
      h('p', { class: 'sub' }, `問一句，AI 幫你從 wiki 和官方公告找答案。`)),
    form,
    h('div', null, h('p', { class: 'label' }, '熱門提問'),
      h('div', { class: 'chips' }, HOT[g].map((q, i) => h('button', { class: 'chip', type: 'button', onclick: () => goAsk(q) }, h('span', { class: 'n' }, i + 1), q)))),
  );
  const latest = h('div', { class: 'stack' }, h('p', { class: 'muted small' }, '載入中…'));
  out.append(h('div', null, h('div', { class: 'spread' }, h('p', { class: 'label', style: 'margin:0' }, '論壇最新文章'), h('a', { href: '#/forum', class: 'small' }, '看全部')), h('div', { style: 'height:10px' }), latest));
  api(`/api/posts?game=${g}`).then((d) => {
    latest.replaceChildren(...(d.items.length ? d.items.slice(0, 3).map(postCard) : [h('div', { class: 'empty' }, '還沒有人發文，來當第一個吧！')]));
  }).catch(() => latest.replaceChildren(h('p', { class: 'muted small' }, '論壇暫時載入不了')));
  out.append(footer());
}

function footer() {
  const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
  return h('p', { class: 'foot' },
    '攻略內容整理自 ', link(WIKI.mc.url, 'Minecraft Wiki'), '、', link(WIKI.mc.zhUrl, '中文 Minecraft Wiki'), '（CC BY-NC-SA 3.0）、',
    link(WIKI.dst.url, "Don't Starve Wiki"), '、', link(WIKI.dst.zhUrl, '饑荒中文 Wiki'), '（CC BY-SA 4.0），',
    '以及 Minecraft 與饑荒的官方更新公告（只摘錄重點並附原文連結）。', h('br'),
    '好查攻略是學生期末專題，與遊戲公司無關。');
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
    out.append(h('h1', null, `${GAMES[g]} 攻略問答`), needLogin('登入後就能問 AI，註冊只要暱稱和密碼。'));
    return;
  }
  const msgs = h('div', { class: 'msgs', id: 'msgs', 'aria-live': 'polite' });
  const chat = state.chats[g];
  if (!chat.length) {
    msgs.append(h('div', { class: 'bot' }, h('div', { class: 'who' }, logoMini(), '好查攻略 AI'),
      h('div', null, `嗨！想查${GAMES[g]}的什麼？我會從 ${WIKI[g].name}、${WIKI[g].zh} 和官方更新公告找答案並附上出處。也可以按 📷 傳遊戲截圖問我。`),
      h('div', { class: 'chips' }, HOT[g].slice(0, 3).map((q) => h('button', { class: 'chip', type: 'button', onclick: () => send(q) }, q)))));
  }
  for (const m of chat) msgs.append(m.role === 'user' ? userBubble(m.text, m.image) : answerCard(m.q, m.data));

  let image = null;
  const preview = h('div', { class: 'imgprev', hidden: true });
  const file = h('input', { id: 'askImg', type: 'file', accept: 'image/*', hidden: true });
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    file.value = '';
    if (!f) return;
    try {
      image = await shrinkImage(f);
      preview.replaceChildren(h('img', { src: image, alt: '要問的截圖' }),
        h('span', null, '已附上截圖'), h('button', { class: 'btn small secondary', type: 'button', onclick: () => { image = null; preview.hidden = true; } }, '移除'));
      preview.hidden = false;
    } catch (e) { toast(e.message); }
  });
  const camBtn = h('button', { class: 'iconbtn ghost', type: 'button', 'aria-label': '附上遊戲截圖', onclick: () => file.click() }, svgIcon(CAMERA));
  const input = h('input', { id: 'askQ', type: 'text', placeholder: '輸入問題，或附上截圖…', autocomplete: 'off', 'aria-label': '輸入問題', maxlength: '300' });
  const btn = h('button', { class: 'iconbtn', type: 'submit', 'aria-label': '送出問題' }, svgIcon(SEND));
  const form = h('form', { class: 'askbox', onsubmit: (e) => { e.preventDefault(); const v = input.value; input.value = ''; const img = image; image = null; preview.hidden = true; send(v, img); } }, camBtn, input, btn, file);
  out.append(h('h1', null, `${GAMES[g]} 攻略問答`), msgs, h('div', { class: 'composer' }, preview, form));

  async function send(q, img) {
    q = (q || '').trim();
    if ((!q && !img) || state.asking) return;
    if (q.length > 300) { toast('問題最多 300 個字'); return; }
    state.asking = true; btn.disabled = true;
    const box = $('#msgs') || msgs;
    const shownQ = q || '（看這張截圖）';
    chat.push({ role: 'user', text: shownQ, image: img });
    box.append(userBubble(shownQ, img));
    const live = h('div', { class: 'bot' }, h('div', { class: 'who' }, logoMini(), '好查攻略 AI'));
    const status = h('div', { class: 'typing inline' }, h('i'), h('i'), h('i'), h('span', null, '正在查 wiki 攻略…'));
    const body = h('div', { class: 'livebody' });
    live.append(status, body);
    box.append(live);
    live.scrollIntoView({ block: 'end', behavior: 'smooth' });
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
    if (!data) data = { error: '連線中斷了，請再試一次' };
    chat.push({ role: 'bot', q: q || '（截圖）', data });
    const card = answerCard(q || '（截圖）', data);
    live.replaceWith(card);
    card.scrollIntoView({ block: 'start', behavior: 'smooth' });
    state.asking = false; btn.disabled = false;
  }
  if (state.queued) { const q = state.queued; state.queued = null; setTimeout(() => send(q), 0); }
}

function userBubble(text, img) {
  return h('div', { class: 'me' }, img ? h('img', { src: img, alt: '附上的截圖', class: 'shot' }) : null, text);
}

// 讀取伺服器送來的串流事件
async function streamAsk(payload, handlers) {
  const res = await fetch('/api/ask/stream', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  if (!res.ok || !res.body) {
    let msg = `發生錯誤（${res.status}）`;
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
    if (/^(出處|時間|版本|進度)[:：]/.test(line)) continue;
    const m1 = line.match(/^摘要[:：]\s*(.*)$/);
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
async function shrinkImage(file) {
  if (!/^image\//.test(file.type)) throw new Error('請選擇圖片檔');
  if (file.size > 15e6) throw new Error('圖片太大了');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('讀不到這張圖片')); i.src = url; });
    const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}

function plainAnswer(d) {
  if (!d || d.error) return '';
  return [d.summary, ...(d.steps || [])].filter(Boolean).join('\n');
}

function answerCard(q, d) {
  const card = h('div', { class: 'bot' }, h('div', { class: 'who' }, logoMini(), d && d.mode === 'search' ? '好查攻略 · 一般搜尋' : '好查攻略 AI'));
  if (!d || d.error) {
    card.append(h('div', null, (d && d.error) || '發生錯誤，請再試一次。'));
    return card;
  }
  if (d.notice) card.append(h('div', { class: 'note' }, d.notice));
  if (d.seen) card.append(h('div', { class: 'muted small' }, `👀 截圖裡看到：${d.seen}`));
  card.append(h('div', { class: 'sum' }, d.summary || '（沒有內容）'));
  if (d.steps && d.steps.length) card.append(h('ol', null, d.steps.map((s) => h('li', null, s))));
  if (d.excerpts && d.excerpts.length) {
    for (const x of d.excerpts) card.append(h('div', { class: 'excerpt' }, h('b', null, `[${x.n}] ${x.page}${x.heading ? ' › ' + x.heading : ''}`), h('br'), x.text));
  }
  const chips = h('div', { class: 'row' });
  if (d.time) chips.append(h('span', { class: 'pill' }, `⏱ ${d.time}（AI 估計）`));
  if (chips.childNodes.length) card.append(chips);
  if (d.progress_note) card.append(h('div', { class: 'note ok' }, h('b', null, '依你的進度：'), d.progress_note));
  if (d.version_note) card.append(h('div', { class: 'note' }, h('b', null, '版本提醒：'), d.version_note));
  if (d.sources && d.sources.length) {
    const used = [...new Map(d.sources.map((s) => [s.source || '', s])).values()].filter((s) => s.source);
    card.append(h('div', { class: 'src' },
      h('div', { class: 'label', style: 'margin:0' }, '出處：' + used.map((s) => `${s.source}${s.license && s.license !== '玩家提供' ? `（${s.license}）` : ''}`).join('、')),
      d.sources.map((s) => {
        const url = safeUrl(s.url);
        const icon = s.kind === 'community' ? '🧑‍🤝‍🧑' : s.kind === 'official' ? '📢' : s.kind === 'zh' ? '📘' : '📄';
        const name = s.kind === 'community' || s.kind === 'zh' || s.kind === 'official' ? s.heading : s.page + (s.heading ? ' › ' + s.heading : '');
        const note = s.kind === 'community' ? '玩家提供' : s.kind === 'official' ? '官方公告' : s.fetched ? `資料日期 ${s.fetched}` : '';
        return h('div', null, url ? h('a', { href: url, target: s.community ? null : '_blank', rel: 'noopener' }, `${icon} ${name}`) : `${icon} ${name}`,
          note ? h('span', { class: 'muted small' }, `　${note}`) : null);
      })));
  }
  if (d.found && !d.off_topic) {
    const favBtn = h('button', { class: 'btn small secondary', type: 'button' }, '☆ 收藏');
    favBtn.addEventListener('click', async () => {
      favBtn.disabled = true;
      try {
        await api('/api/favorites', { method: 'POST', body: { game: state.game, question: q, answer: plainAnswer(d) || d.summary, sources: (d.sources || []).map((s) => ({ page: s.community ? s.heading : s.page, url: s.url })) } });
        favBtn.textContent = '★ 已收藏'; toast('已加入收藏');
      } catch (e) { favBtn.disabled = false; toast(e.message); }
    });
    const bugBtn = h('button', { class: 'btn small secondary', type: 'button', onclick: () => {
      state.pendingBug = { question: q, answer: plainAnswer(d) || d.summary };
      location.hash = '#/new';
    } }, '⚑ 回報錯誤');
    card.append(h('div', { class: 'acts' }, favBtn, bugBtn));
  } else if (!d.off_topic && q && q !== '（截圖）') {
    // 找不到答案：發起懸賞提問
    const bountyBtn = h('button', { class: 'btn small accent', type: 'button' }, '🙋 發起懸賞提問，請玩家幫忙');
    bountyBtn.addEventListener('click', async () => {
      bountyBtn.disabled = true;
      try {
        const r = await api('/api/bounty', { method: 'POST', body: { game: state.game, question: q, plan: d.plan || {} } });
        toast('已發到論壇，有人回答會通知你');
        location.hash = `#/post/${r.id}`;
      } catch (e) { bountyBtn.disabled = false; toast(e.message); }
    });
    card.append(h('p', { class: 'muted small', style: 'margin:0' }, '玩家的回答被選為最佳解答、經管理員確認後，會收進 AI 資料庫。'), h('div', { class: 'acts' }, bountyBtn));
  }
  return card;
}

// ---------- 論壇 ----------
function postCard(p) {
  return h('a', { class: 'post', href: `#/post/${p.id}` },
    h('div', { class: 'row', style: 'gap:6px' },
      p.bounty ? h('span', { class: 'tag bounty' }, '🙋 懸賞') : null,
      h('span', { class: p.category === 'bug' ? 'tag bug' : 'tag' }, CATEGORIES[p.category] || p.category),
      p.category === 'bug' && p.bug_status ? h('span', { class: `status ${p.bug_status}` }, BUG_STATUS[p.bug_status]) : null,
      p.best_reply_id ? h('span', { class: 'status fixed' }, '✓ 已解決') : null,
      p.kb_status === 'added' ? h('span', { class: 'status fixed' }, '已收進 AI') : null),
    h('div', { class: 't', style: 'margin-top:6px' }, p.title),
    p.preview && !p.bounty ? h('div', { class: 'p' }, p.preview) : null,
    h('div', { class: 'meta' }, h('span', null, p.username), h('span', null, timeAgo(p.created_at)),
      h('span', null, `💬 ${p.reply_count}`), h('span', null, `👍 ${p.like_count}`)));
}

async function viewForum(out) {
  const g = state.game;
  const cat = state.forumCat || '';
  out.append(h('div', null, h('h1', null, `${GAMES[g]} 論壇`), h('p', { class: 'sub' }, '分享攻略、發問、回答懸賞，或回報攻略和 App 的問題。')));
  const chips = h('div', { class: 'chips' },
    [['', '全部'], ['bounty', '🙋 懸賞'], ...Object.entries(CATEGORIES)].map(([k, v]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(k === cat), onclick: () => { state.forumCat = k; route(); } }, v)));
  out.append(chips);
  const qs = `/api/posts?game=${g}${cat === 'bounty' ? '&bounty=1' : cat ? '&category=' + cat : ''}`;
  const list = h('div', { class: 'stack' });
  const d = await api(qs);
  if (!d.items.length) list.append(h('div', { class: 'empty' }, cat === 'bounty' ? '目前沒有懸賞提問。AI 答不出來的問題會出現在這裡。' : cat ? `「${CATEGORIES[cat]}」還沒有文章。` : '還沒有人發文，來當第一個吧！'));
  else list.append(...d.items.map(postCard));
  if (d.more) {
    let last = d.items[d.items.length - 1].id;
    const more = h('button', { class: 'btn secondary block', type: 'button' }, '載入更多');
    more.addEventListener('click', async () => {
      more.disabled = true;
      const n = await api(`${qs}&before=${last}`);
      more.before(...n.items.map(postCard));
      if (n.items.length) last = n.items[n.items.length - 1].id;
      if (!n.more) more.remove(); else more.disabled = false;
    });
    list.append(more);
  }
  out.append(list, h('a', { class: 'btn fab', href: '#/new' }, '＋ 發文'));
}

// 檢舉：在按鈕旁邊展開選原因
function flagButton(type, id) {
  const wrap = h('span', { class: 'row', style: 'gap:6px' });
  const btn = h('button', { class: 'btn small ghost', type: 'button' }, '檢舉');
  btn.addEventListener('click', () => {
    if (!state.user) { toast('登入後才能檢舉'); return; }
    const sel = h('select', { 'aria-label': '檢舉原因', class: 'mini-select' }, ['廣告或洗版', '不雅或攻擊言論', '錯誤或誤導的攻略', '其他'].map((r) => h('option', { value: r }, r)));
    const ok = h('button', { class: 'btn small danger', type: 'button' }, '送出');
    ok.addEventListener('click', async () => {
      ok.disabled = true;
      try { await api('/api/flags', { method: 'POST', body: { type, id, reason: sel.value } }); wrap.replaceChildren(h('span', { class: 'muted small' }, '已檢舉，管理員會處理')); }
      catch (e) { toast(e.message); ok.disabled = false; }
    });
    wrap.replaceChildren(sel, ok, h('button', { class: 'btn small secondary', type: 'button', onclick: () => wrap.replaceChildren(btn) }, '取消'));
  });
  wrap.append(btn);
  return wrap;
}

async function viewPost(out, id) {
  const d = await api(`/api/posts/${id}`);
  const p = d.post;
  if (p.game !== state.game) { state.game = p.game; save('hc-game', p.game); $('#gameName').textContent = GAMES[p.game]; }
  const canPick = (p.mine || d.canModerate) && p.kb_status !== 'added';
  out.append(h('a', { href: '#/forum', class: 'small' }, '‹ 回論壇'));
  const likeBtn = h('button', { class: p.liked ? 'btn small accent' : 'btn small secondary', type: 'button' }, `👍 ${p.like_count}`);
  likeBtn.addEventListener('click', async () => {
    if (!state.user) { toast('登入後才能按讚'); return; }
    likeBtn.disabled = true;
    try {
      const r = await api(`/api/posts/${p.id}/like`, { method: 'POST', body: {} });
      likeBtn.textContent = `👍 ${r.like_count}`; likeBtn.className = r.liked ? 'btn small accent' : 'btn small secondary';
    } catch (e) { toast(e.message); }
    likeBtn.disabled = false;
  });
  const head = h('div', { class: 'card stack' },
    h('div', { class: 'row', style: 'gap:6px' },
      p.bounty ? h('span', { class: 'tag bounty' }, '🙋 懸賞提問') : null,
      h('span', { class: p.category === 'bug' ? 'tag bug' : 'tag' }, CATEGORIES[p.category]),
      p.category === 'bug' ? h('span', { class: 'tag' }, BUG_TYPES[p.bug_type] || '') : null,
      p.category === 'bug' ? h('span', { class: `status ${p.bug_status}`, id: 'bugStatus' }, BUG_STATUS[p.bug_status]) : null,
      p.kb_status === 'added' ? h('span', { class: 'status fixed' }, '已收進 AI 資料庫') : null),
    h('h2', null, p.bounty && p.ref_question ? p.ref_question : p.title),
    h('div', { class: 'meta', style: 'margin-top:0' }, h('span', null, p.username), h('span', null, timeAgo(p.created_at))),
    h('div', { class: 'body' }, p.body));
  if (p.ref_question && !p.bounty) {
    head.append(h('div', { class: 'note' }, h('b', null, '回報的 AI 回答'), h('br'), `問題：${p.ref_question}`, h('br'), p.ref_answer || ''));
  }
  const actions = h('div', { class: 'acts' }, likeBtn);
  if (p.mine || d.canModerate) {
    actions.append(h('button', { class: 'btn small danger', type: 'button', onclick: () => confirmDelete(actions, async () => {
      await api(`/api/posts/${p.id}`, { method: 'DELETE' }); toast('文章已刪除'); location.hash = '#/forum';
    }) }, '刪除文章'));
  }
  if (!p.mine) actions.append(flagButton('post', p.id));
  head.append(actions);
  if (p.category === 'bug' && d.canModerate) {
    const sel = h('select', { id: 'statusSel', 'aria-label': '處理狀態' }, Object.entries(BUG_STATUS).map(([k, v]) => {
      const o = h('option', { value: k }, v); if (k === p.bug_status) o.selected = true; return o;
    }));
    sel.addEventListener('change', async () => {
      try {
        await api(`/api/posts/${p.id}/status`, { method: 'POST', body: { status: sel.value } });
        const b = $('#bugStatus'); if (b) { b.textContent = BUG_STATUS[sel.value]; b.className = `status ${sel.value}`; }
        toast('狀態已更新，已通知回報的人');
      } catch (e) { toast(e.message); }
    });
    head.append(h('label', { class: 'field' }, h('span', null, '管理員：更新處理狀態'), sel));
  }
  if (d.canModerate && p.best_reply_id && p.kb_status !== 'added') {
    const kbBtn = h('button', { class: 'btn accent', type: 'button' }, '把最佳解答收進 AI 資料庫');
    kbBtn.addEventListener('click', async () => {
      kbBtn.disabled = true;
      try { await api(`/api/posts/${p.id}/kb`, { method: 'POST', body: {} }); toast('已收進 AI 資料庫'); route(); }
      catch (e) { toast(e.message); kbBtn.disabled = false; }
    });
    head.append(h('div', { class: 'note ok' }, '管理員：確認最佳解答正確後，收進資料庫，之後 AI 就能用它回答。'), kbBtn);
  }
  out.append(head);

  const sorted = [...d.replies].sort((a, b) => (b.id === p.best_reply_id) - (a.id === p.best_reply_id));
  const replies = h('div', { class: 'card' });
  if (!sorted.length) replies.append(h('p', { class: 'muted', style: 'margin:0' }, p.bounty ? '還沒有人回答，知道答案就來幫忙吧！' : '還沒有回覆。'));
  for (const r of sorted) {
    const isBest = r.id === p.best_reply_id;
    const tools = h('div', { class: 'row', style: 'gap:6px' });
    if (canPick && !isBest && !r.mine) {
      tools.append(h('button', { class: 'btn small accent', type: 'button', onclick: async (e) => {
        e.target.disabled = true;
        try { await api(`/api/posts/${p.id}/best`, { method: 'POST', body: { reply_id: r.id } }); toast('已選為最佳解答'); route(); }
        catch (x) { toast(x.message); e.target.disabled = false; }
      } }, '✓ 選為最佳解答'));
    }
    if (r.mine || d.canModerate) {
      tools.append(h('button', { class: 'btn small secondary', type: 'button', onclick: () => confirmDelete(tools, async () => {
        await api(`/api/replies/${r.id}`, { method: 'DELETE' }); toast('回覆已刪除'); route();
      }) }, '刪除'));
    }
    if (!r.mine) tools.append(flagButton('reply', r.id));
    replies.append(h('div', { class: isBest ? 'reply best' : 'reply' },
      isBest ? h('div', { class: 'bestlabel' }, '✓ 最佳解答') : null,
      h('div', { class: 'meta', style: 'margin:0' }, h('b', null, r.username), h('span', null, timeAgo(r.created_at))),
      h('div', { class: 'body' }, r.body), tools));
  }
  out.append(h('h2', null, `${p.bounty ? '回答' : '回覆'}（${d.replies.length}）`), replies);

  if (state.user) {
    const ta = h('textarea', { id: 'replyBody', maxlength: '1500', placeholder: p.bounty ? '寫下你的答案，越清楚越好…' : '寫下你的回覆…', style: 'min-height:80px' });
    const err = h('p', { class: 'err' });
    const sendBtn = h('button', { class: 'btn', type: 'submit' }, p.bounty ? '送出答案' : '送出回覆');
    out.append(h('form', { class: 'stack', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = ''; sendBtn.disabled = true;
      try { await api(`/api/posts/${p.id}/replies`, { method: 'POST', body: { body: ta.value } }); toast('已送出'); route(); }
      catch (x) { err.textContent = x.message; sendBtn.disabled = false; }
    } }, h('label', { class: 'field' }, h('span', null, p.bounty ? '我知道答案' : '回覆'), ta), err, sendBtn));
  } else {
    out.append(needLogin('登入後就能回覆和按讚。'));
  }
}

// 頁面上的確認步驟（不用瀏覽器的 confirm 視窗）
function confirmDelete(container, action) {
  if (container.querySelector('.confirm')) return;
  const box = h('span', { class: 'confirm row' }, h('span', { class: 'small' }, '確定刪除？'),
    h('button', { class: 'btn small danger', type: 'button', onclick: async () => { try { await action(); } catch (e) { toast(e.message); } } }, '刪除'),
    h('button', { class: 'btn small secondary', type: 'button', onclick: () => box.remove() }, '取消'));
  container.append(box);
}

async function viewNewPost(out) {
  const g = state.game;
  if (!state.user) { out.append(h('h1', null, '發表文章'), needLogin('登入後才能發文。')); return; }
  const bug = state.pendingBug;
  const catSel = h('select', { id: 'postCat' }, Object.entries(CATEGORIES).map(([k, v]) => {
    const o = h('option', { value: k }, v); if (bug ? k === 'bug' : k === 'guide') o.selected = true; return o;
  }));
  const typeSel = h('select', { id: 'bugType' }, Object.entries(BUG_TYPES).map(([k, v]) => h('option', { value: k }, v)));
  const typeField = h('label', { class: 'field' }, h('span', null, '問題類型'), typeSel);
  const title = h('input', { id: 'postTitle', type: 'text', maxlength: '60', value: bug ? `AI 回答有誤：${bug.question}`.slice(0, 60) : '' });
  const body = h('textarea', { id: 'postBody', maxlength: '3000', placeholder: bug ? '哪裡不對？正確的應該是什麼？' : '分享你的攻略或問題…' });
  const err = h('p', { class: 'err' });
  const submit = h('button', { class: 'btn block', type: 'submit' }, '發表');
  const sync = () => { typeField.hidden = catSel.value !== 'bug'; };
  catSel.addEventListener('change', sync); sync();
  out.append(h('h1', null, bug ? '回報 AI 回答的錯誤' : `在 ${GAMES[g]} 論壇發文`));
  if (bug) out.append(h('div', { class: 'note' }, h('b', null, '會一起附上這個回答'), h('br'), `問題：${bug.question}`, h('br'), bug.answer));
  out.append(h('form', { class: 'stack', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = ''; submit.disabled = true;
    const payload = { game: g, category: catSel.value, title: title.value, body: body.value };
    if (catSel.value === 'bug') {
      payload.bug_type = typeSel.value;
      if (bug) { payload.ref_question = bug.question; payload.ref_answer = bug.answer.slice(0, 3000); }
    }
    try {
      const r = await api('/api/posts', { method: 'POST', body: payload });
      state.pendingBug = null; toast('已發表'); location.hash = `#/post/${r.id}`;
    } catch (x) { err.textContent = x.message; submit.disabled = false; }
  } },
  h('label', { class: 'field' }, h('span', null, '分類'), catSel), typeField,
  h('label', { class: 'field' }, h('span', null, '標題'), title),
  h('label', { class: 'field' }, h('span', null, '內容'), body), err, submit,
  h('a', { href: '#/forum', class: 'btn secondary block', onclick: () => { state.pendingBug = null; } }, '取消')));
}

// ---------- 路線 ----------
async function viewRoute(out) {
  const g = state.game;
  const d = await api(`/api/progress?game=${g}`);
  const done = new Set(d.done);
  const goal = g === 'mc' ? '從出生到拿鞘翅' : '從出生到挺過第一年';
  const barFill = h('span', { style: `width:${Math.round(done.size / d.stages.length * 100)}%` });
  const count = h('span', null, `${done.size} / ${d.stages.length}`);
  out.append(h('div', null, h('h1', null, '通關路線'), h('p', { class: 'sub' }, `${GAMES[g]}：${goal}`)),
    h('div', { class: 'card prog' }, h('div', { class: 'spread' }, h('b', null, '完成進度'), count), h('div', { class: 'bar' }, barFill)));
  if (!state.user) out.append(h('p', { class: 'muted small', style: 'margin:0' }, '登入後可以把完成的階段存起來。'));
  const list = h('div');
  d.stages.forEach((s, i) => {
    const isDone = done.has(s.id);
    const mark = h('button', { class: 'btn small secondary', type: 'button', 'aria-pressed': String(isDone) }, isDone ? '✓ 已完成' : '標記完成');
    const row = h('div', { class: isDone ? 'stage done' : 'stage' },
      h('div', { class: 'rail' }, h('span', { class: 'num' }, i + 1), h('span', { class: 'ln' })),
      h('div', { class: 'sbody' }, h('div', { class: 't' }, s.t), h('div', { class: 'muted small' }, s.g),
        h('div', { class: 'need' }, s.need.map((n) => h('span', null, n))),
        h('div', { class: 'acts', style: 'margin-top:10px' },
          h('button', { class: 'btn small accent', type: 'button', onclick: () => goAsk(s.q) }, '問 AI：' + s.q), mark)));
    mark.addEventListener('click', async () => {
      if (!state.user) { toast('登入後才能記錄進度'); return; }
      const now = !done.has(s.id);
      mark.disabled = true;
      try {
        await api('/api/progress', { method: 'POST', body: { game: g, stage: s.id, done: now } });
        if (now) done.add(s.id); else done.delete(s.id);
        row.className = now ? 'stage done' : 'stage';
        mark.textContent = now ? '✓ 已完成' : '標記完成'; mark.setAttribute('aria-pressed', String(now));
        barFill.style.width = Math.round(done.size / d.stages.length * 100) + '%';
        count.textContent = `${done.size} / ${d.stages.length}`;
        if (done.size === d.stages.length) toast('全部完成！');
      } catch (e) { toast(e.message); }
      mark.disabled = false;
    });
    list.append(row);
  });
  out.append(list);
}

// ---------- 我的 ----------
async function viewMe(out) {
  if (!state.user) { out.append(authForms()); return; }
  const u = state.user;
  out.append(h('div', { class: 'spread' },
    h('div', null, h('h1', null, u.username), h('p', { class: 'sub' }, u.role === 'admin' ? '管理員' : '一般會員')),
    h('button', { class: 'btn secondary small', type: 'button', onclick: async () => {
      await api('/api/logout', { method: 'POST', body: {} }).catch(() => {});
      state.user = null; state.chats = { mc: [], dst: [] }; setBell(0); toast('已登出'); route();
    } }, '登出')));
  if (u.role === 'admin') out.append(h('a', { class: 'btn accent block', href: '#/admin' }, '管理後台'));

  const favs = h('div', { class: 'stack' }, h('p', { class: 'muted small' }, '載入中…'));
  out.append(h('h2', null, '我的收藏'), favs);
  const mine = h('div', { class: 'stack' }, h('p', { class: 'muted small' }, '載入中…'));
  out.append(h('h2', null, `我在 ${GAMES[state.game]} 的文章`), mine);
  out.append(footer());

  api('/api/favorites').then((d) => {
    if (!d.items.length) { favs.replaceChildren(h('div', { class: 'empty' }, '還沒有收藏。在 AI 回答下面按「☆ 收藏」就會出現在這裡。')); return; }
    favs.replaceChildren(...d.items.map((f) => {
      const rm = h('button', { class: 'btn small secondary', type: 'button' }, '移除');
      const card = h('div', { class: 'card stack' },
        h('div', { class: 'spread' }, h('span', { class: 'tag' }, GAMES[f.game] || f.game), rm),
        h('b', null, f.question), h('div', { class: 'body small' }, f.answer),
        f.sources.length ? h('div', { class: 'small' }, f.sources.map((s) => {
          const url = safeUrl(s.url); return url ? h('a', { href: url, target: '_blank', rel: 'noopener', style: 'margin-right:10px' }, '📄 ' + s.page) : null;
        })) : null);
      rm.addEventListener('click', async () => {
        try { await api(`/api/favorites/${f.id}`, { method: 'DELETE' }); card.remove(); toast('已移除'); } catch (e) { toast(e.message); }
      });
      return card;
    }));
  }).catch((e) => favs.replaceChildren(h('p', { class: 'err' }, e.message)));

  api(`/api/posts?game=${state.game}&mine=1`).then((d) => {
    mine.replaceChildren(...(d.items.length ? d.items.map(postCard) : [h('div', { class: 'empty' }, '還沒有發過文章。')]));
  }).catch((e) => mine.replaceChildren(h('p', { class: 'err' }, e.message)));
}

function authForms() {
  let mode = 'login';
  const wrap = h('div', { class: 'stack', style: 'gap:16px' });
  const draw = () => {
    const name = h('input', { id: 'authName', type: 'text', autocomplete: 'username', maxlength: '16', required: true });
    const pw = h('input', { id: 'authPw', type: 'password', autocomplete: mode === 'login' ? 'current-password' : 'new-password', maxlength: '100', required: true });
    const err = h('p', { class: 'err' });
    const btn = h('button', { class: 'btn block', type: 'submit' }, mode === 'login' ? '登入' : '註冊並登入');
    wrap.replaceChildren(
      h('div', null, h('h1', null, mode === 'login' ? '登入' : '註冊會員'), h('p', { class: 'sub' }, mode === 'login' ? '用註冊時的暱稱和密碼登入。' : '只要暱稱和密碼，十秒完成。')),
      h('form', { class: 'stack', onsubmit: async (e) => {
        e.preventDefault(); err.textContent = ''; btn.disabled = true;
        try {
          const r = await api(mode === 'login' ? '/api/login' : '/api/register', { method: 'POST', body: { username: name.value.trim(), password: pw.value } });
          state.user = r.user; refreshUser(); toast(mode === 'login' ? '歡迎回來！' : '註冊成功！');
          location.hash = state.afterLogin || '#/home'; state.afterLogin = null; route();
        } catch (x) { err.textContent = x.message; btn.disabled = false; }
      } },
      h('label', { class: 'field' }, h('span', null, '暱稱'), name, mode === 'register' ? h('small', { class: 'muted' }, '2–16 個字，會顯示在論壇上') : null),
      h('label', { class: 'field' }, h('span', null, '密碼'), pw, mode === 'register' ? h('small', { class: 'muted' }, '至少 6 個字') : null),
      err, btn),
      h('button', { class: 'btn secondary block', type: 'button', onclick: () => { mode = mode === 'login' ? 'register' : 'login'; draw(); } },
        mode === 'login' ? '還沒有帳號？註冊' : '已經有帳號？登入'));
  };
  draw();
  return wrap;
}

// ---------- 通知 ----------
async function viewNotices(out) {
  if (!state.user) { out.append(h('h1', null, '通知'), needLogin()); return; }
  const d = await api('/api/notifications');
  out.append(h('h1', null, '通知'));
  if (!d.items.length) out.append(h('div', { class: 'empty' }, '還沒有通知。有人回覆你、你的答案被選為最佳解答、Bug 狀態更新時都會通知你。'));
  else out.append(h('div', { class: 'stack' }, d.items.map((n) => h('a', { class: n.read ? 'notice-item' : 'notice-item unread', href: n.link.startsWith('#/') ? n.link : '#/home' },
    h('div', null, n.text), h('div', { class: 'muted small' }, timeAgo(n.created_at))))));
  if (d.items.some((n) => !n.read)) api('/api/notifications/read', { method: 'POST', body: {} }).then(() => setBell(0)).catch(() => {});
}

// ---------- 管理後台 ----------
async function viewAdmin(out) {
  if (!state.user || state.user.role !== 'admin') { out.append(h('div', { class: 'card' }, '只有管理員可以看這一頁。')); return; }
  const d = await api('/api/admin');
  out.append(h('a', { href: '#/me', class: 'small' }, '‹ 回我的'), h('h1', null, '管理後台'),
    h('div', { class: 'stat' }, h('div', null, h('b', null, d.users), '會員'), h('div', null, h('b', null, d.posts), '文章'), h('div', null, h('b', null, d.openBugs.length), '待處理 Bug')));

  out.append(h('h2', null, '待處理的 Bug 回報'));
  out.append(d.openBugs.length ? h('div', { class: 'stack' }, d.openBugs.map((b) => h('a', { class: 'post', href: `#/post/${b.id}` },
    h('div', { class: 'row', style: 'gap:6px' }, h('span', { class: 'tag' }, GAMES[b.game]), h('span', { class: 'tag bug' }, BUG_TYPES[b.bug_type]), h('span', { class: `status ${b.bug_status}` }, BUG_STATUS[b.bug_status])),
    h('div', { class: 't', style: 'margin-top:6px' }, b.title), h('div', { class: 'meta' }, h('span', null, b.username), h('span', null, timeAgo(b.created_at))))))
    : h('div', { class: 'empty' }, '目前沒有待處理的 Bug。'));

  out.append(h('h2', null, `待收進 AI 的玩家答案（${d.pendingKb.length}）`));
  out.append(d.pendingKb.length ? h('div', { class: 'stack' }, d.pendingKb.map((k) => {
    const btn = h('button', { class: 'btn small accent', type: 'button' }, '收進 AI 資料庫');
    const card = h('div', { class: 'card stack' }, h('div', { class: 'row', style: 'gap:6px' }, h('span', { class: 'tag' }, GAMES[k.game]), h('a', { href: `#/post/${k.id}`, class: 'small' }, '看文章')),
      h('b', null, k.ref_question || k.title), h('div', { class: 'body small' }, `${k.username}：${k.answer}`), h('div', { class: 'acts' }, btn));
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try { await api(`/api/posts/${k.id}/kb`, { method: 'POST', body: {} }); card.replaceChildren(h('span', { class: 'muted small' }, '✓ 已收進 AI 資料庫')); }
      catch (e) { toast(e.message); btn.disabled = false; }
    });
    return card;
  })) : h('p', { class: 'muted small', style: 'margin:0' }, '目前沒有。懸賞提問被選出最佳解答後會出現在這裡。'));

  out.append(h('h2', null, `檢舉（${d.flags.length}）`));
  out.append(d.flags.length ? h('div', { class: 'stack' }, d.flags.map((f) => {
    const card = h('div', { class: 'card stack small' },
      h('div', null, h('b', null, f.target_type === 'post' ? '文章' : '回覆'), `：${f.preview || '（已刪除）'}`),
      h('div', { class: 'muted' }, `原因：${f.reason}（${f.reporter}，${timeAgo(f.created_at)}）`));
    const act = (action) => async () => {
      try { await api(`/api/admin/flags/${f.id}`, { method: 'POST', body: { action } }); card.replaceChildren(h('span', { class: 'muted' }, action === 'delete' ? '✓ 已刪除內容' : '✓ 已略過')); }
      catch (e) { toast(e.message); }
    };
    card.append(h('div', { class: 'acts' },
      f.post_id ? h('a', { class: 'btn small secondary', href: `#/post/${f.post_id}` }, '查看') : null,
      h('button', { class: 'btn small danger', type: 'button', onclick: act('delete') }, '刪除內容'),
      h('button', { class: 'btn small secondary', type: 'button', onclick: act('dismiss') }, '沒問題，略過')));
    return card;
  })) : h('p', { class: 'muted small', style: 'margin:0' }, '目前沒有檢舉。'));

  out.append(h('h2', null, 'AI 使用量（每天）'));
  out.append(d.aiUsage.length ? h('div', { class: 'card small' }, d.aiUsage.map((u) => h('div', { class: 'spread' }, h('span', null, u.day), h('b', null, `${u.n} 題`)))) : h('p', { class: 'muted small', style: 'margin:0' }, '還沒有人問過 AI。'));

  out.append(h('h2', null, 'wiki 攻略資料庫'));
  const kbBox = h('div', { class: 'card stack small' });
  const drawKb = (kb) => {
    kbBox.replaceChildren(
      h('div', null, `資料版本：${kb.version || '尚未匯入'}`),
      kb.generated ? h('div', null, `最後抓取：${new Date(kb.generated).toLocaleString('zh-TW')}`) : null,
      ...(kb.games || []).map((x) => h('div', null, `${GAMES[x.game] || x.game}：${x.pages} 頁，${x.chunks} 段`)));
  };
  drawKb(d.kb);
  const log = h('p', { class: 'muted small', style: 'margin:0' }, '網站每 5 分鐘會自動匯入新的 wiki 資料，也可以按下面的按鈕馬上匯入。');
  const btn = h('button', { class: 'btn block', type: 'button' }, '立即匯入 wiki 資料');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      for (let i = 0; i < 300; i++) {
        const r = await api('/api/admin/import', { method: 'POST', body: {} });
        if (r.message) { log.textContent = r.message; break; }
        log.textContent = r.done ? '匯入完成！' : `匯入中…（檔案 ${r.progress.file}/${r.progress.files}，更新 ${r.progress.changed} 頁）`;
        if (r.done) break;
      }
      drawKb((await api('/api/admin')).kb);
    } catch (e) { log.textContent = e.message; }
    btn.disabled = false;
  });
  out.append(kbBox, log, btn);
}

route();
