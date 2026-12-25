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
npx.cmd firebase emulators:exec --project demo-group-buy --only firestore "npm run test:rules && npm run test:integration"
npm.cmd run test:e2e
npm.cmd run build
```

Rules 與 integration 測試必須透過 Firestore Emulator 執行；不要直接單獨呼叫 `npm run test:rules` 或 `npm run test:integration`。

`npm audit --omit=dev` 只檢查 production dependency graph；目前它為 0 vulnerabilities。完整 `npm audit` 仍有開發工具依賴弱點，詳見 `docs/acceptance-report.md`。不要為了清除稽核結果而未經確認升級 `firebase-tools` major version。

`npm run typecheck` 會先產生 Next.js 路由型別，再執行 TypeScript strict 檢查。本輪直接在 OneDrive 原工作目錄執行：unit 17/17、Playwright 1/1、lint、strict typecheck、production build 通過；production route shell smoke 的 4 個路徑皆 HTTP 200。Playwright 只驗註冊欄位的瀏覽器原生驗證。Firebase Emulator 啟動受 OneDrive 依賴檔讀取錯誤阻擋，因此 Rules／integration 本輪沒有測試結果；上輪暫存副本結果是歷史紀錄，不代表本輪通過。逐 AC 狀態、測試證據與限制見 [驗收證據報告](./docs/acceptance-report.md)、[84 條 AC 矩陣](./docs/acceptance-matrix.md) 及 [重構前測與決策](./docs/refactor-decision.md)。

[CI workflow](.github/workflows/ci.yml) 已在 repository 建立，但本次沒有 commit／push／PR，因此沒有遠端 GitHub Actions 執行結果。新增 workflow 不代表 CI 已通過；需在 PR Checks 核對實際結果。

## 專案交付標準

- 需求以 [團購系統 User Story 需求文件](../團購系統_User_Story_v1.1%20-%20複本.docx) 的 13 個 US 與 AC 為準。
- TypeScript 必須維持 strict、禁止 `any`；前端與資料寫入均驗證欄位。
- 私人資料與管理權限由 Firestore Security Rules 與交易內權限／狀態檢查保護，不只依靠介面隱藏。
- 截止時間、價格、數量、重試與並行更新的核心規則需有對應測試。
- CI 必須全部通過後才可合併；不得把未執行或失敗的檢查描述為通過。
- PR 需連結對應 User Story／Issue，並逐項列出已涵蓋的 AC 與驗證結果。
- 不使用 `try-1-94e52` 或新增 Firebase 專案；只使用 `ai-deta-464d4`。
