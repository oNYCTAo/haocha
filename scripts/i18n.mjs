// 收集所有要翻譯的文字，產生簡體中文對照表，並檢查英文翻譯有沒有缺。
//   node scripts/i18n.mjs          產生 public/i18n/zh-Hans.js，列出缺少的英文翻譯
//   node scripts/i18n.mjs --check  只檢查（缺翻譯或簡體表過期就失敗，給測試用）
import { readFile, writeFile, readdir } from 'node:fs/promises';
import * as OpenCC from 'opencc-js';

const root = new URL('../', import.meta.url);
const read = (p) => readFile(new URL(p, root), 'utf8');
const CJK = /[\u3000-\u9fff\uff00-\uffef]/;
const keys = new Set();
const add = (s) => { if (s && CJK.test(s)) keys.add(s.replace(/\\n/g, '\n').replace(/\\'/g, "'")); };

// 前端：t('…') 和最上面的常數
const app = await read('public/app.js');
for (const m of app.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)) add(m[1]);
for (const m of app.matchAll(/\bt\(p\.bounty \? '([^']*)' : '([^']*)'/g)) { add(m[1]); add(m[2]); }
const head = app.split('const state = {')[0];
for (const m of head.matchAll(/'((?:[^'\\]|\\.)*)'/g)) add(m[1]);
const bounty = app.match(/const BOUNTY_TEXT = '((?:[^'\\]|\\.)*)'/);
const lvl = app.match(/const LEVEL_NAMES = \[([^\]]*)\]/);
for (const m of lvl[1].matchAll(/'([^']*)'/g)) add(m[1]);
add(bounty[1]);

// 材料計算機的物品名稱和取得方法
const recipes = await read('public/recipes.js');
for (const m of recipes.matchAll(/\b[nh]: '((?:[^'\\]|\\.)*)'/g)) add(m[1]);

// 頁面上固定的文字
const html = await read('public/index.html');
for (const m of html.matchAll(/data-i18n>([^<]+)</g)) add(m[1]);
for (const m of html.matchAll(/aria-label="([^"]+)"[^>]*data-i18n-label/g)) add(m[1]);

// 伺服器：會回給使用者的訊息（不含提示詞、詞彙表、測試用假資料）
for (const f of await readdir(new URL('src/', root))) {
  if (!f.endsWith('.js') || ['glossary.js', 'schema.js', 'i18n.js'].includes(f)) continue;
  let src = await read('src/' + f);
  if (f === 'ai.js') {
    src = src.replace(/export async function aiCheck[\s\S]*?\n}\n/, '').replace(/const SEEN_LANG[\s\S]*?\n\};?\n/, '').replace(/const LANG_RULE[\s\S]*?\n\};\n/, '')
      .replace(/\/\/ 本機測試用的假 AI[\s\S]*$/, '').replace(/async function progressText[\s\S]*?\n}\n/, '');
  }
  for (const line of src.split('\n')) {
    if (/^\s*\/\//.test(line)) continue;
    for (const m of line.replace(/\/\/ .*$/, '').matchAll(/'((?:[^'\\]|\\.)*)'/g)) add(m[1]);
  }
}

const EN = (await import(new URL('public/i18n/en.js', root))).default;
const missing = [...keys].filter((k) => !EN[k]);
const unused = Object.keys(EN).filter((k) => !keys.has(k));

const toCn = OpenCC.Converter({ from: 'twp', to: 'cn' });
const hans = {};
for (const k of [...keys].sort()) { const v = toCn(k).replace(/暱/g, '昵'); if (v !== k) hans[k] = v; } // 跟 src/i18n.js 的 HANS_FIX 一致
const out = '// 自動產生（node scripts/i18n.mjs），不要手動修改。繁體 → 簡體\nexport default ' + JSON.stringify(hans, null, 1) + ';\n';

const check = process.argv.includes('--check');
let old = '';
try { old = await read('public/i18n/zh-Hans.js'); } catch { /* 第一次 */ }
if (!check) await writeFile(new URL('public/i18n/zh-Hans.js', root), out);
console.log(`要翻譯的文字 ${keys.size} 句，簡體對照 ${Object.keys(hans).length} 句`);
if (unused.length) console.log(`英文表裡沒用到的 ${unused.length} 句：\n` + unused.map((k) => '  ' + JSON.stringify(k)).join('\n'));
if (missing.length) console.log(`缺少英文翻譯 ${missing.length} 句：\n` + missing.map((k) => '  ' + JSON.stringify(k)).join('\n'));
if (check && (missing.length || old !== out)) {
  if (old !== out) console.log('zh-Hans.js 過期了，請執行 node scripts/i18n.mjs');
  process.exit(1);
}
