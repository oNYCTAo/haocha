// 把 wiki 頁面的 HTML 整理成一段一段的純文字。
// 這個檔案同時給 Node（同步程式）和瀏覽器（測試）使用，只用標準 DOM。

const DROP_SELECTORS = [
  'style', 'script', 'noscript', 'link', 'meta', '.mw-editsection', 'sup.reference', '.reference', '.references',
  '.toc', '#toc', '.navbox', '.navbox-container', '.hatnote', '.dablink', '.notice', '.msgbox', '.ambox', '.noprint',
  '.metadata', '.mw-empty-elt', '.printfooter', '.catlinks', '.gallery', 'gallery', '.mw-collapsible-toggle',
  '.infobox-json', '.json-data', '[style*="display:none"]', '[style*="display: none"]', '.hidden', 'audio', 'video',
  '.sound', '.audio', '.mw-references-wrap', '.history-json',
];

const SKIP_SECTIONS = /^(gallery|references|see also|navigation|history|trivia|video|videos|data history|issues|external links|sounds?|achievements|advancements|data values|block states|id|ids|patch history|update history|mentions|bugs|in other languages|screenshots|concept art|media)$/i;

function iconName(img) {
  const a = img.closest('a');
  let name = (a && a.getAttribute('title')) || img.getAttribute('alt') || '';
  name = name.split(':')[0].replace(/\.(png|gif|jpg|jpeg|svg|webp)$/i, '')
    .replace(/^(Invicon|Sprite|SlotSprite|BlockSprite|ItemSprite|EntitySprite|EnvSprite|BiomeSprite)\s+/i, '').trim();
  return name;
}

function cellText(el) {
  return el.textContent.replace(/\s+/g, ' ').trim();
}

function tableText(table) {
  const lines = [];
  const rows = table.querySelectorAll('tr');
  let i = 0;
  for (const tr of rows) {
    if (i++ >= 40) { lines.push('…'); break; }
    const cells = [...tr.children].filter((c) => /^(TD|TH)$/.test(c.tagName)).map(cellText).filter(Boolean);
    if (cells.length) lines.push(cells.join(' | '));
  }
  return lines.join('\n');
}

function blockText(el) {
  if (el.tagName === 'TABLE') return tableText(el);
  if (el.tagName === 'UL' || el.tagName === 'OL') {
    return [...el.children].filter((c) => c.tagName === 'LI').map((li) => '- ' + li.textContent.replace(/\s+/g, ' ').trim()).join('\n');
  }
  // 內含表格的區塊（例如 div 包著 table）
  const tables = el.querySelectorAll ? el.querySelectorAll('table') : [];
  if (tables.length) {
    const parts = [];
    for (const t of tables) parts.push(tableText(t));
    const clone = el.cloneNode(true);
    clone.querySelectorAll('table').forEach((t) => t.remove());
    const rest = clone.textContent.replace(/\s+/g, ' ').trim();
    if (rest) parts.unshift(rest);
    return parts.join('\n');
  }
  return el.textContent.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}

const QUOTE_LINE = /^[“"].*[”"]$/;
const QUOTE_BY = /^[–—]\s*\S/; // 角色台詞後面的「–Wilson, examining…」
export const CLEAN_VERSION = 2; // 改了整理規則就加 1，下次同步會全部重新整理

function cleanLines(text) {
  const out = [];
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (QUOTE_BY.test(l)) { if (out.length && QUOTE_LINE.test(out[out.length - 1])) out.pop(); continue; }
    if (/^\{\s*$/.test(l) || /^"(title|rows|field|label)"\s*:/.test(l)) continue; // 殘留的 JSON
    out.push(l);
  }
  return out.join('\n');
}

const MAX_CHUNK = 1500;
const MAX_CHUNKS = 40;

function pushChunk(chunks, heading, text) {
  text = cleanLines(text).trim();
  if (text.length < 20) return;
  while (text.length > MAX_CHUNK) {
    let cut = text.lastIndexOf('\n', MAX_CHUNK);
    if (cut < MAX_CHUNK / 2) cut = text.lastIndexOf('。', MAX_CHUNK);
    if (cut < MAX_CHUNK / 2) cut = text.lastIndexOf('. ', MAX_CHUNK) + 1;
    if (cut < MAX_CHUNK / 2) cut = MAX_CHUNK;
    chunks.push({ heading, body: text.slice(0, cut).trim() });
    text = text.slice(cut).trim();
  }
  if (text.length >= 20) chunks.push({ heading, body: text });
}

function slotName(slot) {
  if (!slot) return 'empty';
  const a = slot.querySelector('.invslot-item a[title], .invslot-item [title]');
  return a ? a.getAttribute('title') : 'empty';
}

// Minecraft wiki 的合成格（圖片排成的 3×3）轉成文字
function recipeText(ui) {
  const rows = [...ui.querySelectorAll('.mcui-input .mcui-row')].map(
    (row) => '[' + [...row.children].filter((c) => c.classList.contains('invslot')).map(slotName).join(', ') + ']');
  const out = [...ui.querySelectorAll('.mcui-output .invslot')].map(slotName);
  if (!rows.length && !out.length) return '';
  return `Recipe grid ${rows.join(' ')}${out.length ? ' -> ' + out.join(', ') : ''}`;
}

// root: .mw-parser-output 元素
export function htmlToChunks(root) {
  for (const sel of DROP_SELECTORS) {
    try { root.querySelectorAll(sel).forEach((e) => e.remove()); } catch { /* 有些選擇器舊版 DOM 不支援 */ }
  }
  root.querySelectorAll('.mcui').forEach((ui) => {
    const t = recipeText(ui);
    const span = ui.ownerDocument.createElement('span');
    span.textContent = t ? ` ${t} ` : ' ';
    ui.replaceWith(span);
  });
  root.querySelectorAll('img').forEach((img) => {
    const n = iconName(img);
    const doc = img.ownerDocument;
    img.replaceWith(doc.createTextNode(n ? ` ${n} ` : ' '));
  });
  root.querySelectorAll('br').forEach((br) => br.replaceWith(br.ownerDocument.createTextNode('\n')));

  // 新版 MediaWiki 的標題包在 div.mw-heading 裡
  const blocks = [];
  const walk = (parent) => {
    for (const el of [...parent.children]) {
      if (el.classList && el.classList.contains('mw-heading')) {
        const h = el.querySelector('h1,h2,h3,h4');
        if (h) blocks.push({ heading: h.textContent.trim(), level: Number(h.tagName[1]) });
        continue;
      }
      if (/^H[1-4]$/.test(el.tagName)) { blocks.push({ heading: el.textContent.replace(/\[edit.*$/i, '').trim(), level: Number(el.tagName[1]) }); continue; }
      if (el.tagName === 'SECTION') { walk(el); continue; }
      blocks.push({ el });
    }
  };
  walk(root);

  const chunks = [];
  let heading = '';
  let skipLevel = 0;
  let buf = [];
  const flush = () => { if (buf.length) pushChunk(chunks, heading, buf.join('\n')); buf = []; };
  for (const b of blocks) {
    if (b.heading !== undefined) {
      if (skipLevel && b.level > skipLevel) continue;
      flush();
      skipLevel = SKIP_SECTIONS.test(b.heading) ? b.level : 0;
      heading = b.heading;
      continue;
    }
    if (skipLevel) continue;
    const t = blockText(b.el);
    if (t) buf.push(t);
    if (buf.join('\n').length > MAX_CHUNK) flush();
  }
  flush();
  return chunks.slice(0, MAX_CHUNKS);
}
