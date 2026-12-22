// 伺服器端的語言處理：訊息翻譯、簡繁轉換。
// 程式裡的訊息都用繁體中文寫，英文翻譯和前端共用 public/i18n/en.js，簡體用 OpenCC 自動轉。
import * as OpenCC from 'opencc-js';
import EN from '../public/i18n/en.js';

export const LANGS = ['zh-Hant', 'zh-Hans', 'en'];

// 轉換表在 Worker 啟動時建好（建表比較花時間，不能放在每次請求裡）
const cnToTw = OpenCC.Converter({ from: 'cn', to: 'twp' });
const twToCn = OpenCC.Converter({ from: 'twp', to: 'cn' });

// 「臺」在台灣日常和遊戲譯名裡多寫成「台」（工作台、平台）
export const toTraditional = (s) => cnToTw(String(s)).replace(/臺/g, '台');
// OpenCC 沒有轉的異體字，補上大陸常用寫法
const HANS_FIX = { '暱': '昵' };
export const toSimplified = (s) => twToCn(String(s)).replace(/[暱]/g, (c) => HANS_FIX[c]);

export function normLang(v) {
  return LANGS.includes(v) ? v : 'zh-Hant';
}

export function langOf(request) {
  return normLang(request.headers.get('x-hc-lang'));
}

const fill = (s, params) => (params ? s.replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? String(params[k]) : m)) : s);

// 翻譯一段繁體中文訊息（可以帶 {參數}）。參數如果本身是固定詞（例如欄位名稱），也一起翻。
export function tr(lang, key, params) {
  if (lang === 'en') {
    const p = params && Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === 'string' && EN[v] ? EN[v] : v]));
    return fill(EN[key] || key, p);
  }
  const s = fill(key, params);
  return lang === 'zh-Hans' ? toSimplified(s) : s;
}

// 把文字轉成這個語言的字體（英文不動）：AI 的回答、中文 wiki 的段落
export function script(lang, s) {
  if (s == null || s === '') return s;
  if (lang === 'zh-Hans') return toSimplified(s);
  if (lang === 'zh-Hant') return toTraditional(s);
  return s;
}
