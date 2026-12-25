## 需求與驗收

- [ ] 關聯 User Story／Issue，列出本次完成的 AC。
- [ ] 每個已實作 AC 都有可操作驗收方式；未測試項目已標明。
- [ ] 已更新需求追蹤矩陣及對應測試證據。

## 第一關：需求與行為

- [ ] 正常流程、無效輸入、錯誤狀態及重要邊界都符合需求。
- [ ] 沒有把尚未實作、未執行或未通過的項目描述為完成。
- [ ] 未變更原始需求；任何範圍差異已標示並由負責人確認。

## 第二關：架構與相容性

- [ ] UI、domain、data-access 與 Firestore Rules 的責任邊界維持清楚。
- [ ] TypeScript strict 通過；未新增 `any` 或未授權 major upgrade。
- [ ] 資料模型／遷移影響與並行寫入風險已檢視。

## 第三關：測試與建置

- [ ] 測試有實質斷言，未以略過、刪除或弱化斷言取得通過。
- [ ] 下方列出實際執行的 lint、型別檢查、unit、Rules、E2E、build 結果。
- [ ] CI 狀態以 GitHub Actions 實際結果為準；未執行者標示 pending。

## 第四關：安全與資料

- [ ] 團長所有權、團員訂單憑證、資料隔離與 deadline trusted boundary 已檢查。
- [ ] 金額／數量、CSV formula protection、原子性與重試行為已檢查。
- [ ] 沒有 `.env.local`、service-account credentials 或 production data。
- [ ] 未部署、未操作正式資料；需人工審查的項目已標示。

## 驗證紀錄

<!-- 列出命令、案例數、實際結果、CI 連結與未執行項目；不要把 AI 建議寫成人工 Approve。 -->
