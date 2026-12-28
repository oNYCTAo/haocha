// 從各個攻略來源抓資料，整理成 public/data/kb/ 底下的資料檔。
// 來源：英文 wiki、中文 wiki、官方更新公告。
// 在 GitHub Actions 每天自動執行；只有內容有更新的頁面才會重新抓。
// 用法：node scripts/sync-wiki.mjs [--only mc|dst|ter|sdv] [--limit 5]
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { parseHTML } from 'linkedom';
import { htmlToChunks, CLEAN_VERSION } from './clean.mjs';
import { GLOSSARY } from '../src/glossary.js';

const OUT = new URL('../public/data/kb/', import.meta.url);
const CONFIG = JSON.parse(await readFile(new URL('./pages.json', import.meta.url), 'utf8'));
const UA = process.env.WIKI_USER_AGENT || 'HaochaGuideStudentProject/1.0 (school project; https://github.com/oNYCTAo/haocha)';
const PAGES_PER_FILE = 25;
const DELAY_MS = 800;
const ZH_MAX_CHUNKS = 15;

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const limit = args.includes('--limit') ? Number(args[args.indexOf('--limit') + 1]) : Infinity;
const report = { started: new Date().toISOString(), games: {} };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);
const wikiUrl = (base, title) => base + encodeURIComponent(title.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':');

async function getJson(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
      if (res.ok) return await res.json();
      last = new Error(`HTTP ${res.status}`);
    } catch (e) { last = e; }
    await sleep(2000 * (i + 1));
  }
  throw new Error(`讀取失敗：${url}（${last && last.message}）`);
}

async function api(base, params) {
  for (let i = 0; i < 3; i++) {
    const j = await getJson(base + '?' + new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params }));
    if (j.error && j.error.code === 'maxlag') { await sleep(5000); continue; }
    return j;
  }
  throw new Error('wiki 太忙了');
}

async function loadPrevious(game) {
  const prev = new Map();
  try {
    for (const f of await readdir(OUT)) {
      if (!f.startsWith(game + '-') || !f.endsWith('.json')) continue;
      const data = JSON.parse(await readFile(new URL(f, OUT), 'utf8'));
      for (const p of data.pages || []) prev.set(p.url, p);
    }
  } catch { /* 第一次執行 */ }
  return prev;
}

async function licenseOf(base) {
  try {
    const j = await api(base, { action: 'query', meta: 'siteinfo', siprop: 'rightsinfo' });
    return (j.query.rightsinfo && j.query.rightsinfo.text) || '';
  } catch { return ''; }
}

// 一次查 50 頁的最新版本（順便處理重新導向）；withZh 時也查中文版頁面名稱
async function currentRevisions(base, titles, withZh) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const params = { action: 'query', prop: 'revisions', rvprop: 'ids', redirects: '1', converttitles: '1', titles: batch.join('|') };
    if (withZh) { params.prop = 'revisions|langlinks'; params.lllang = 'zh'; params.lllimit = 'max'; }
    const j = await api(base, params);
    const redirect = new Map();
    // normalized：大小寫等；converted：簡繁轉換（中文 wiki 的頁名是繁體）；redirects：重新導向
    for (const r of [...(j.query.normalized || []), ...(j.query.converted || []), ...(j.query.redirects || [])]) redirect.set(r.from, r.to);
    const byTitle = new Map((j.query.pages || []).map((p) => [p.title, p]));
    for (const t of batch) {
      let real = t;
      for (let k = 0; k < 4 && redirect.has(real); k++) real = redirect.get(real);
      const p = byTitle.get(real);
      if (!p || p.missing || !p.revisions) { out.set(t, null); continue; }
      const zh = (p.langlinks || []).find((l) => l.lang === 'zh');
      out.set(t, { title: p.title, revid: p.revisions[0].revid, zh: zh ? zh.title : null });
    }
    await sleep(DELAY_MS);
  }
  return out;
}

async function fetchPage(base, title, extra = {}) {
  const j = await api(base, { action: 'parse', page: title, prop: 'text|revid', disabletoc: '1', redirects: '1', ...extra });
  if (!j.parse) return null;
  const { document } = parseHTML(`<!doctype html><html><body>${j.parse.text}</body></html>`);
  const root = document.querySelector('.mw-parser-output') || document.body;
  return { title: j.parse.title, revid: j.parse.revid, chunks: htmlToChunks(root) };
}

