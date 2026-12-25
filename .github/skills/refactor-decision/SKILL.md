---
name: refactor-decision
description: Assess and execute authorized R1–R4 group-buy refactoring in small batches with baseline, regression and rollback evidence.
---

# 重構決策與觀摩
先讀 references/原評估對照.md，維持 R1 至 R4 與 12/14 原表一致，按當前程式重查。

1. 閱讀近期五個提案、架構、規格及程式。先說明一條團購資料流，標出檔案與函式。把缺少團隊理解的部分列為口試或交接問題。
2. 逐一核對訂單交易 service、repository／DTO、公開鏡像更新、大型 CSV 分段及 Emulator／E2E 共用測試環境是否有程式證據。只保留有根據的 3–5 項，缺證據就說明。尤其評估 CSV 分段是否破壞原子性，外部行為改變應另列需求。
3. 每項列類別、檔案與函式、兩句成因、具體業務後果、最小範圍、風險、驗證方式及建議取捨。排除只改命名、排版及全面改寫。組員正式決策與理由另留空白。
4. 用至少兩組、至少兩輪的表格分記日期、組別、質疑、是否採納、決策改動。檢查暫緩風險與範圍是否適當。另留老師確認日期、結果與核准範圍。PR 同儕檢核另外記錄。
5. Read the current approvals in `docs/refactor-decision.md`. For approved scope, execute a small, behavior-preserving refactoring after collecting reproducible baseline evidence; compare the same scenarios, inputs, UI, return values, errors, and database outcomes. Keep bug fixes separate. Leave unspecified observation and teacher dates blank.

## 輸出
每次列輪次、日期、負責人。報告六欄為 Agent 建議、評估、小組決策、觀摩結果、老師確認、重構前後證據。附一段組員可自行解釋的資料流及可能追問，不代簽。

## Executable before/after checks

Use the same reproducible cases and inputs on both recorded revisions. Inspect `git diff <baseline> <result> -- lib/group-buy-data.ts lib/group-buy-domain.ts lib/csv-import.ts`, run `npm run verify:refactor`, and use `npm run verify:group-buy` for transactional and browser behavior. Compare recorded outcomes, including failure behavior and persisted state. If one layer lacked a baseline, report that gap and keep historical runs distinct.

## 執行限制
Report in Taiwanese Traditional Chinese. Respect current user authorization, including approved R1–R4 changes and separately authorized GitHub actions. Preserve existing work and never deploy or modify production Firebase data without explicit authorization. Use `git diff --check`, `npm run typecheck`, `npm run verify:refactor`, and the isolated regression after each relevant batch. Record baseline/result commits, tradeoffs, file and dependency changes, rollback via a targeted revert, and actual verification. Manual SOP execution is distinct from IDE activation.
