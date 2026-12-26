# 剩餘 AC 人工驗收紀錄

以下程序保留原始需求與既有隔離測試的證據。正式環境的部署狀態、帳號及資料寫入需要使用者自行確認並授權。記錄時遮蔽帳號、管理網址、憑證與私人資料。

## 正式 Firebase 現況

2026-12-26 以唯讀方式查核 `ai-deta-464d4`，隨後經使用者同意部署 `ec66a5f` 的 Firestore 與 Storage 規則，未變更索引與文件資料。可用 `npm.cmd run verify:firebase-live` 重查標示 ★ 的項目。

| 項目 | 實際狀態 | 影響 |
|---|---|---|
| Firestore 資料庫 | 只有命名資料庫 `group-buy`（Enterprise、`asia-east1`，2026-11-16 建立），沒有 `(default)` | Console 要切換到 `group-buy` 才看得到 |
| 集合（資料表） | 0 個 | 集合會在第一筆資料寫入時自動出現。自動測試的資料只寫入本機模擬器，結束即清除 |
| ★ Google 登入 | 已由本人啟用 | `localhost` 可進行 US-01 AC01 驗收 |
| ★ Email／密碼登入 | 已由本人啟用 | 可註冊與登入，正式環境待實測 |
| ★ 授權網域 | 已含 `localhost`，未含 `group-buy-steel.vercel.app` | 本機請用 `http://localhost:3000`。Vercel 網站的 Google 登入會被拒絕，直到加入該網域 |
| ★ Firestore 規則 | 已部署，取回後與 `ec66a5f` 逐字相同。先前為 `11426f4`（2026-11-16） | 舊規則造成的送單阻擋已解除。正式環境的完整下單流程尚未實測 |
| Storage 規則 | 已部署，取回後與 `ec66a5f` 逐字相同。先前為 `11426f4` | 仍有下方的命名資料庫限制 |

處理順序：

