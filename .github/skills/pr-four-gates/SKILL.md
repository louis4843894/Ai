---
name: pr-four-gates
description: "依期末檢核表四關審 PR、檢查 GitHub Actions 真實執行，草擬審查意見，不發布。"
---

# PR 四關審查
輸入為有效規格、AC 矩陣、變更差異、CI 設定與可取得的遠端結果。無 PR 時只做本機預審。搭配 pr-preflight，沿用其檔案及提交檢查結果。

## 1. 需求與驗收條件審查
Compare Issues #1–#13 with the original stories, roles, scope, GWT, normal scenarios and exception/boundary scenarios. Verify existing issue bodies and update gaps only under the current GitHub authorization.

## 2. 測試腳本對齊度審查
逐條 AC 讀案例與斷言，抽查例外、資料變化和失敗不寫入。查虛無斷言、循環論證及過度模擬。列人工待查處，不能用 AI 意見代填真人勾選。

## 3. 測試執行真實性
比對 workflow 觸發條件、路徑、測試探索、if、continue-on-error、失敗狀態傳遞與必要工作。核對 PR 最新版本與 run 對應，若是合併模擬版本，記錄關係。逐 job 查實際命令、收集數、通過、失敗、略過、重試與報告。沒有 run、只有本機檔、零案例或預期工作被略過都不能當作已過。

## Remote verification commands

With the authorized GitHub account use `gh repo view`, `gh pr view`, `gh pr checks`, `gh run list --workflow CI`, and `gh run view <run-id> --json status,conclusion,headSha,jobs,url`. For failed jobs use `gh run view <run-id> --log-failed`. Compare the PR branch SHA, run status, all relevant steps and the sanitized `verification-summaries` artifact. CI changes require explicit user authorization; only an actual human reviewer may make the final merge decision.

## 4. 合併裁決
查 API 契約、資料格式、架構、權限、機密、依賴風險、跨角色回歸與未解問題。前面任一關欠缺必要證據，列待補件。已有 PR 且不符時草擬 Request Changes。全部符合才建議 Approve，保留真人決定。

## 輸出
For each gate record the conclusion, evidence, deficiencies and recheck procedure. When GitHub operations are explicitly authorized, update the existing PR with the four-gate assessment. A human reviewer must make any actual approval decision. Keep draft status while required evidence is missing; never merge without authorization.

## 執行限制
以臺灣繁體中文回報。只處理使用者授權的範圍，保留未提交與未追蹤內容，不執行版本發布、正式資料操作或架構重構。執行前先檢視相關腳本及目標環境，不輸出帳密、憑證、完整管理網址或個資。缺資料只暫停相依步驟。每項結論附實際檔案、案例或紀錄位置。手動依文檔操作須標示「手動依 SOP」，不可宣稱工具已觸發技能。
