---
name: group-buy-journeys
description: "依現有團購 AC 補寫與執行 Playwright 跨角色旅程、CSV 回滾、截止與訂單持久性測試。"
---

# 驗證團購流程
輸入為 AC 缺口、現有 Playwright 設定、測試資料工廠、Firebase 設定與 package scripts。只在授權可改測試時新增腳本。

1. 讀現有 E2E 的完整程式，說清楚 1/1 到底驗了什麼。先選最重要且未驗的 AC。使用現有測試框架、可讀的角色定位器與獨立測試資料。各案例標 AC 編號，避免靠上個測試成功才能啟動。
2. 執行前確認瀏覽器端、伺服器端、測試工具及清理程式均連往隔離環境，Auth 和 Firestore 對應一致。只有 placeholder 或缺少金鑰不能證明隔離。無法確認時禁止送出寫入，先補腳本和靜態核對。每輪用唯一前綴，只清理本輪測試記錄。
3. 核心旅程用兩個獨立 browser context。團長建立草稿與商品，發布後團員經公開頁下單，再由團長核對同一筆數量及金額。刷新或重開確認持久性。依規格驗管理連結修改、取消、匯出、結單及店家進度。逐步核對 UI 與隔離資料層，缺功能就回報。
4. 依核准規格分開測團長所有權與團員管理連結。若採持有連結授權，不擅改成 UID 模式。用本輪合成資料驗合法管理、無有效授權時拒絕且資料不變。連結轉交的預期不明就交小組確認。避免將管理值記入截圖、trace、URL 日誌、CSV 或報告。
5. 用可控時間驗臺灣時區截止前、相等、之後、跨日與開頁後逾時。精確相等依規格，後端時鐘不能控制時，以單元或整合補驗並說明限制。驗重送、失敗重試與並行時的訂單、數量和金額一致性，避免固定 sleep。
6. CSV 正例從上傳到重新讀取逐筆核對。混合錯誤列或模擬寫入失敗時，比較操作前後資料、筆數及內容。預覽、原子性和重複匯入依原始 AC。另驗匯出欄位與內容，表單填錯後可修正再送。
7. 先重跑單一失敗測試，再跑完整集合。用正式建置的本機 server 加隔離後端抽驗主要路由與旅程，註明 Emulator、mock、真實服務各自範圍。HTTP 200 只支持該頁的回應。

## 輸出
逐案例提供 AC、前提、操作、預期、實際、檔案及報告位置。列未驗原因、重試後才過的案例與清理結果。不以增加檔數作為通過條件。

## Executable lifecycle and consistency checks

Run `npm run verify:group-buy` from the repository after `npm run verify:environment`. The suite executes the lifecycle in `tests/e2e/group-buy-lifecycle.spec.ts`, authorization and order version/price/atomicity checks in `tests/rules/firestore.rules.test.ts` and `tests/integration/firestore.integration.test.ts`. Inspect the failing step and compare the actual data with expected integer totals. The CLI stops its own isolated services after exit. Do not include raw order management URLs in shared artifacts.

## 執行限制
以臺灣繁體中文回報。只處理使用者授權的範圍，保留未提交與未追蹤內容，不執行版本發布、正式資料操作或架構重構。執行前先檢視相關腳本及目標環境，不輸出帳密、憑證、完整管理網址或個資。缺資料只暫停相依步驟。每項結論附實際檔案、案例或紀錄位置。手動依文檔操作須標示「手動依 SOP」，不可宣稱工具已觸發技能。
