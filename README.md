# 團購好朋友

以 Next.js App Router、TypeScript strict、Firebase Authentication、Cloud Firestore 與 Firebase Storage 建置的繁體中文團購 MVP。`firebase.json` 設定資料庫 `group-buy` 為 Enterprise edition、`asia-east1`；正式專案的實際部署狀態尚未在本機獨立確認。

## 目前功能

- 團長使用 Google 或 Email／密碼登入，建立及管理自己的團購草稿。
- 編輯團購資訊、商品、規格與新臺幣整數售價；商品圖片支援 JPEG、PNG、WebP，單張最多 5 MB。
- 草稿可下載 UTF-8 CSV 範本、上傳預覽、逐列驗證並一次原子匯入商品與規格；同名商品會被拒絕。
- 發布後產生公開團購頁；團員免註冊即可選購、確認金額並送出訂單。
- 草稿可以刪除；已發布的團購可以從自己的列表隱藏或恢復，團員連結仍然有效。
- 團員可憑隨機專屬管理連結查看、修改或取消自己的訂單；一般團購連結和訂單編號不授權存取。
- 團長可搜尋／篩選訂單、檢視聯絡資料、結單、彙整有效訂單、匯出採購與訂單 CSV，並更新已向店家下單後的進度。
- 新訂單使用獨立的 128-bit 隨機顯示編號，並以不可讀取的 Firestore reservation 文件避免重複使用；重試憑證會在目前瀏覽器分頁的 `sessionStorage` 暫存。
- 日期及時間以 Asia/Taipei 顯示；截止檢查使用 Firestore Security Rules 的伺服器時間。

第一版不包含線上付款、退款、庫存限制、自動下單或自動通知。

## Firebase 專案設定

此工作目錄設定使用既有 Firebase 專案 `ai-deta-464d4`。本機 Firebase CLI 設定宣告 Firestore 資料庫：

- Database ID：`group-buy`
- Location：`asia-east1`（台灣）
- 索引：`firestore.indexes.json`
- 權限：`firestore.rules`、`storage.rules`

