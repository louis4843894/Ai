# 團購好朋友

以 Next.js App Router、TypeScript strict、Firebase Authentication、Cloud Firestore Enterprise Native Mode 與 Firebase Storage 建置的繁體中文團購 MVP。

## 目前功能

- 團長使用 Google 或 Email／密碼登入，建立及管理自己的團購草稿。
- 編輯團購資訊、商品、規格與新臺幣整數售價；商品圖片支援 JPEG、PNG、WebP，單張最多 5 MB。
- 發布後產生公開團購頁；團員免註冊即可選購、確認金額並送出訂單。
- 團員可憑隨機專屬管理連結查看、修改或取消自己的訂單；一般團購連結和訂單編號不授權存取。
- 團長可搜尋／篩選訂單、檢視聯絡資料、結單、彙整有效訂單、匯出採購與訂單 CSV，並更新已向店家下單後的進度。
- 日期及時間以 Asia/Taipei 顯示；截止檢查使用 Firestore Security Rules 的伺服器時間。

第一版不包含線上付款、退款、庫存限制、自動下單或自動通知。

## Firebase 專案設定

此工作目錄已設定既有 Firebase 專案 `ai-deta-464d4`，並建立 Firestore Enterprise Native Mode 資料庫：

- Database ID：`group-buy`
- Location：`asia-east1`（台灣）
- 索引：`firestore.indexes.json`
- 權限：`firestore.rules`、`storage.rules`

`.env.local` 必須包含 Firebase Web App 的公開設定值。可複製 `.env.local.example` 為 `.env.local` 後填入 Firebase Console 的 Web App 設定。不要提交 `.env.local`，也不要把 service-account 金鑰放進 `NEXT_PUBLIC_` 變數。

在 Firebase Console 確認 Authentication 已啟用 Google 與 Email／密碼登入，並將本機開發網域 `localhost` 加入授權網域。圖片上傳需在 Firebase Console 建立／啟用 Storage bucket，且 `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` 必須指向該 bucket；建議選擇鄰近資料庫的台灣區域。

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
npm.cmd run test:e2e
npm.cmd run build
```
