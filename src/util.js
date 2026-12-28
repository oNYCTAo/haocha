export const GAMES = { mc: 'Minecraft', dst: '饑荒聯機版', ter: '泰拉瑞亞', sdv: '星露谷物語' };
export const CATEGORIES = { guide: '攻略分享', help: '求助', chat: '心得閒聊', bug: 'Bug 回報' };
export const BUG_TYPES = { wrong: '攻略錯誤', outdated: '攻略過期', app: 'App 問題' };
export const BUG_STATUS = { open: '待處理', doing: '處理中', fixed: '已修正', rejected: '不處理' };

// message 用繁體中文寫，可以帶 {參數}；回給使用者時會依語言翻譯（見 i18n.js）
export class HttpError extends Error {
  constructor(status, message, params) {
    super(params ? message.replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? String(params[k]) : m)) : message);
    this.status = status; this.key = message; this.params = params;
  }
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

export const now = () => Date.now();

// 台灣時間的日期字串，用來計算每日 AI 次數
export function today() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

export function str(v, { min = 0, max = 2000, name = '內容' } = {}) {
  if (typeof v !== 'string') v = v == null ? '' : String(v);
  v = v.replace(/\r\n/g, '\n').trim();
  if (v.length < min) throw new HttpError(400, min <= 1 ? '請填寫{name}' : '{name}至少要 {min} 個字', { name, min });
  if (v.length > max) throw new HttpError(400, '{name}最多 {max} 個字', { name, max });
  return v;
}

export function oneOf(v, obj, name) {
  if (!Object.prototype.hasOwnProperty.call(obj, v)) throw new HttpError(400, '{name}不正確', { name });
  return v;
}

export function int(v, name = 'id') {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, '{name}不正確', { name });
  return n;
}

export async function readJson(request) {
  const ct = request.headers.get('content-type') || '';
  if (!ct.includes('application/json')) throw new HttpError(415, '請用 JSON 送出');
  const len = Number(request.headers.get('content-length') || 0);
  if (len > 2_000_000) throw new HttpError(413, '資料太大了（例如圖片太大）');
  try { return await request.json(); } catch { throw new HttpError(400, '資料格式不正確'); }
}

// 固定時間窗的簡單次數限制
export async function rateLimit(db, key, limit, windowMs) {
  const t = now();
  const row = await db.prepare(`SELECT count, window_start FROM rate WHERE key=?`).bind(key).first();
  if (!row || t - row.window_start > windowMs) {
    await db.prepare(`INSERT OR REPLACE INTO rate(key,count,window_start) VALUES(?,1,?)`).bind(key, t).run();
    return;
  }
  if (row.count >= limit) {
    const wait = Math.ceil((windowMs - (t - row.window_start)) / 1000);
    throw new HttpError(429, '太頻繁了，請 {wait} 秒後再試', { wait });
  }
  await db.prepare(`UPDATE rate SET count=count+1 WHERE key=?`).bind(key).run();
}
