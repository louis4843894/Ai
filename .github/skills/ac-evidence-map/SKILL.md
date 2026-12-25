---
name: ac-evidence-map
description: "核對團購系統的 User Story、84 條 AC、實作與測試證據。用於找漏測、算驗收通過率及複驗，保留原始編號。"
---

# 從規格查到測試結果
輸入為 User Story v1.1、現有 AC 矩陣、Issue、程式、測試設定及本輪報告。先找現有文件，不用新編號取代舊編號。

1. 計算唯一 US 和 AC。若 AC 編號只在故事內唯一，使用 US＋AC 複合鍵。列出重複、無歸屬、缺號或來源衝突。預期基準為 13 個 US、84 條 AC，若不符先報差異，不自動增刪湊數。
2. 各 US 檢查角色、目的、Given、When、Then、至少一條正常與兩條異常或邊界。逐條拆出 Then 要驗的畫面、狀態、回傳、資料和無副作用。未定義的行為另列問題。
3. 從 AC 找路由、函式、Rules 和測試，再反查每個案例的主要 AC。讀實際斷言，檢查空斷言、循環計算、吞例外、skip、only、全程 mock。只看到測試名稱不算覆蓋。多個測試共同驗一條 AC，逐一列明各自負責的結果。
4. 分欄記錄實作狀態、自動覆蓋（完整／部分／無）、自動結果、人工結果、證據環境。舊版本與本輪結果分開。人工觀察須有人提供日期、版本與結果。
5. 每條 AC 只計一次綜合狀態。依順序判斷：明確不適用且有理由 N/A；有確定違反需求 FAIL；已核准的全部必要結果都有當前證據 PASS；其餘依主要缺口標 BLOCKED、PENDING REVIEW 或 NOT RUN。部分有證據時列出缺哪個 Then，不能直接 PASS。另列老師要求自動化但僅有人工結果的項目。

## 輸出
沿用已有矩陣，逐列填 US、AC、GWT、來源、實作位置、測試檔與案例、關鍵斷言、覆蓋度、各層結果、版本、證據、綜合狀態和下一步。列各 US 小計及全表總計。六狀態之和須等於唯一 AC 數。通過率用 PASS ÷（唯一 AC 數減 N/A），分母為零則不計。自動化完整覆蓋率另算。不得用案例數除以 AC 數。

## Executable verification

After changing the matrix summary, run `npm run verify:ac`. It checks all 13 story IDs, all 84 AC IDs, status uniqueness, complete coverage accounting and the calculated rate. The script checks accounting; use actual test assertions and run evidence to decide each status.

For acceptance-gap closure, start with the per-AC current evidence rows marked FAIL, BLOCKED, NOT RUN, or PENDING REVIEW. Read the original criterion, identify the exact missing outcome, and implement or test authorized fixes. Use the three remaining criteria in `docs/manual-acceptance.md` as examples. Record unresolved manual steps and the current six-state totals after execution.

## 執行限制
以臺灣繁體中文回報。只處理使用者授權的範圍，保留未提交與未追蹤內容，不執行版本發布、正式資料操作或架構重構。執行前先檢視相關腳本及目標環境，不輸出帳密、憑證、完整管理網址或個資。缺資料只暫停相依步驟。每項結論附實際檔案、案例或紀錄位置。手動依文檔操作須標示「手動依 SOP」，不可宣稱工具已觸發技能。
