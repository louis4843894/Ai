---
name: acceptance-reconcile
description: "同步團購驗收報告和互動 HTML，核對案例和檔案數、AI 工具證據、匯出列印及現場 Demo。"
---

# 驗收文件複核
輸入為本輪測試報告、矩陣、專案文件與可編輯 HTML。先查明最新來源，沒有權限就保留缺口。

1. 依測試設定與本輪報告交叉列出 unit、Rules、integration、E2E 的不同路徑、收集檔與實跑檔。分別計不重複檔案數和案例數，排除 fixture、設定、報告與建置輸出。跨瀏覽器和重試另記，Rules 若已含在 integration，不重複加總。
2. 保存版本、工作樹差異摘要、環境、時間、指令、exit code、結果及證據位置。原 OneDrive、暫存副本、Emulator、本機正式建置、遠端 CI 分開記。不把舊副本結果移作本輪。
3. 逐項核對指令、Agent 和 Skill 的實際名稱、路徑、用途、觸發示例與證據。區分檔案存在、格式檢查、IDE 辨識、實際觸發及結果核對。缺 IDE 證據留待操作。統計本次新增技能和原有技能時去重。
4. 更新前保留 HTML 原版、備註與勾選，按 US＋AC 鍵對應，切勿以列排序覆蓋。原勾選與結果有衝突時保留原值並提示。原檔不明或無寫入權限時，改建 docs/ 內獨立補充報告，不宣稱已更新原件。
5. 用測試用表單另測勾選、填入繁中與特殊字元、匯出、重新開啟及核對內容。閱讀列印預覽或產生測試 PDF，逐頁檢查截斷、重疊、長表格與頁數。分清預覽、PDF、實體列印；不能執行的項目註明。
6. Prepare the demonstration using the actual role journeys and the relevant AC, assertions, CI and refactoring evidence. Follow the current instructions for classroom peer reviews. Leave contribution and observation records to the participants.

## 輸出
列變更檔案、各類檔數與案例數、證據差異、未驗項目和下一步。不得用測試通過數代替 AC 通過數。輸出只含去識別化資訊。

## Executable acceptance audit

Capture the full check with `npm run verify:capture -- verify:acceptance`. Run `npm run verify:delivery -- reports --aggregate` to compare that run's totals with the report and AC matrix. CI calls the same command without `--aggregate` to check the separate artifacts. Pass the verified commit, PR and run to `node scripts/update-checklist.mjs <html-path> <full-sha> <pr> <run>` and verify browser persistence, export/reopen and PDF output with `node scripts/check-handbook.mjs <html-path> <backup-path>`.

## 執行限制
以臺灣繁體中文回報。只處理使用者授權的範圍，保留未提交與未追蹤內容，不執行版本發布、正式資料操作或架構重構。執行前先檢視相關腳本及目標環境，不輸出帳密、憑證、完整管理網址或個資。缺資料只暫停相依步驟。每項結論附實際檔案、案例或紀錄位置。手動依文檔操作須標示「手動依 SOP」，不可宣稱工具已觸發技能。
