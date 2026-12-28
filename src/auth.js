import { HttpError, json, now, str, rateLimit } from './util.js';

const SESSION_DAYS = 30;
const ITERATIONS = 10000;
const enc = new TextEncoder();

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

function randomHex(bytes) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return toHex(a);
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITERATIONS }, key, 256);
  return toHex(bits);
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function cookie(token, maxAge, request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `hc_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function readToken(request) {
  const c = request.headers.get('cookie') || '';
  const m = c.match(/(?:^|;\s*)hc_session=([a-f0-9]{64})/);
  return m ? m[1] : null;
}

export async function currentUser(env, request) {
  const token = readToken(request);
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.role, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`
  ).bind(token).first();
  if (!row || row.expires_at < now()) return null;
  return { id: row.id, username: row.username, role: row.role };
}

export function requireUser(user) {
  if (!user) throw new HttpError(401, '請先登入');
  return user;
}

export function requireAdmin(user) {
  requireUser(user);
  if (user.role !== 'admin') throw new HttpError(403, '只有管理員可以這樣做');
  return user;
}

function checkUsername(name) {
  const u = str(name, { min: 2, max: 16, name: '暱稱' });
  if (!/^[\p{L}\p{N}_\-.]+$/u.test(u)) throw new HttpError(400, '暱稱只能用中英文、數字和 _ - .');
  return u;
}

function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 6) throw new HttpError(400, '密碼至少要 6 個字');
  if (pw.length > 100) throw new HttpError(400, '密碼太長了');
  return pw;
}

async function startSession(env, request, user) {
  const token = randomHex(32);
  await env.DB.prepare(`INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,?)`)
    .bind(token, user.id, now() + SESSION_DAYS * 86400000).run();
  return json({ user }, 200, { 'set-cookie': cookie(token, SESSION_DAYS * 86400, request) });
}

export async function register(env, request, body) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  await rateLimit(env.DB, `reg:${ip}`, 100, 3600000); // 全班用同一個學校網路註冊時，看起來是同一個 IP
  const username = checkUsername(body.username);
  const password = checkPassword(body.password);
  const exists = await env.DB.prepare(`SELECT id FROM users WHERE username=?`).bind(username).first();
  if (exists) throw new HttpError(409, '這個暱稱已經有人用了');
  const count = await env.DB.prepare(`SELECT COUNT(*) AS n FROM users`).first();
  const role = count.n === 0 ? 'admin' : 'user'; // 第一個註冊的人是管理員
  const salt = randomHex(16);
  const pass_hash = await hashPassword(password, salt);
  const r = await env.DB.prepare(
    `INSERT INTO users(username,pass_hash,salt,role,created_at) VALUES(?,?,?,?,?)`
  ).bind(username, pass_hash, salt, role, now()).run();
  return startSession(env, request, { id: r.meta.last_row_id, username, role });
}

export async function login(env, request, body) {
  const username = str(body.username, { min: 1, max: 16, name: '暱稱' });
  await rateLimit(env.DB, `login:${username.toLowerCase()}`, 10, 600000);
  const row = await env.DB.prepare(`SELECT id, username, role, pass_hash, salt FROM users WHERE username=?`)
    .bind(username).first();
  const pw = typeof body.password === 'string' ? body.password : '';
  if (!row || !safeEqual(await hashPassword(pw, row.salt), row.pass_hash)) {
    throw new HttpError(401, '暱稱或密碼不對');
  }
  return startSession(env, request, { id: row.id, username: row.username, role: row.role });
}

export async function logout(env, request) {
  const token = readToken(request);
  if (token) await env.DB.prepare(`DELETE FROM sessions WHERE token=?`).bind(token).run();
  return json({ ok: true }, 200, { 'set-cookie': cookie('', 0, request) });
}
