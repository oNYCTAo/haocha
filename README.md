# 好查攻略

問一句，AI 從好查攻略的資料庫找答案給你。目前收錄 **Minecraft**、**饑荒聯機版**、**泰拉瑞亞**和**星露谷物語**。

線上試用：https://haocha.strategyguide.workers.dev

期末專題作品，作者：1132327 陳賴昊。

## 功能

- **AI 攻略問答**：用中文提問，AI 只從好查攻略的資料庫抓資料回答，不會上網另外找資料；每個回答都附上出處連結，方便自己核對（AI 偶爾還是可能講錯，看到錯誤可以按「回報錯誤」）。資料庫裡的內容來自 wiki、官方更新公告，以及管理員審核過的玩家解答。回答會一個字一個字顯示，還會估計大概要花多少遊戲時間，也會依照你的通關進度給提醒。AI 額度用完時，會自動改用一般搜尋。
- **語言切換**：介面可以選繁體中文、简体中文或 English，AI 也會用同一個語言回答。選繁體時，AI 回答裡如果混到簡體字，會自動轉成繁體（簡體同理，用 OpenCC 轉換）。
- **截圖提問**：拍下遊戲畫面上傳，AI 先看懂圖片裡的東西，再到好查攻略的資料庫找答案。
- **懸賞提問**：AI 找不到答案時，可以一鍵發到論壇請玩家幫忙。最佳解答經管理員確認後，會收進 AI 資料庫，之後大家問到就答得出來。
- **會員**：用暱稱加密碼註冊。
- **玩家論壇**：分成攻略分享、求助、心得閒聊、Bug 回報四類，可以回覆、按讚、選最佳解答和檢舉。
- **通知**：有人回覆你、你的回答被選為最佳解答、Bug 狀態更新時，右上角的鈴鐺會提醒你。
- **Bug 回報**：在 AI 回答下按「回報錯誤」，會自動附上原本的問題和回答。管理員可以更新處理狀態。
- **收藏**：收藏好用的回答。
- **通關路線**：兩款遊戲各 9 個階段，每階段有詳細步驟、注意事項、要做的東西和 wiki 出處，可以一步一步打勾。
- **今天玩什麼**：選有多少時間，App 依照通關進度排出接下來要做的事。
- **材料計算機**：選要做的東西和數量，算出總共要收集多少材料。
- **四種風格**：Minecraft 是草方塊、饑荒聯機版是手繪營火、泰拉瑞亞和星露谷物語是像素風（插圖都是自己畫的，沒有使用遊戲素材）。
- **管理後台**：看會員數、待處理 Bug、檢舉、待收進 AI 的玩家答案、每天的 AI 使用量，也可以手動匯入 wiki 資料。

## 架構

| 部分 | 用什麼 | 費用 |
|---|---|---|
| 網站與後端 | Cloudflare Workers | 免費 |
| 資料庫 | Cloudflare D1（SQLite，含全文搜尋） | 免費 |
| AI | Cloudflare Workers AI | 每天免費額度 |
| wiki 同步 | GitHub Actions，每天自動執行 | 免費 |

AI 回答分三步：
1. AI 先把中文問題轉成要查的頁面名稱和關鍵字。
2. 只在好查攻略自己的資料庫（D1）裡找出相關段落。
3. AI 只根據這些段落用繁體中文回答；資料庫裡找不到，就直接說找不到，並建議發懸賞問玩家。

資料庫每天自動更新：GitHub Actions 每天凌晨抓一次 wiki 和官方公告，網站再每分鐘匯入一小部分（台灣時間早上 8 點到下午 2 點暫停，把免費額度留給使用者）。

## 資料來源與授權

- [Minecraft Wiki](https://minecraft.wiki/) 與 [中文 Minecraft Wiki](https://zh.minecraft.wiki/)：內容採用 CC BY-NC-SA 3.0，非商業使用、需標示出處。
- [Don't Starve Wiki](https://dontstarve.wiki.gg/) 與 [饑荒中文 Wiki](https://dontstarve.wiki.gg/zh/)：內容採用 CC BY-SA 4.0。
- [Terraria Wiki](https://terraria.wiki.gg/) 與 [泰拉瑞亞中文 Wiki](https://terraria.wiki.gg/zh/)：內容採用 CC BY-NC-SA 4.0，非商業使用、需標示出處。
- [Stardew Valley Wiki](https://stardewvalleywiki.com/) 與 [星露谷物語中文 Wiki](https://zh.stardewvalleywiki.com/)：內容採用 CC BY-NC-SA，非商業使用、需標示出處。
- 官方更新公告：Minecraft Java 版更新日誌（Mojang），以及饑荒聯機版、泰拉瑞亞、星露谷物語的 Steam 更新公告。只讓 AI 摘錄重點並附原文連結，不顯示原文。

App 裡的每個回答都會標出來源頁面。本專題為非商業的學生作品，與 Mojang、Klei 等遊戲公司無關。

## 資料夾

- `src/`：後端程式（Worker）
- `public/`：App 畫面
- `public/data/kb/`：wiki 資料（每天自動更新）
- `scripts/`：抓 wiki 的程式和頁面清單（`pages.json`）
- `src/routes.js`：通關路線的內容；`public/recipes.js`：材料計算機的配方
- `public/i18n/`：英文翻譯（`en.js`）和自動產生的簡體對照表（`zh-Hans.js`）
- `tests/`：自動測試

## 常用指令

```bash
npm install
npm run sync-wiki      # 抓 wiki 資料
npx wrangler dev       # 在本機執行
node tests/api.test.mjs http://127.0.0.1:8787   # 測試後端
```

新增介面文字後，執行 `node scripts/i18n.mjs` 產生簡體對照表，並檢查英文翻譯有沒有缺。

想加新的 wiki 頁面，把頁面名稱加進 `scripts/pages.json`，下次同步時就會抓下來。