// ---------- 英文 wiki（主要來源） ----------
async function syncWiki(game, cfg, prev, rep) {
  const titles = [...new Set(cfg.pages)].slice(0, limit);
  console.log(`\n[${game}] 英文 wiki：檢查 ${titles.length} 頁…`);
  const revs = await currentRevisions(cfg.api, titles, !!cfg.zh);
  const license = cfg.license || (await licenseOf(cfg.api));
  const pages = [];
  const seen = new Set();
  const zhList = [];
  let fetched = 0, kept = 0;
  const missing = [];
  for (const t of titles) {
    const rv = revs.get(t);
    if (!rv) { missing.push(t); continue; }
    if (seen.has(rv.title)) continue;
    seen.add(rv.title);
    zhList.push({ page: rv.title, zh: rv.zh }); // zh 可能是 null，之後再用其他方法找
    const url = wikiUrl(cfg.base, rv.title);
    const old = prev.get(url);
    if (old && old.revid === rv.revid && old.cv === CLEAN_VERSION && old.chunks && old.chunks.length) { pages.push(old); kept++; continue; }
    try {
      const p = await fetchPage(cfg.api, rv.title);
      await sleep(DELAY_MS);
      if (!p || !p.chunks.length) { missing.push(t + '（沒有內容）'); continue; }
      pages.push({ page: p.title, title: p.title, src: 'en', source: cfg.name, url, revid: p.revid, fetched: today(), license, cv: CLEAN_VERSION, chunks: p.chunks });
      fetched++;
    } catch (e) {
      console.log(`  ✗ ${t}：${e.message}`);
      if (old) pages.push(old);
    }
  }
  console.log(`[${game}] 英文：新抓 ${fetched}，沿用 ${kept}，找不到 ${missing.length}`);
  rep.en = { pages: pages.length, fetched, kept, missing, license };
  return { pages, zhList };
}

// ---------- 中文 wiki（用英文頁面的「其他語言」連結找到對應頁面） ----------
// 中文 wiki 上「有連到英文版」的所有頁面：英文頁名 → 中文頁名
async function zhBacklinks(base) {
  const map = new Map();
  let cont = {};
  for (let i = 0; i < 40; i++) {
    let j;
    try { j = await api(base, { action: 'query', list: 'langbacklinks', lbllang: 'en', lbllimit: '500', lblprop: 'lltitle', ...cont }); }
    catch (e) { console.log(`  ✗ 讀取中文 wiki 的英文連結失敗：${e.message}`); break; }
    for (const r of (j.query && j.query.langbacklinks) || []) {
      if (r.ns !== 0 || !r.lltitle) continue;
      const en = r.lltitle.replace(/_/g, ' ');
      const key = en.charAt(0).toUpperCase() + en.slice(1);
      if (!map.has(key)) map.set(key, r.title);
    }
    if (!j.continue) break;
    cont = j.continue;
    await sleep(DELAY_MS);
  }
  console.log(`  中文 wiki 標了英文版的頁面：${map.size}`);
  return map;
}

