// wiki 攻略資料庫：從網站自己的 /data/kb/ 檔案匯入 D1，並提供全文搜尋。
import { GLOSSARY } from './glossary.js';

const ROWS_PER_INSERT = 14; // 7 欄 × 14 列 = 98 個參數（D1 上限 100）
const STATEMENT_BUDGET = 40; // 每次呼叫最多送出的 SQL 數（免費方案有上限）

async function getMeta(db, key) {
  const r = await db.prepare(`SELECT value FROM meta WHERE key=?`).bind(key).first();
  return r ? r.value : null;
}
const setMeta = (db, key, value) =>
  db.prepare(`INSERT OR REPLACE INTO meta(key,value) VALUES(?,?)`).bind(key, value);

async function loadAsset(env, origin, path) {
  const res = await env.ASSETS.fetch(new Request(new URL(path, origin)));
  if (!res.ok) return null;
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('json')) return null; // SPA 會把不存在的路徑導回首頁
  return res.json();
}

// 匯入一小步。回傳 { done, version, progress }，沒做完就再呼叫一次。
export async function importStep(env, origin) {
  const db = env.DB;
  const manifest = await loadAsset(env, origin, '/data/kb/manifest.json');
  if (!manifest || !Array.isArray(manifest.files)) return { done: true, version: null, message: '還沒有 wiki 資料檔' };
  const doneVersion = await getMeta(db, 'kb_version');
  if (doneVersion === manifest.version) return { done: true, version: manifest.version };

  let cur = JSON.parse((await getMeta(db, 'kb_cursor')) || 'null');
  if (!cur || cur.version !== manifest.version) cur = { version: manifest.version, file: 0, page: 0, changed: 0, skipped: 0 };

  let budget = STATEMENT_BUDGET - 4; // 保留給讀取 meta 和寫入進度
  while (cur.file < manifest.files.length && budget > 0) {
    const f = manifest.files[cur.file];
    const data = await loadAsset(env, origin, `/data/kb/${f.name}`);
    if (!data || !Array.isArray(data.pages) || !data.game) { cur.file++; cur.page = 0; continue; }
    const pages = data.pages;
    // 一次讀出這個遊戲每頁目前的版本，沒變的就跳過
    const known = new Map();
    const rows = await db.prepare(`SELECT page, revid FROM kb_pages WHERE game=?`).bind(data.game).all();
    for (const r of rows.results) known.set(r.page, r.revid);
    budget -= 1;

    while (cur.page < pages.length) {
      const p = pages[cur.page];
      if (known.get(p.page) === p.revid) { cur.page++; cur.skipped++; continue; }
      const chunks = (p.chunks || []).filter((c) => c && c.body);
      const need = 2 + Math.ceil(chunks.length / ROWS_PER_INSERT);
      if (need > budget) break;
      const stmts = [db.prepare(`DELETE FROM kb WHERE game=? AND page=?`).bind(data.game, p.page)];
      for (let i = 0; i < chunks.length; i += ROWS_PER_INSERT) {
        const part = chunks.slice(i, i + ROWS_PER_INSERT);
        const sql = `INSERT INTO kb(game,page,heading,body,url,revid,fetched) VALUES ` +
          part.map(() => '(?,?,?,?,?,?,?)').join(',');
        const args = [];
        for (const c of part) args.push(data.game, p.page, c.heading || '', c.body, p.url, String(p.revid), p.fetched || '');
        stmts.push(db.prepare(sql).bind(...args));
      }
      stmts.push(db.prepare(
        `INSERT OR REPLACE INTO kb_pages(game,page,revid,fetched,chunks) VALUES(?,?,?,?,?)`
      ).bind(data.game, p.page, p.revid, p.fetched || '', chunks.length));
      await db.batch(stmts);
      budget -= stmts.length;
      cur.page++; cur.changed++;
    }
    if (cur.page >= pages.length) { cur.file++; cur.page = 0; } else break;
  }

  const done = cur.file >= manifest.files.length;
  const writes = [setMeta(db, 'kb_cursor', JSON.stringify(cur))];
  if (done) {
    writes.push(setMeta(db, 'kb_version', manifest.version));
    writes.push(setMeta(db, 'kb_generated', manifest.generated || ''));
  }
  await db.batch(writes);
  return {
    done, version: manifest.version,
    progress: { file: cur.file, files: manifest.files.length, changed: cur.changed, skipped: cur.skipped },
  };
}

export async function kbStatus(env) {
  const db = env.DB;
  const rows = await db.prepare(`SELECT game, COUNT(*) AS pages, SUM(chunks) AS chunks, MAX(fetched) AS fetched FROM kb_pages GROUP BY game`).all();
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

export async function searchKb(env, game, { pages = [], keywords = [] }, limit = 6) {
  const db = env.DB;
  const seen = new Set();
  const results = [];
  const add = (r) => {
    const key = r.page + '|' + r.heading + '|' + r.body.slice(0, 40);
    if (seen.has(key)) return;
    seen.add(key);
    results.push(r);
  };

  // 1. 直接比對頁面名稱：取那一頁開頭的幾段
  for (const p of pages.slice(0, 3)) {
    const t = ftsTerm(p);
    if (!t) continue;
    const r = await db.prepare(
      `SELECT page, heading, body, url, revid, fetched FROM kb WHERE kb MATCH ? AND game=? ORDER BY rowid LIMIT 40`
    ).bind(`page:${t}`, game).all();
    const exact = r.results.filter((x) => x.page.toLowerCase() === String(p).toLowerCase());
    for (const x of exact.slice(0, 3)) add(x);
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