`.env.local` 使用 Firebase Console 的 Web App 公開設定值。可從 [公開設定範本](docs/firebase-web.example) 建立本機設定。變數名稱列於 [Firebase 初始化](lib/firebase.ts)，Emulator 的合成設定見 [Demo 指南](docs/demo-guide.md#現場操作環境)。`.env.local` 與任何 service-account 金鑰皆應留在 Git 之外。

執行 `npm.cmd run verify:firebase-live` 可唯讀檢查正式專案的登入方式、授權網域與 Firestore 規則版本。2026-12-26 已部署目前的 Firestore 與 Storage 規則，Google 與 Email／密碼登入已啟用，其餘步驟見 [正式 Firebase 現況](docs/manual-acceptance.md#正式-firebase-現況)。在 Firebase Console 確認 Authentication 已啟用 Google 與 Email／密碼登入，並將本機開發網域 `localhost` 加入授權網域。圖片上傳需在 Firebase Console 建立／啟用 Storage bucket，且 `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` 必須指向該 bucket；建議選擇鄰近資料庫的台灣區域。

## 本機啟動

```powershell
npm.cmd install
npm.cmd run dev
```

開啟 `http://localhost:3000`。團員公開頁為 `/g/{groupId}`；成功送單後會取得 `/orders/{groupId}/{token}` 專屬管理連結。

## Firebase 部署

正式部署需另獲授權。確認 Firebase CLI 登入並選定 `ai-deta-464d4` 後：

```powershell
firebase deploy --only firestore:rules,firestore:indexes,storage --project ai-deta-464d4
```

版本庫內的 Firestore 規則只公開發布後的團購內容；團員聯絡資料與訂單只供該團長及持有高熵管理連結者讀取。Security Rules 是重要安全邊界；公開分享前仍應檢視規則並以獨立測試帳號／Firebase Emulator 驗證權限。

## AI 功能

| 功能 | 位置 | 伺服器端環境變數 |
|---|---|---|
| 照片辨識商品 | 草稿的「新增商品」，`/api/product-photo` | `GEMINI_API_KEY`，選填 `GEMINI_MODEL`（預設 `gemini-3.5-flash-lite`） |
| AI 客服 | 每頁右下角，`/api/support` | `GROQ_API_KEY`、`GROQ_MODEL`（實測可用 `openai/gpt-oss-120b`） |

金鑰寫在 `.env.local` 與 Vercel 環境變數，名稱不可加 `NEXT_PUBLIC_`，否則會公開。照片辨識需登入，照片只送交 Gemini 辨識，本站不儲存，結果由團長確認後才套用。客服不會取得訂單資料，並會遮蔽貼上的管理連結代碼。每個伺服器執行個體限制每人每分鐘 10 次，跨執行個體的總量請在供應商後台設定上限。未設定金鑰時顯示提示，其他功能照常運作。

這兩項是 v1.1 的 84 條 AC 以外的新增功能，不影響 US-03 AC01 的圖片儲存判定。

## Vercel 部署

正式網址為 <https://group-buy-steel.vercel.app>，專案 `group-buy` 以 CLI 部署，未連接 Git 自動部署。`vercel.json` 指定 Next.js 框架。Vercel 的 Production 環境設定 6 個 `NEXT_PUBLIC_FIREBASE_*` 公開值。此網址已列入 Firebase 授權網域。重新部署前需另獲授權，並使用已提交且通過 CI 的版本。

## 驗證指令

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test:unit
npm.cmd run verify:environment
npm.cmd run verify:agents
npm.cmd run verify:ac
npm.cmd run verify:group-buy
npm.cmd run build
npm.cmd run verify:smoke
npm.cmd run verify:capture -- verify:acceptance
npm.cmd run verify:delivery -- reports --aggregate
```

Rules、integration、完整 Playwright 測試透過 `npm run verify:group-buy` 啟動 Auth、Firestore Enterprise、Storage Emulator，使用 `demo-group-buy`，測完由 CLI 停止服務。瀏覽器測試網址為 `127.0.0.1:3100`。`npm run verify:acceptance` 可執行整套檢查。`npm run verify:capture -- verify:group-buy` 會保存去識別化測試摘要。

`npm audit --omit=dev` 的正式依賴稽核為 0 項。完整稽核結果、相容修補與 Firebase CLI 16 升級紀錄見 [依賴與資料防護稽核](docs/dependency-audit.md)。

`npm run typecheck` 先產生 Next.js 路由型別，再執行 TypeScript strict 檢查。完整 AC 狀態、實際修復、測試限制與前後比較見 [最新驗收證據](./docs/current-acceptance.md)、[84 條 AC 矩陣](./docs/acceptance-matrix.md)、[重構決策](./docs/refactor-decision.md) 及 [現場 Demo 指南](./docs/demo-guide.md)。遠端 [Issues](https://github.com/louis4843894/Ai/issues) 與 [Draft PR #14](https://github.com/louis4843894/Ai/pull/14) 供後續審查。

[CI workflow](.github/workflows/ci.yml) 執行 npm ci、健康檢查、AC 與 Agent 靜態檢查、audit、lint、typecheck、所有測試、build 和 production smoke，並保存去識別化摘要。遠端執行結果需從指定 Commit 的 GitHub Actions／PR Checks 核對。

## 專案交付標準

- 需求以已納入版本管理的 [User Story v1.1 原始正文](docs/user-story-v1.1.md) 與 [84 條 AC 矩陣](docs/acceptance-matrix.md) 為準。
- TypeScript 必須維持 strict、禁止 `any`；前端與資料寫入均驗證欄位。
- 私人資料與管理權限由 Firestore Security Rules 與交易內權限／狀態檢查保護，不只依靠介面隱藏。
- 截止時間、價格、數量、重試與並行更新的核心規則需有對應測試。
- CI 必須全部通過後才可合併；不得把未執行或失敗的檢查描述為通過。
- PR 需連結對應 User Story／Issue，並逐項列出已涵蓋的 AC 與驗證結果。
- 不使用 `try-1-94e52` 或新增 Firebase 專案；只使用 `ai-deta-464d4`。