async function syncZh(game, cfg, zhList, prev, rep) {
  const zh = cfg.zh;
  console.log(`\n[${game}] 中文 wiki：`);
  const license = zh.license || (await licenseOf(zh.api)) || '';
  // 英文頁沒標中文版時，再用兩個方法補：中文 wiki 自己標的英文連結、以及詞彙表的中文名稱
  const back = await zhBacklinks(zh.api);
  const gloss = new Map();
  for (const [cn, en] of GLOSSARY[game] || []) if (!gloss.has(en)) gloss.set(en, cn);
  for (const x of zhList) if (!x.zh) x.zh = back.get(x.page) || gloss.get(x.page) || null;
  const missingZh = zhList.filter((x) => !x.zh).length;
  zhList = zhList.filter((x) => x.zh);
  console.log(`  找到中文對應 ${zhList.length} 頁，沒有中文版 ${missingZh} 頁`);
  // 中文頁面的版本
  const revs = await currentRevisions(zh.api, zhList.map((x) => x.zh), false);
  const pages = [];
  let fetched = 0, kept = 0;
  const failed = [];
  const seenZh = new Set();
  for (const { page, zh: zt } of zhList) {
    const rv = revs.get(zt);
    if (!rv) { failed.push(zt); continue; }
    if (seenZh.has(rv.title)) continue;
    seenZh.add(rv.title);
    const url = wikiUrl(zh.base, rv.title);
    const old = prev.get(url);
    if (old && old.revid === rv.revid && old.cv === CLEAN_VERSION && old.chunks && old.chunks.length) { pages.push(old); kept++; continue; }
    try {
      const p = await fetchPage(zh.api, rv.title, zh.variant ? { variant: zh.variant } : {});
      await sleep(DELAY_MS);
      if (!p || !p.chunks.length) { failed.push(zt + '（沒有內容）'); continue; }
      pages.push({ page, title: p.title, src: 'zh', source: zh.name, url, revid: p.revid, fetched: today(), license, cv: CLEAN_VERSION, chunks: p.chunks.slice(0, ZH_MAX_CHUNKS) });
      fetched++;
    } catch (e) {
      failed.push(`${zt}：${e.message}`);
      if (old) pages.push(old);
    }
  }
  console.log(`[${game}] 中文：新抓 ${fetched}，沿用 ${kept}，失敗 ${failed.length}`);
  rep.zh = { pages: pages.length, fetched, kept, failed: failed.slice(0, 30), license };
  return pages;
}

// ---------- 官方更新公告 ----------
function htmlToText(html) {
  const { document } = parseHTML(`<!doctype html><html><body><div class="mw-parser-output">${html}</div></body></html>`);
  return htmlToChunks(document.querySelector('.mw-parser-output'));
}

