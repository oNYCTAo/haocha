// wiki 攻略資料庫：從網站自己的 /data/kb/ 檔案匯入 D1，並提供全文搜尋。
import { GLOSSARY } from './glossary.js';

const DAILY_ROW_BUDGET = 60000; // 匯入每天最多寫入的列數。免費方案全站一天 100,000 列，剩下的留給會員、論壇和提問
const DAILY_READ_BUDGET = 1_000_000; // 匯入每天最多讀取的列數。免費方案全站一天 5,000,000 列，用完整個網站都不能用
const MAX_CHECKS = 30; // 每次最多檢查幾個檔案有沒有變
const MAX_CHANGED_PAGES = 25; // 每次最多匯入的頁數
const MAX_BYTES = 600_000; // 每次最多匯入的內容長度（D1 一個參數上限 2 MB）
const MAX_TRIES = 4; // 同一個檔案連續失敗幾次就先跳過，避免整個匯入卡住

// 存進資料庫的版本字串，用來分辨來源：英文 = 數字、中文 = zh:數字、官方 = official:…
function storedRevid(p) {
  if (p.src === 'zh') return 'zh:' + p.revid;
  return String(p.revid);
}

export function sourceKind(revid) {
  const r = String(revid || '');
  if (r === 'community') return 'community';
  if (r.startsWith('zh:')) return 'zh';
  if (r.startsWith('official:')) return 'official';
  return 'en';
}

async function getMeta(db, key) {
  const r = await db.prepare(`SELECT value FROM meta WHERE key=?`).bind(key).first();
  return r ? r.value : null;
}
const setMeta = (db, key, value) =>
  db.prepare(`INSERT OR REPLACE INTO meta(key,value) VALUES(?,?)`).bind(key, value);

const isJson = (res) => res.ok && (res.headers.get('content-type') || '').includes('json'); // SPA 會把不存在的路徑導回首頁

async function loadAsset(env, origin, path) {
  const res = await env.ASSETS.fetch(new Request(new URL(path, origin)));
  return isJson(res) ? res.json() : null;
}

// 檔案內容的指紋。和上次匯入時一樣，就不用下載和解析
async function assetTag(env, origin, path) {
  const res = await env.ASSETS.fetch(new Request(new URL(path, origin), { method: 'HEAD' }));
  return isJson(res) ? res.headers.get('etag') || '' : '';
}

// 刪掉一頁舊的段落。先用全文索引找到那一頁，不要整張表掃過（免費方案每天讀取也有上限）
export function deletePage(db, game, page, url) {
  const t = ftsTerm(page);
  return t
    ? db.prepare(`DELETE FROM kb WHERE rowid IN (SELECT rowid FROM kb WHERE kb MATCH ? AND game=? AND url=?)`).bind(`page:${t}`, game, url)
    : db.prepare(`DELETE FROM kb WHERE game=? AND url=?`).bind(game, url);
}

