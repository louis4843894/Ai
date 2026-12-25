---
name: refactor-decision
description: "整理團購系統技術債、認知債、重構決策表、兩輪觀摩及前後驗證證據。只評估，不重構。"
---

# 重構決策與觀摩
先讀 references/原評估對照.md，維持 R1 至 R4 與 12/14 原表一致，按當前程式重查。

1. 閱讀近期五個提案、架構、規格及程式。先說明一條團購資料流，標出檔案與函式。把缺少團隊理解的部分列為口試或交接問題。
2. 逐一核對訂單交易 service、repository／DTO、公開鏡像更新、大型 CSV 分段及 Emulator／E2E 共用測試環境是否有程式證據。只保留有根據的 3–5 項，缺證據就說明。尤其評估 CSV 分段是否破壞原子性，外部行為改變應另列需求。
3. 每項列類別、檔案與函式、兩句成因、具體業務後果、最小範圍、風險、驗證方式及建議取捨。排除只改命名、排版及全面改寫。組員正式決策與理由另留空白。
4. 用至少兩組、至少兩輪的表格分記日期、組別、質疑、是否採納、決策改動。檢查暫緩風險與範圍是否適當。另留老師確認日期、結果與核准範圍。PR 同儕檢核另外記錄。
5. 沒有核准不執行架構修改。僅整理可取得的前測證據。後續有實際前後紀錄時，比較相同案例、資料條件、畫面、回傳、錯誤與資料結果。未執行保留空白。

## 輸出
每次列輪次、日期、負責人。報告六欄為 Agent 建議、評估、小組決策、觀摩結果、老師確認、重構前後證據。附一段組員可自行解釋的資料流及可能追問，不代簽。

## Executable before/after checks

Use the same reproducible cases and inputs on both recorded revisions. Inspect `git diff <baseline> <result> -- lib/group-buy-data.ts lib/group-buy-domain.ts lib/csv-import.ts`, run `npm run verify:refactor`, and use `npm run verify:group-buy` for transactional and browser behavior. Compare recorded outcomes, including failure behavior and persisted state. If one layer lacked a baseline, report that gap and keep historical runs distinct.

## 執行限制
以臺灣繁體中文回報。只處理使用者授權的範圍，保留未提交與未追蹤內容，不執行版本發布、正式資料操作或架構重構。執行前先檢視相關腳本及目標環境，不輸出帳密、憑證、完整管理網址或個資。缺資料只暫停相依步驟。每項結論附實際檔案、案例或紀錄位置。手動依文檔操作須標示「手動依 SOP」，不可宣稱工具已觸發技能。