function bbcodeToText(s) {
  return String(s)
    .replace(/\[\*\]/g, '\n- ')
    .replace(/\[h\d\]([\s\S]*?)\[\/h\d\]/g, '\n$1\n')
    .replace(/\[url=[^\]]*\]([\s\S]*?)\[\/url\]/g, '$1')
    .replace(/\[img\][\s\S]*?\[\/img\]/g, '')
    .replace(/\[\/?[a-z]+[^\]]*\]/gi, '')
    .replace(/\{STEAM_CLAN_IMAGE\}\S*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitText(text, heading) {
  const out = [];
  let rest = text.trim();
  while (rest.length > 20 && out.length < 6) {
    let cut = rest.length > 1400 ? rest.lastIndexOf('\n', 1400) : rest.length;
    if (cut < 600) cut = Math.min(1400, rest.length);
    out.push({ heading, body: rest.slice(0, cut).trim() });
    rest = rest.slice(cut);
  }
  return out;
}

async function syncOfficial(game, cfg, rep) {
  const o = cfg.official;
  const pages = [];
  try {
    if (o.type === 'mojang') {
      const j = await getJson(o.url);
      const entries = (j.entries || []).filter((e) => !o.releasesOnly || e.type === 'release').slice(0, o.count);
      for (const e of entries) {
        let body = e.body;
        if (!body && e.contentPath && o.contentBase) body = (await getJson(o.contentBase + e.contentPath)).body;
        if (!body) continue;
        const chunks = htmlToText(body).slice(0, 6).map((c) => ({ heading: (e.title || e.version) + (c.heading ? ' › ' + c.heading : ''), body: c.body }));
        if (!chunks.length) continue;
        pages.push({ page: 'Official update ' + (e.version || e.title), title: e.title || e.version, src: 'official', source: o.name,
          url: o.link || o.url, revid: 'official:' + (e.id || e.version), fetched: today(), license: '官方公告（只摘錄重點）', cv: CLEAN_VERSION, chunks });
        await sleep(300);
      }
    } else if (o.type === 'steam') {
      const j = await getJson(`https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${o.appid}&count=${o.fetch || 30}&maxlength=0&format=json&feeds=steam_community_announcements`);
      const items = (j.appnews && j.appnews.newsitems || []).filter((n) => /update|hotfix|patch|更新|\d\.\d/i.test(n.title)).slice(0, o.count);
      for (const n of items) {
        const text = bbcodeToText(n.contents);
        const date = new Date(n.date * 1000).toISOString().slice(0, 10);
        const chunks = splitText(text, `${n.title}（${date}）`);
        if (!chunks.length) continue;
        pages.push({ page: 'Official update ' + n.gid, title: n.title, src: 'official', source: o.name,
          url: /^https:\/\//.test(n.url) ? n.url : `https://store.steampowered.com/news/app/${o.appid}`, revid: 'official:' + n.gid, fetched: date, license: '官方公告（只摘錄重點）', cv: CLEAN_VERSION, chunks });
      }
    }
    rep.official = { pages: pages.length, titles: pages.map((p) => p.title) };
  } catch (e) {
    console.log(`  ✗ 官方公告：${e.message}`);
    rep.official = { error: e.message };
  }
  console.log(`[${game}] 官方公告：${pages.length} 篇`);
  return pages;
}

// ---------- 主程式 ----------
await mkdir(OUT, { recursive: true });
const games = only ? [only] : Object.keys(CONFIG);
const manifest = { version: '', generated: new Date().toISOString(), files: [], sources: {} };
let oldManifest = null;
try { oldManifest = JSON.parse(await readFile(new URL('manifest.json', OUT), 'utf8')); } catch { /* 沒有舊的 */ }

const written = new Set();
const groups = { en: [], official: [], zh: [] }; // 匯入順序：英文 → 官方 → 中文

// 各款遊戲的 wiki 在不同網站，所以同時抓；同一個網站還是一頁一頁慢慢來
async function syncGame(game) {
  const cfg = CONFIG[game];
  const rep = report.games[game] = {};
  const prev = await loadPrevious(game);
  const { pages: en, zhList } = await syncWiki(game, cfg, prev, rep);
  const sets = { en };
  if (cfg.official) sets.official = await syncOfficial(game, cfg, rep);
  if (cfg.zh) sets.zh = await syncZh(game, cfg, zhList, prev, rep);
  return sets;
}
const results = Object.fromEntries(await Promise.all(games.map(async (g) => [g, await syncGame(g)])));

for (const game of Object.keys(CONFIG)) {
  const cfg = CONFIG[game];
  const rep = report.games[game];
  manifest.sources[game] = [{ name: cfg.name, wiki: cfg.base, license: cfg.license || rep?.en?.license || '' }];
  if (cfg.zh) manifest.sources[game].push({ name: cfg.zh.name, wiki: cfg.zh.base, license: cfg.zh.license || rep?.zh?.license || '' });
  if (cfg.official) manifest.sources[game].push({ name: cfg.official.name, wiki: cfg.official.link || '', license: '官方公告' });
  if (!results[game]) {
    for (const f of (oldManifest?.files || []).filter((x) => x.game === game)) { groups[f.src || 'en'].push(f); written.add(f.name); }
    continue;
  }
  for (const [src, pages] of Object.entries(results[game])) {
    pages.sort((a, b) => a.page.localeCompare(b.page));
    for (let i = 0; i < pages.length; i += PAGES_PER_FILE) {
      const name = `${game}-${src}-${String(i / PAGES_PER_FILE + 1).padStart(2, '0')}.json`;
      const part = pages.slice(i, i + PAGES_PER_FILE);
      await writeFile(new URL(name, OUT), JSON.stringify({ game, src, pages: part }));
      groups[src].push({ name, game, src, pages: part.length });
      written.add(name);
    }
  }
}
manifest.files = [...groups.en, ...groups.official, ...groups.zh];
for (const f of await readdir(OUT)) {
  if (/^[a-z]+-(en|zh|official)-\d+\.json$/.test(f) && !written.has(f)) await unlink(new URL(f, OUT));
}

// 版本號 = 所有資料的雜湊，內容沒變版本號就不變
const h = createHash('sha1');
for (const f of manifest.files) h.update(await readFile(new URL(f.name, OUT)));
manifest.version = h.digest('hex').slice(0, 12);
if (oldManifest && oldManifest.version === manifest.version) manifest.generated = oldManifest.generated;
await writeFile(new URL('manifest.json', OUT), JSON.stringify(manifest, null, 1));
report.finished = new Date().toISOString();
report.version = manifest.version;
await writeFile(new URL('report.json', OUT), JSON.stringify(report, null, 1));
console.log(`\n完成，資料版本 ${manifest.version}`);
