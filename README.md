# 團購好朋友

以 Next.js App Router、TypeScript strict、Firebase Authentication、Cloud Firestore 與 Firebase Storage 建置的繁體中文團購 MVP。`firebase.json` 設定資料庫 `group-buy` 為 Enterprise edition、`asia-east1`；正式專案的實際部署狀態尚未在本機獨立確認。

## 目前功能

- 團長使用 Google 或 Email／密碼登入，建立及管理自己的團購草稿。
- 編輯團購資訊、商品、規格與新臺幣整數售價；商品圖片支援 JPEG、PNG、WebP，單張最多 5 MB。
- 草稿可下載 UTF-8 CSV 範本、上傳預覽、逐列驗證並一次原子匯入商品與規格；同名商品會被拒絕。
- 發布後產生公開團購頁；團員免註冊即可選購、確認金額並送出訂單。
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

`.env.local` 必須包含 Firebase Web App 的公開設定值。可複製 `.env.local.example` 為 `.env.local` 後填入 Firebase Console 的 Web App 設定。不要提交 `.env.local`，也不要把 service-account 金鑰放進 `NEXT_PUBLIC_` 變數。

部署狀態、Authentication Provider 與 Storage bucket 是否已在 Firebase Console 啟用，尚需人工確認。在 Firebase Console 確認 Authentication 已啟用 Google 與 Email／密碼登入，並將本機開發網域 `localhost` 加入授權網域。圖片上傳需在 Firebase Console 建立／啟用 Storage bucket，且 `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` 必須指向該 bucket；建議選擇鄰近資料庫的台灣區域。

## 本機啟動

```powershell
npm.cmd install
npm.cmd run dev
```

開啟 `http://localhost:3000`。團員公開頁為 `/g/{groupId}`；成功送單後會取得 `/orders/{groupId}/{token}` 專屬管理連結。

## Firebase 部署

確認 Firebase CLI 登入並選定 `ai-deta-464d4` 後：

```powershell
firebase deploy --only firestore:rules,firestore:indexes,storage --project ai-deta-464d4
```

已部署的 Firestore 規則只公開發布後的團購內容；團員聯絡資料與訂單只供該團長及持有高熵管理連結者讀取。Security Rules 是重要安全邊界；公開分享前仍應檢視規則並以獨立測試帳號／Firebase Emulator 驗證權限。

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
```

Rules、integration、完整 Playwright 測試透過 `npm run verify:group-buy` 啟動 Auth、Firestore Enterprise、Storage Emulator，使用 `demo-group-buy`，測完由 CLI 停止服務。瀏覽器測試網址為 `127.0.0.1:3100`。`npm run verify:acceptance` 可執行整套檢查。`npm run verify:capture -- verify:group-buy` 會保存去識別化測試摘要。

`npm audit --omit=dev` 只檢查 production dependency graph；目前它為 0 vulnerabilities。完整 `npm audit` 仍有開發工具依賴弱點，詳見 `docs/acceptance-report.md`。不要為了清除稽核結果而未經確認升級 `firebase-tools` major version。

`npm run typecheck` 會先產生 Next.js 路由型別，再執行 TypeScript strict 檢查。2026-12-25 已在 OneDrive 原目錄重建相依套件並執行 Unit 27/27、Rules 13/13（含 Storage）、Integration 14/14、Playwright 5/5、lint、strict typecheck、production build 及 4 路由 HTTP smoke。完整 AC 狀態、實際修復、測試限制與前後比較見 [最新驗收證據](./docs/current-acceptance.md)、[84 條 AC 矩陣](./docs/acceptance-matrix.md)、[重構決策](./docs/refactor-decision.md) 及 [現場 Demo 指南](./docs/demo-guide.md)。遠端 [Issues](https://github.com/louis4843894/Ai/issues) 與 [Draft PR #14](https://github.com/louis4843894/Ai/pull/14) 供後續審查。

[CI workflow](.github/workflows/ci.yml) 執行 npm ci、健康檢查、AC 與 Agent 靜態檢查、audit、lint、typecheck、所有測試、build 和 production smoke，並保存去識別化摘要。遠端執行結果需從指定 Commit 的 GitHub Actions／PR Checks 核對。

## 專案交付標準

- 需求以已納入版本管理的 [User Story v1.1 原始正文](docs/user-story-v1.1.md) 與 [84 條 AC 矩陣](docs/acceptance-matrix.md) 為準。
- TypeScript 必須維持 strict、禁止 `any`；前端與資料寫入均驗證欄位。
- 私人資料與管理權限由 Firestore Security Rules 與交易內權限／狀態檢查保護，不只依靠介面隱藏。
- 截止時間、價格、數量、重試與並行更新的核心規則需有對應測試。
- CI 必須全部通過後才可合併；不得把未執行或失敗的檢查描述為通過。
- PR 需連結對應 User Story／Issue，並逐項列出已涵蓋的 AC 與驗證結果。
- 不使用 `try-1-94e52` 或新增 Firebase 專案；只使用 `ai-deta-464d4`。
