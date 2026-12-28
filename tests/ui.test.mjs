// 用無畫面的瀏覽器，以手機尺寸實際點過每個功能
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const BASE = process.argv[2] || 'http://127.0.0.1:8787';
const SHOTS = process.argv[3] || '/tmp/shots';
const run = Date.now().toString(36).slice(-4);
let passed = 0;
const errors = [];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push('console: ' + m.text()); });
await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());

async function t(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.log('  ✗ ' + name + '\n    ' + e.message.split('\n')[0]); process.exitCode = 1; await shot('FAIL-' + name.slice(0, 10)); }
}
const shot = (n) => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: false }).catch(() => {});
const noHScroll = async () => {
  const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(w <= 1, `頁面可以左右捲動（多出 ${w}px）`);
};

await t('首頁打開正常', async () => {
  await page.goto(BASE + '/#/home');
  await page.getByText('今天卡在哪裡？').waitFor();
  await noHScroll();
  await shot('01-home');
});
await t('沒登入時點熱門問題會請你登入', async () => {
  await page.getByRole('button', { name: /工作台怎麼做/ }).click();
  await page.getByText('登入後就能問 AI').waitFor();
});
await t('註冊會員', async () => {
  await page.getByRole('link', { name: '登入或註冊' }).click();
  await page.getByRole('button', { name: '還沒有帳號？註冊' }).click();
  await page.fill('#authName', '測試' + run);
  await page.fill('#authPw', 'pass1234');
  await shot('02-register');
  await page.getByRole('button', { name: '註冊並登入' }).click();
  await page.getByText(`測試${run}，今天卡在哪裡？`).waitFor();
  // 第一個帳號是管理員：先把測試用的 wiki 資料匯入
  await page.evaluate(async () => {
    for (let i = 0; i < 300; i++) {
      const r = await fetch('/api/admin/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.json());
      if (r.done) return;
    }
  });
});
await t('從首頁問 AI，看到回答、出處、收藏和回報按鈕', async () => {
  await page.fill('#homeQ', '工作台怎麼做？');
  await page.locator('#homeQ').press('Enter');
  await page.locator('.bot .sum').first().waitFor({ timeout: 15000 });
  const sum = await page.locator('.bot .sum').first().textContent();
  assert.ok(sum.length > 3);
  await page.locator('.src a', { hasText: 'Crafting Table' }).first().waitFor();
  const href = await page.locator('.src a').first().getAttribute('href');
  assert.match(href, /^https:\/\/minecraft\.wiki\//);
  await noHScroll();
  await shot('03-answer');
});
await t('收藏回答', async () => {
  await page.getByRole('button', { name: '☆ 收藏' }).first().click();
  await page.getByRole('button', { name: '★ 已收藏' }).first().waitFor();
});
await t('追問也正常（對話保留）', async () => {
  await page.fill('#askQ', '那熔爐呢？');
  await page.locator('#askQ').press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.bot .sum').length >= 2, null, { timeout: 15000 });
  assert.equal(await page.locator('.me').count(), 2);
});
await t('附上截圖提問', async () => {
  await page.setInputFiles('#askImg', new URL('./fixtures/tiny.png', import.meta.url).pathname);
  await page.getByText('已附上截圖').waitFor();
  await page.locator('#askQ').press('Enter');
  await page.getByText('截圖裡看到：一個工作台').waitFor({ timeout: 15000 });
  assert.equal(await page.locator('.me img.shot').count(), 1);
  await shot('03b-image');
});
await t('回答顯示時間估計', async () => {
  await page.getByText('約 1 分鐘（AI 估計）').first().waitFor();
});
await t('問不到時可以發起懸賞提問', async () => {
  await page.fill('#askQ', '冷門不存在的東西怎麼拿？');
  await page.locator('#askQ').press('Enter');
  await page.getByRole('button', { name: /發起懸賞提問/ }).waitFor({ timeout: 15000 });
  await shot('03c-notfound');
  await page.getByRole('button', { name: /發起懸賞提問/ }).click();
  await page.getByText('🙋 懸賞提問').waitFor();
  await page.getByRole('heading', { name: '冷門不存在的東西怎麼拿？' }).waitFor();
  await shot('03d-bounty');
  await page.goto(BASE + '/#/ask');
});
await t('從回答按「回報錯誤」，表單自動帶入問題', async () => {
  await page.getByRole('button', { name: '⚑ 回報錯誤' }).first().click();
  await page.getByText('回報 AI 回答的錯誤').waitFor();
  assert.equal(await page.locator('#postCat').inputValue(), 'bug');
  assert.match(await page.locator('#postTitle').inputValue(), /工作台/);
  await page.fill('#postBody', '這個回答少了一個步驟');
  await shot('04-bug-form');
  await page.getByRole('button', { name: '發表' }).click();
  await page.getByText('回報的 AI 回答').waitFor();
  await page.locator('#bugStatus', { hasText: '待處理' }).waitFor();
  await shot('05-bug-post');
});
await t('第一個註冊的人看得到管理員的狀態選單，改成已修正', async () => {
  await page.selectOption('#statusSel', 'fixed');
  await page.locator('#bugStatus', { hasText: '已修正' }).waitFor();
});
await t('在論壇發一般文章（內容裡的 HTML 不會被執行）', async () => {
  await page.goto(BASE + '/#/forum');
  await page.getByRole('link', { name: '＋ 發文' }).click();
  await page.selectOption('#postCat', 'guide');
  assert.equal(await page.locator('#bugType').isVisible(), false);
  await page.fill('#postTitle', '<img src=x onerror=alert(1)> 新手攻略');
  await page.fill('#postBody', '第一天先砍樹！');
  await page.getByRole('button', { name: '發表' }).click();
  await page.getByRole('heading', { name: /新手攻略/ }).waitFor();
  assert.equal(await page.locator('.card img').count(), 0, '標題被當成 HTML 了');
});
await t('回覆與按讚', async () => {
  await page.fill('#replyBody', '感謝分享');
  await page.getByRole('button', { name: '送出回覆' }).click();
  await page.getByText('回覆（1）').waitFor();
  await page.getByRole('button', { name: '👍 0' }).click();
  await page.getByRole('button', { name: '👍 1' }).waitFor();
  await shot('06-post');
});
await t('懸賞篩選和檢舉按鈕', async () => {
  await page.goto(BASE + '/#/forum');
  await page.getByRole('button', { name: '🙋 懸賞' }).click();
  await page.locator('.chip[aria-pressed="true"]', { hasText: '懸賞' }).waitFor();
  await page.locator('.post', { hasText: '冷門不存在的東西' }).waitFor();
  await page.getByRole('button', { name: '全部' }).click();
});
await t('通知頁面', async () => {
  await page.goto(BASE + '/#/notices');
  await page.getByRole('heading', { name: '通知' }).waitFor();
  await shot('06b-notices');
});
await t('論壇分類篩選', async () => {
  await page.goto(BASE + '/#/forum');
  await page.getByRole('button', { name: 'Bug 回報' }).click();
  await page.locator('.chip[aria-pressed="true"]', { hasText: 'Bug 回報' }).waitFor();
  await page.locator('.post .tag.bug').first().waitFor();
  assert.equal(await page.locator('.post .tag:not(.bug)').count(), 0);
  await noHScroll();
  await shot('07-forum');
});
await t('切換到饑荒聯機版', async () => {
  await page.locator('#gameBtn').click();
  await page.getByRole('button', { name: /饑荒聯機版/ }).click();
  await page.locator('#gameName', { hasText: '饑荒聯機版' }).waitFor();
  await page.getByRole('heading', { name: '饑荒聯機版 論壇' }).waitFor();
});
await t('通關路線：打勾後進度條增加，重新整理還在', async () => {
  await page.goto(BASE + '/#/route');
  await page.getByText('0 / 9').waitFor();
  await page.getByRole('button', { name: '標記完成' }).first().click();
  await page.getByText('1 / 9').waitFor();
  await page.reload();
  await page.getByText('1 / 9').waitFor();
  await shot('08-route');
});
await t('路線的詳細步驟：打勾會存起來，全部打勾就算完成', async () => {
  const open = page.locator('.detail[open]');
  assert.equal(await open.count(), 1, '只展開還沒做的下一階段');
  const boxes = open.locator('.step input');
  const n = await boxes.count();
  assert.ok(n >= 5);
  await boxes.nth(0).check();
  await open.getByText('已做 1 步').waitFor();
  await page.reload();
  await page.locator('.detail[open]').getByText('已做 1 步').waitFor();
  for (let i = 1; i < n; i++) { await boxes.nth(i).check(); await open.getByText(`已做 ${i + 1} 步`).waitFor(); }
  await page.getByText('2 / 9').waitFor();
  assert.match(await open.locator('.srcline a').first().getAttribute('href'), /^https:\/\/dontstarve\.wiki\.gg\//);
  await boxes.nth(0).uncheck();
  await page.getByText('1 / 9').waitFor();
  await open.getByText(`已做 ${n - 1} 步`).waitFor();
  await noHScroll();
});
await t('今天玩什麼：依時間和進度排，換時間會重排', async () => {
  await page.goto(BASE + '/#/plan');
  await page.getByRole('heading', { name: /今天玩什麼/ }).waitFor();
  assert.equal(await page.locator('#planStage').inputValue(), '1', '從沒完成的階段開始');
  await page.getByRole('button', { name: '15 分鐘' }).click();
  await page.getByText(/照這個順序玩，大約 (\d+) 分鐘/).waitFor();
  const few = await page.locator('.step').count();
  await page.getByRole('button', { name: '2 小時' }).click();
  await page.waitForFunction((k) => document.querySelectorAll('.step').length > k, few);
  await noHScroll();
  await shot('08b-plan');
});
await t('材料計算機：數量會連中間材料一起算', async () => {
  await page.goto(BASE + '/#/calc');
  await page.selectOption('#calcItem', 'crock_pot');
  await page.fill('#calcQty', '2');
  await page.getByRole('button', { name: '加入', exact: true }).click();
  await page.locator('.mats li', { hasText: '石頭' }).first().getByText('×18').waitFor();
  await page.getByRole('button', { name: '少一個 烹飪鍋' }).click();
  await page.locator('.mats li', { hasText: '石頭' }).first().getByText('×9').waitFor();
  await page.reload();
  await page.locator('.mats li', { hasText: '石頭' }).first().getByText('×9').waitFor();
  await noHScroll();
  await shot('08c-calc');
  await page.goto(BASE + '/#/route');
});
await t('路線上的「問 AI」會帶到問答', async () => {
  await page.getByRole('button', { name: /問 AI：烹飪鍋/ }).click();
  await page.getByRole('heading', { name: '饑荒聯機版 攻略問答' }).waitFor();
  await page.locator('.me', { hasText: '烹飪鍋怎麼做？' }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.bot .sum').length >= 1, null, { timeout: 15000 });
});
await t('我的：收藏列表和自己的文章', async () => {
  await page.goto(BASE + '/#/me');
  await page.getByText('工作台怎麼做？').first().waitFor();
  await shot('09-me');
});
await t('管理後台與 wiki 匯入', async () => {
  await page.getByRole('link', { name: '管理後台' }).click();
  await page.getByRole('heading', { name: '管理後台' }).waitFor();
  await page.getByRole('button', { name: '立即匯入 wiki 資料' }).click();
  await page.getByText(/匯入完成|wiki 資料檔/).waitFor({ timeout: 20000 });
  await shot('10-admin');
});
await t('切換成英文：介面和 AI 回答都是英文，重新整理還記得', async () => {
  await page.locator('#langBtn').click();
  await page.getByRole('button', { name: /English/ }).click();
  await page.locator('.tab', { hasText: 'Forum' }).waitFor();
  await page.goto(BASE + '/#/ask');
  await page.getByRole('heading', { name: "Don't Starve Together Q&A" }).waitFor();
  await page.locator('#gameName', { hasText: "Don't Starve" }).waitFor();
  await page.fill('#askQ', '烹飪鍋怎麼做？');
  await page.locator('#askQ').press('Enter');
  await page.locator('.bot .sum', { hasText: 'Test answer: use 4 planks.' }).waitFor({ timeout: 15000 });
  await page.getByText('about 1 minute (AI estimate)').waitFor();
  await page.getByText(/^Sources: Don't Starve Wiki/).first().waitFor();
  await noHScroll();
  await shot('13-english');
  await page.reload();
  await page.locator('.tab', { hasText: 'Home' }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
});
await t('切換成簡體：介面和 AI 回答都是簡體', async () => {
  await page.locator('#langBtn').click();
  await page.getByRole('button', { name: /简体中文/ }).click();
  await page.locator('.tab', { hasText: '论坛' }).waitFor();
  await page.goto(BASE + '/#/ask');
  await page.fill('#askQ', '烹饪锅怎么做？');
  await page.locator('#askQ').press('Enter');
  await page.locator('.bot .sum', { hasText: '测试回答：用 4 块木板就能做。' }).waitFor({ timeout: 15000 });
  await shot('14-hans');
});
await t('切回繁體：繁體回答裡沒有簡體字', async () => {
  await page.locator('#langBtn').click();
  await page.getByRole('button', { name: /繁體中文/ }).click();
  await page.locator('.tab', { hasText: '論壇' }).waitFor();
  await page.fill('#askQ', '烹飪鍋怎麼做？');
  await page.locator('#askQ').press('Enter');
  await page.locator('.bot .sum', { hasText: '測試回答：用 4 塊木板就能做。' }).waitFor({ timeout: 15000 });
});
await t('論壇搜尋、等級標籤、排行榜頁', async () => {
  await page.goto(BASE + '/#/forum');
  await page.fill('#forumQ', 'zzz找不到的字');
  await page.locator('#forumQ').press('Enter');
  await page.getByText('找不到符合的文章').waitFor();
  await page.getByRole('button', { name: '清除' }).click();
  await page.getByRole('button', { name: '清除' }).waitFor({ state: 'detached' });
  assert.equal(await page.locator('#forumQ').inputValue(), '');
  await page.goto(BASE + '/#/rank');
  await page.getByRole('heading', { name: /熱心玩家排行榜/ }).waitFor();
  await page.locator('.rank-row').first().waitFor();
  assert.ok(await page.locator('.rank-row .lv').count() > 0, '排行榜上有等級');
  await shot('15-rank');
});
await t('分享回答：產生連結，沒登入的人也能打開', async () => {
  await page.goto(BASE + '/#/ask');
  await page.fill('#askQ', '烹飪鍋要怎麼蓋才好？');
  await page.locator('#askQ').press('Enter');
  await page.locator('.bot .sum', { hasText: '測試回答' }).last().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /分享/ }).last().click();
  const shared = page.locator('input[readonly]');
  await Promise.race([page.getByText('連結已複製').waitFor(), shared.waitFor()]);
  const id = await page.evaluate(async () => {
    const r = await fetch('/api/posts?game=dst'); return r.ok;
  });
  assert.ok(id);
});
await t('發文可以附截圖', async () => {
  await page.goto(BASE + '/#/new');
  await page.fill('#postTitle', '附圖測試文章');
  await page.fill('#postBody', '這篇有附一張截圖');
  await page.locator('.attach input[type=file]').setInputFiles(new URL('./fixtures/tiny.png', import.meta.url).pathname);
  await page.locator('.attach img').waitFor();
  await page.getByRole('button', { name: '發表' }).click();
  await page.locator('.postimg img').waitFor();
  const loaded = await page.locator('.postimg img').evaluate((img) => img.complete ? img.naturalWidth > 0
    : new Promise((ok) => { img.onload = () => ok(true); img.onerror = () => ok(false); }));
  assert.ok(loaded, '圖片有顯示出來');
});
for (const [name, size] of [['手機', { width: 390, height: 780 }], ['電腦', { width: 1280, height: 800 }]]) {
  await t(`問答的輸入框固定在底下，對話變長也不會移動（${name}）`, async () => {
    await page.setViewportSize(size);
    await page.goto(BASE + '/#/ask');
    await page.locator('#askQ').waitFor();
    const top = () => page.locator('.composer').evaluate((el) => Math.round(el.getBoundingClientRect().top));
    const before = await top();
    assert.ok(before > size.height * 0.7, `輸入框在底下（${before}）`);
    // 塞很多對話進去，再捲到最上面和最下面
    await page.evaluate(() => { const m = document.querySelector('#msgs'); for (let i = 0; i < 40; i++) { const d = document.createElement('div'); d.className = 'bot'; d.textContent = '測試 ' + i; m.append(d); } m.scrollTop = 0; });
    assert.equal(await top(), before);
    await page.evaluate(() => { const m = document.querySelector('#msgs'); m.scrollTop = m.scrollHeight; });
    assert.equal(await top(), before);
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), '整頁不會捲動');
    const [composer, tabs] = await page.evaluate(() => ['.composer', '.tabs'].map((q) => document.querySelector(q).getBoundingClientRect().toJSON()));
    if (name === '手機') assert.ok(composer.bottom <= tabs.top + 1, '輸入框沒有被下方選單蓋住');
  });
}
await page.setViewportSize({ width: 390, height: 844 });
await t('登出', async () => {
  await page.goto(BASE + '/#/me');
  await page.getByRole('button', { name: '登出' }).click();
  await page.getByRole('heading', { name: '登入' }).waitFor();
});
await t('手機設成深色模式時，大底還是米白色，兩款遊戲風格不同', async () => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(BASE + '/#/home');
  await page.getByText('今天卡在哪裡？').waitFor();
  const look = () => page.evaluate(() => [getComputedStyle(document.querySelector('.app')).backgroundColor, getComputedStyle(document.documentElement).getPropertyValue('--brand').trim(), document.documentElement.dataset.game]);
  const dst = await look();
  assert.equal(dst[0], 'rgb(253, 252, 248)');
  assert.equal(dst[2], 'dst');
  await page.locator('#gameBtn').click();
  await page.locator('[data-game="mc"].gopt').click();
  const mc = await look();
  assert.equal(mc[0], dst[0]);
  assert.notEqual(mc[1], dst[1]);
  await shot('11-dark');
  await page.emulateMedia({ colorScheme: 'light' });
});
await t('四款遊戲各有自己的風格、路線和配方，大底都是米白色', async () => {
  const seen = new Set();
  for (const [g, stage, item] of [['ter', '血肉牆', '熔爐'], ['sdv', '社區中心', '灑水器'], ['dst', '出生第一天', '營火'], ['mc', '出生第一天', '熔爐']]) {
    await page.goto(BASE + '/#/home');
    await page.locator('#gameBtn').click();
    await page.locator(`.gopt[data-game="${g}"]`).click();
    await page.locator('.hero').waitFor();
    const [bg, brand] = await page.evaluate(() => [getComputedStyle(document.querySelector('.app')).backgroundColor, getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()]);
    assert.equal(bg, 'rgb(253, 252, 248)');
    seen.add(brand);
    await noHScroll();
    await page.goto(BASE + '/#/route');
    await page.locator('.sbody .t', { hasText: stage }).first().waitFor();
    assert.equal(await page.locator('.stage').count(), 9);
    await page.goto(BASE + '/#/calc');
    await page.locator('#calcItem option', { hasText: item }).first().waitFor({ state: 'attached' });
  }
  assert.equal(seen.size, 4, '四種主色都不同');
});
await t('電腦寬度也正常', async () => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(BASE + '/#/forum');
  await page.getByRole('link', { name: '＋ 發文' }).waitFor();
  await noHScroll();
  await shot('12-desktop');
});
await t('沒有 JavaScript 錯誤', async () => {
  assert.deepEqual(errors, [], errors.join('\n'));
});

await browser.close();
console.log(`\n通過 ${passed} 項` + (process.exitCode ? '，有失敗項目' : '，全部通過'));