1. 本人在 [授權網域](https://console.firebase.google.com/project/ai-deta-464d4/authentication/settings) 新增 `group-buy-steel.vercel.app`。登入方式已啟用。
2. 規則已部署。若需回復，取 `11426f4` 的 `firestore.rules` 與 `storage.rules`，經核准後重新部署。
3. 重跑 `npm.cmd run verify:firebase-live`，全部為 OK 後再登入。
4. 登入後按「建立團購」，到 [group-buy 資料頁](https://console.firebase.google.com/project/ai-deta-464d4/firestore/databases/group-buy/data) 重新整理，應出現 `groups` 集合。

## US-01 AC01 Google 登入

2026-12-26 以全新 Chrome 瀏覽器在 http://localhost:3000 開啟「使用 Google 登入」，Firebase 回傳 auth/operation-not-allowed。公開 Auth 設定已包含 localhost，未列入 127.0.0.1。請到 [此專案的登入供應商設定](https://console.firebase.google.com/project/ai-deta-464d4/authentication/providers)，選 Google、啟用、填專案支援信箱並儲存，回到 localhost 重新操作。

1. 在 Firebase Console 選取既有 `ai-deta-464d4` 專案，確認 Authentication 的 Google 登入方式已啟用，並確認使用中的網域已列入授權網域。設定參考 [Firebase Auth 說明](https://firebase.google.com/docs/auth/faq-and-troubleshooting)。
2. 確認驗收版本使用正確的 Firebase Web App、Auth Domain 與 OAuth handler。現有入口使用 `signInWithPopup`；成功時由 Auth observer 更新首頁。首次登入可能建立 Firebase Authentication 使用者。另行儲存顯示名稱會寫入 Firestore 個人資料。由使用者知悉後自行操作。
3. 從驗收網址開啟首頁，按「使用 Google 登入」，自行選擇 Google 帳號並完成授權。應出現「我的團購」與本人的團購清單。
4. 重新整理、登出、直接開啟管理頁、重新登入。取消登入時應顯示提示且可重試；確認身份及資料隔離。

## US-03 AC01 商品圖片

已確認正式專案沒有 `(default)` 資料庫，因此 Storage Rules 對 `group-buy` 的跨服務查詢不符合官方支援條件。新規則已部署，本項仍維持 BLOCKED。

本機配置指定 `ai-deta-464d4` 專案、Enterprise 命名資料庫 `group-buy` 及 `asia-east1`。Bucket 由 `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` 提供。正式 bucket、Auth Domain 與部署 Rules 請從 Console 核對。Auth、Firestore 與 Storage Emulator 使用 9099、8080 與 9199，專案為 `demo-group-buy`。Storage Rules 查詢草稿擁有者及公開狀態，Firebase 多資料庫環境的跨服務查詢限於預設資料庫。 [Cloud Storage 官方文件](https://firebase.google.com/docs/storage/security/rules-conditions?hl=en#enhance_with_cloud_firestore)

可評估三種架構方案（均未執行正式變更）。

| 方案 | 影響與成本 | 風險 |
|---|---|---|
| 使用 default database 管理權限資料 | 增加可信任的同步流程、測試、IAM 與維護，需評估現有資料模型 | 同步失敗可能使 Storage 權限過期或拒絕應有存取；跨資料庫沒有共同原子交易 |
| 可信任的後端上傳服務 | 後端核對 named database 身份及狀態，管理上傳、替換、清理和公開讀取；需要服務部署與費用評估 | 必須防範上傳濫用、跨角色操作、競態與服務中斷 |
| 經核准後評估整體遷移至 default database | 影響所有 Firestore 讀寫、索引、Rules、資料遷移及回復計畫 | 遷移成本與資料一致性風險最高 |

建議先確認正式專案實際的資料庫與 bucket 設定，再評估可信任後端服務或權限鏡像。未取得相容方案及授權前，維持現有權限限制。若已具備經核准的相容環境，由團長建立專用測試草稿，新增商品與圖片、儲存、重整、替換、發布並由訪客確認公開圖片。檢查資料及原圖片清理後記錄證據。

隔離環境可驗證圖片上傳、下載及角色拒絕。Storage Emulator 傳回 HTTP 網址，Firestore 商品只接受 HTTPS。資料層整合測試只在寫入前調整測試用 URL 的協定，實際上傳、讀取、儲存、重新查詢、替換及刪除皆由模擬器處理。瀏覽器另以原始 HTTP 網址觸發儲存失敗，驗證刪除新圖與保留表單，也核對取消後清空選擇。上傳與保存商品屬於兩個服務，清理是補償動作。發布或清理連線失敗時可能留下孤兒圖片，需可信任的清理流程處理。

### 本機後端原型

執行 `npm.cmd run verify:image-service`。原型位於 `tests/prototypes/image-service.ts`，用 Request/Response 直接呼叫，合成圖片網址使用 .invalid。圖片由後端查詢命名資料庫後提供。四項測試驗證草稿所有權、公開讀取、格式和大小、替換衝突及上傳中發布後的清理。正式化另需 HTTPS 服務、正式身分驗證、IAM、流量限制以及處理跨服務提交結果不明或清理失敗的機制。原型只核對檔頭，並未完整解碼圖片。

## US-10 AC01 精確伺服器截止

原需求要求伺服器時間等於或晚於截止時間即停止收單。正式規則使用 `request.time < deadline`。實際下單交易已驗證截止前成功與截止後拒絕。只載入 Emulator 的測試路徑取用原規則的比較式，把同一次寫入的 `serverTimestamp()` 作為基準，先驗證與可信 `request.time` 相等，再驗證 ±1 毫秒、±1 秒與完全相等。原規則維持原樣，截止精確相等的證據來自這個獨立的運算測試。Domain 另驗台灣跨日、跨月、跨年與 UTC 轉換。Playwright 驗證頁面自動更新，裝置時鐘偏快時可能提早停用介面，Firestore Rules 仍負責真正的寫入判定。 [Rules 測試文件](https://firebase.google.com/docs/rules/unit-tests) · [Firestore Request API](https://firebase.google.com/docs/reference/rules/rules.firestore.Request#time)

## 實際驗收填寫欄位

| AC | 日期 | 環境 | 版本 | 操作步驟 | 預期結果 | 實際結果 | 證據（去識別） | 狀態 |
|---|---|---|---|---|---|---|---|---|
| US-01 AC01 | | | | | | | | NOT RUN |
| US-03 AC01 | | | | | | | | BLOCKED |
| US-10 AC01 | 2026-12-26 | Firebase Emulator | 本輪驗證提交 | 伺服器時間和截止比較，另驗實際下單 | 早於通過，相等或晚於拒絕 | 五個邊界均符合，比較式與交易分別執行 | `tests/rules/firestore.rules.test.ts`、`tests/integration/firestore.integration.test.ts` | PASS |
