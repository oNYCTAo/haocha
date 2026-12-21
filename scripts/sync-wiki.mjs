// 從 Minecraft wiki 和饑荒 wiki 抓攻略頁面，整理成 public/data/kb/ 底下的資料檔。
// 在 GitHub Actions 每天自動執行；只有內容有更新的頁面才會重新抓。
// 用法：node scripts/sync-wiki.mjs [--only mc|dst] [--limit 5]
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { parseHTML } from 'linkedom';
import { htmlToChunks, CLEAN_VERSION } from './clean.mjs';

const OUT = new URL('../public/data/kb/', import.meta.url);
const CONFIG = JSON.parse(await readFile(new URL('./pages.json', import.meta.url), 'utf8'));
const UA = process.env.WIKI_USER_AGENT || 'HaochaGuideStudentProject/1.0 (school project; uses MediaWiki API)';
const PAGES_PER_FILE = 25;
const DELAY_MS = 800;

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const limit = args.includes('--limit') ? Number(args[args.indexOf('--limit') + 1]) : Infinity;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(base, params, tries = 3) {
  const url = base + '?' + new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params });
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, { headers: { 'user-agent': UA, 'accept-encoding': 'gzip' } });
    if (res.ok) {
      const j = await res.json();
      if (j.error && j.error.code === 'maxlag') { await sleep(5000); continue; }
      return j;
    }
    await sleep(2000 * (i + 1));
  }
  throw new Error(`wiki API 失敗：${url}`);
}

async function loadPrevious(game) {
  const prev = new Map();
  try {
    for (const f of await readdir(OUT)) {
      if (!f.startsWith(game + '-') || !f.endsWith('.json')) continue;
      const data = JSON.parse(await readFile(new URL(f, OUT), 'utf8'));
      for (const p of data.pages || []) prev.set(p.page, p);
    }
  } catch { /* 第一次執行 */ }
  return prev;
}

// 一次查 50 頁的最新版本編號（順便處理重新導向）
async function currentRevisions(cfg, titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const j = await api(cfg.api, { action: 'query', prop: 'revisions', rvprop: 'ids', redirects: '1', titles: batch.join('|') });
    const redirect = new Map();
    for (const r of [...(j.query.normalized || []), ...(j.query.redirects || [])]) redirect.set(r.from, r.to);
    const byTitle = new Map((j.query.pages || []).map((p) => [p.title, p]));
    for (const t of batch) {
      let real = t;
      for (let k = 0; k < 3 && redirect.has(real); k++) real = redirect.get(real);
      const p = byTitle.get(real);
      if (!p || p.missing || !p.revisions) { out.set(t, null); continue; }
      out.set(t, { title: p.title, revid: p.revisions[0].revid });
    }
    await sleep(DELAY_MS);
  }
  return out;
}

async function fetchPage(cfg, title) {
  const j = await api(cfg.api, { action: 'parse', page: title, prop: 'text|revid', disabletoc: '1', redirects: '1' });
  if (!j.parse) return null;
  const { document } = parseHTML(`<!doctype html><html><body>${j.parse.text}</body></html>`);
  const root = document.querySelector('.mw-parser-output') || document.body;
  const chunks = htmlToChunks(root);
  return { page: j.parse.title, revid: j.parse.revid, chunks };
}

async function syncGame(game) {
  const cfg = CONFIG[game];
  const prev = await loadPrevious(game);
  const titles = [...new Set(cfg.pages)].slice(0, limit);
  console.log(`\n[${game}] 檢查 ${titles.length} 頁的版本…`);
  const revs = await currentRevisions(cfg, titles);
  const pages = [];
  const seen = new Set();
  let fetched = 0, kept = 0, missing = [];
  for (const t of titles) {
    const rv = revs.get(t);
    if (!rv) { missing.push(t); continue; }
    if (seen.has(rv.title)) continue;
    seen.add(rv.title);
    const old = prev.get(rv.title);
    if (old && old.revid === rv.revid && old.cv === CLEAN_VERSION && old.chunks && old.chunks.length) { pages.push(old); kept++; continue; }
    try {
      const p = await fetchPage(cfg, rv.title);
      await sleep(DELAY_MS);
      if (!p || !p.chunks.length) { missing.push(t + '（沒有內容）'); continue; }
      pages.push({
        page: p.page,
        url: cfg.base + encodeURIComponent(p.page.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':'),
        revid: p.revid,
        fetched: new Date().toISOString().slice(0, 10),
        license: cfg.license,
        cv: CLEAN_VERSION,
        chunks: p.chunks,
      });
      fetched++;
      console.log(`  ✓ ${p.page}（${p.chunks.length} 段）`);
    } catch (e) {
      console.log(`  ✗ ${t}：${e.message}`);
      if (old) pages.push(old); // 抓失敗就先保留舊資料
    }
  }
  console.log(`[${game}] 新抓 ${fetched} 頁，沿用 ${kept} 頁，找不到 ${missing.length} 頁`);
  if (missing.length) console.log('  找不到：' + missing.join('、'));
  return pages;
}

await mkdir(OUT, { recursive: true });
const games = only ? [only] : Object.keys(CONFIG);
const manifest = { version: '', generated: new Date().toISOString(), files: [], sources: {} };
let oldManifest = null;
try { oldManifest = JSON.parse(await readFile(new URL('manifest.json', OUT), 'utf8')); } catch { /* 沒有舊的 */ }

const written = new Set();
for (const game of Object.keys(CONFIG)) {
  manifest.sources[game] = { wiki: CONFIG[game].base, license: CONFIG[game].license };
  if (!games.includes(game)) {
    // 沒有更新的遊戲，沿用舊檔案
    for (const f of (oldManifest?.files || []).filter((x) => x.game === game)) { manifest.files.push(f); written.add(f.name); }
    continue;
  }
  const pages = await syncGame(game);
  pages.sort((a, b) => a.page.localeCompare(b.page));
  for (let i = 0; i < pages.length; i += PAGES_PER_FILE) {
    const name = `${game}-${String(i / PAGES_PER_FILE + 1).padStart(2, '0')}.json`;
    const part = pages.slice(i, i + PAGES_PER_FILE);
    await writeFile(new URL(name, OUT), JSON.stringify({ game, pages: part }));
    manifest.files.push({ name, game, pages: part.length });
    written.add(name);
  }
}
for (const f of await readdir(OUT)) {
  if (/^(mc|dst)-\d+\.json$/.test(f) && !written.has(f)) await unlink(new URL(f, OUT));
}

// 版本號 = 所有頁面版本的雜湊，內容沒變版本號就不變
const h = createHash('sha1');
for (const f of manifest.files) h.update(await readFile(new URL(f.name, OUT)));
manifest.version = h.digest('hex').slice(0, 12);
if (oldManifest && oldManifest.version === manifest.version) manifest.generated = oldManifest.generated;
await writeFile(new URL('manifest.json', OUT), JSON.stringify(manifest, null, 1));
console.log(`\n完成，資料版本 ${manifest.version}`);