// 匯入一小步，最多解析一個檔案（免費方案每次的運算時間很短）。
// 回傳 { done, version, progress }，沒做完就再呼叫一次。
export async function importStep(env, origin) {
  const db = env.DB;
  const manifest = await loadAsset(env, origin, '/data/kb/manifest.json');
  if (!manifest || !Array.isArray(manifest.files)) return { done: true, version: null, message: '還沒有 wiki 資料檔' };
  if (await getMeta(db, 'kb_version') === manifest.version) return { done: true, version: manifest.version };

  let cur = JSON.parse((await getMeta(db, 'kb_cursor')) || 'null');
  if (!cur || cur.version !== manifest.version) cur = { version: manifest.version, file: 0, page: 0, changed: 0, skipped: 0 };
  const files = manifest.files;

  const day = new Date().toISOString().slice(0, 10); // 依 UTC 計日，和 Cloudflare 每日免費額度重置時間（台灣早上 8 點）一致
  const usedToday = Number(await getMeta(db, 'kb_rows:' + day)) || 0;
  const readToday = Number(await getMeta(db, 'kb_reads:' + day)) || 0;
  if (usedToday >= DAILY_ROW_BUDGET || readToday >= DAILY_READ_BUDGET) {
    return { done: false, paused: true, version: manifest.version, message: '今天的匯入額度用完了，明天會自動繼續（避免影響論壇和會員功能）', progress: { file: cur.file, files: files.length } };
  }

  // 找到下一個有變動的檔案
  const tags = JSON.parse((await getMeta(db, 'kb_files')) || '{}');
  let tag = '';
  for (let n = 0; cur.page === 0 && cur.file < files.length; n++) {
    if (n >= MAX_CHECKS) break;
    const name = files[cur.file].name;
    tag = await assetTag(env, origin, `/data/kb/${name}`);
    if (!tag || tags[name] !== tag) break;
    cur.file++;
  }

  let rows = 0, reads = 0;
  const count = (r) => { rows += (r.meta && r.meta.rows_written) || 0; reads += (r.meta && r.meta.rows_read) || 0; };
  const f = files[cur.file];
  if (f) {
    // 先記下「正在處理這個檔案」。如果這次中途被中斷，下次才知道已經試過幾次
    cur.tries = cur.trying === f.name + ':' + cur.page ? (cur.tries || 0) + 1 : 1;
    cur.trying = f.name + ':' + cur.page;
    await setMeta(db, 'kb_cursor', JSON.stringify(cur)).run();
    if (cur.tries > MAX_TRIES) {
      console.error('import skipped file', f.name);
      cur.file++; cur.page = 0;
    } else {
      const data = await loadAsset(env, origin, `/data/kb/${f.name}`);
      const pages = data && data.game && Array.isArray(data.pages) ? data.pages : [];
      // 一次讀出這個遊戲每頁目前的版本，沒變的就跳過
      const known = new Map();
      if (pages.length) {
        const r = await db.prepare(`SELECT page, revid FROM kb_pages WHERE game=? AND page LIKE 'http%'`).bind(data.game).all();
        count(r);
        for (const x of r.results) known.set(x.page, String(x.revid));
      }
      const deletes = [], chunkRows = [], pageRows = [];
      let bytes = 0;
      while (cur.page < pages.length && pageRows.length < MAX_CHANGED_PAGES && bytes < MAX_BYTES) {
        const p = pages[cur.page++];
        const rev = storedRevid(p);
        if (known.get(p.url) === rev) { cur.skipped++; continue; }
        if (known.has(p.url)) deletes.push(deletePage(db, data.game, p.page, p.url));
        known.set(p.url, rev);
        const chunks = (p.chunks || []).filter((c) => c && c.body);
        for (const c of chunks) {
          const heading = p.src === 'zh' ? (p.title || '') + (c.heading ? ' › ' + c.heading : '') : (c.heading || '');
          chunkRows.push([data.game, p.page, heading, c.body, p.url, rev, p.fetched || '']);
          bytes += c.body.length * (p.src === 'zh' ? 3 : 1);
        }
        pageRows.push([data.game, p.url, rev, p.fetched || '', chunks.length]);
        cur.changed++;
      }
      if (pageRows.length) {
        const pick = (n) => Array.from({ length: n }, (_, i) => `json_extract(value,'$[${i}]')`).join(',');
        const res = await db.batch([
          ...deletes,
          db.prepare(`INSERT INTO kb(game,page,heading,body,url,revid,fetched) SELECT ${pick(7)} FROM json_each(?)`).bind(JSON.stringify(chunkRows)),
          db.prepare(`INSERT OR REPLACE INTO kb_pages(game,page,revid,fetched,chunks) SELECT ${pick(5)} FROM json_each(?)`).bind(JSON.stringify(pageRows)),
        ]);
        res.forEach(count);
      }
      if (cur.page >= pages.length) {
        // 指紋只在整個檔案都處理完才記下來
        const t = tag || await assetTag(env, origin, `/data/kb/${f.name}`);
        if (pages.length && t) tags[f.name] = t;
        cur.file++; cur.page = 0;
      }
    }
  }

  const done = cur.file >= files.length;
  const writes = [
    setMeta(db, 'kb_cursor', JSON.stringify(cur)),
    setMeta(db, 'kb_files', JSON.stringify(tags)),
    setMeta(db, 'kb_rows:' + day, String(usedToday + rows)),
    setMeta(db, 'kb_reads:' + day, String(readToday + reads)),
  ];
  if (done) {
    writes.push(db.prepare(`DELETE FROM kb_pages WHERE page NOT LIKE 'http%'`));
    writes.push(setMeta(db, 'kb_version', manifest.version));
    writes.push(setMeta(db, 'kb_generated', manifest.generated || ''));
  }
  await db.batch(writes);
  return {
    done, version: manifest.version,
    progress: { file: cur.file, files: files.length, changed: cur.changed, skipped: cur.skipped, rows, reads },
  };
}

export async function kbStatus(env) {
  const db = env.DB;
  const rows = await db.prepare(`SELECT game, COUNT(*) AS pages, SUM(chunks) AS chunks, MAX(fetched) AS fetched FROM kb_pages WHERE page LIKE 'http%' GROUP BY game`).all();
  return {
    version: await getMeta(db, 'kb_version'),
    generated: await getMeta(db, 'kb_generated'),
    games: rows.results,
  };
}

// --- 搜尋 ---

// 把中文問題裡認得的詞，換成英文 wiki 的頁面名稱
export function glossaryHits(game, text) {
  const out = [];
  const list = GLOSSARY[game] || [];
  // 長的詞先比對，避免「鑽石鎬」被拆成「鑽石」
  const sorted = [...list].sort((a, b) => b[0].length - a[0].length);
  let rest = text;
  for (const [zh, en] of sorted) {
    if (rest.includes(zh)) {
      out.push(en);
      rest = rest.split(zh).join(' ');
    }
  }
  return out;
}

function ftsTerm(s) {
  const words = String(s).toLowerCase().match(/[a-z0-9]+/g);
  if (!words || !words.length) return null;
  return '"' + words.slice(0, 6).join(' ') + '"';
}

export async function searchKb(env, game, { pages = [], keywords = [], intent = [] }, limit = 7) {
  const db = env.DB;
  const seen = new Set();
  const results = [];
  const add = (r) => {
    const key = r.page + '|' + r.heading + '|' + r.body.slice(0, 40);
    if (seen.has(key)) return;
    seen.add(key);
    results.push(r);
  };

  // 0. 問題的類型（怎麼做、在哪裡、怎麼打…）：先找那一頁裡對應的段落，例如「熔爐怎麼做」找 Furnace 頁的合成段落
  const it = intent.map(ftsTerm).filter(Boolean);
  if (it.length) {
    for (const p of pages.slice(0, 2)) {
      const t = ftsTerm(p);
      if (!t) continue;
      const r = await db.prepare(
        `SELECT page, heading, body, url, revid, fetched FROM kb WHERE kb MATCH ? AND game=? ORDER BY bm25(kb, 0, 10.0, 6.0, 1.0) LIMIT 6`
      ).bind(`page:${t} AND (${it.join(' OR ')})`, game).all();
      const exact = r.results.filter((x) => x.page.toLowerCase() === String(p).toLowerCase());
      for (const x of exact.filter((y) => sourceKind(y.revid) === 'en').slice(0, 2)) add(x);
    }
  }

  // 1. 直接比對頁面名稱：取那一頁開頭的幾段
  for (const p of pages.slice(0, 3)) {
    const t = ftsTerm(p);
    if (!t) continue;
    const r = await db.prepare(
      `SELECT page, heading, body, url, revid, fetched FROM kb WHERE kb MATCH ? AND game=? ORDER BY rowid LIMIT 80`
    ).bind(`page:${t}`, game).all();
    if (results.length >= 8) break;
    const exact = r.results.filter((x) => x.page.toLowerCase() === String(p).toLowerCase());
    for (const x of exact.filter((y) => sourceKind(y.revid) === 'en').slice(0, 2)) add(x);
    for (const x of exact.filter((y) => sourceKind(y.revid) === 'zh').slice(0, 2)) add(x);
  }

  // 2. 全文搜尋（標題權重比較高）
  const terms = [...new Set([...pages, ...keywords].map(ftsTerm).filter(Boolean))].slice(0, 8);
  if (terms.length) {
    const r = await db.prepare(
      `SELECT page, heading, body, url, revid, fetched FROM kb WHERE kb MATCH ? AND game=? ORDER BY bm25(kb, 0, 10.0, 4.0, 1.0) LIMIT 12`
    ).bind(terms.join(' OR '), game).all();
    for (const x of r.results) add(x);
  }
  return results.slice(0, limit);
}
