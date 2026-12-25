---
name: product-validation-refactor
description: "針對 12/14 重構評估項目 3，比對手動商品、CSV 解析、批次匯入的驗證規則。預設只做前測，範圍核准後才抽取共用純函式。"
---

# R3 商品驗證重構
先讀 ../refactor-decision/references/原評估對照.md。先確認目前仍有重複，若已共用就列證據與缺口，不重做。

## 前測模式，預設執行
1. 找到 parseProductCsv、saveProduct、importDraftProducts、isValidPrice 的現行定義、呼叫點及測試。若改名，以匯入關係追蹤。列欄位、資料型別、正規化、驗證順序、回傳、錯誤、寫入時機和 AC 來源。
2. 對同一業務值準備表格驅動測試。依實際欄位挑合法值、空白、前後空白、零、負數、小數、格式錯誤、最大允許值及上下邊界、超出安全整數。CSV 特有 BOM、引號、逗號、空列、列號、缺欄及錯誤批次另測。未規定上限不捏造。
3. 三路分記原始輸入、轉型後值、是否通過、錯誤順序與訊息、寫入前後資料。手動表單和 CSV 可有不同的輸入表示。分類為共通規則、刻意差異、疑似缺陷、待確認。以規格建立預期，已知錯誤另開缺陷紀錄，不鎖成正確需求。
4. 在已授權範圍新增前測，跑純函式、隔離匯入整合及手動商品和 CSV 瀏覽器旅程。保存同版工作樹摘要、命令、案例及結果。若有差異或失敗先釐清，禁止藉重構改規則。

## 動工條件
Use the explicitly approved scope and preserve the recoverable baseline. Record the teacher confirmation exactly as provided by the user; leave unspecified observation/date/person records blank. Collect relevant reproducible before/after evidence. If an environment blocks a layer, report that layer separately and avoid claiming complete regression equivalence.

## 核准後才執行
1. 優先複用現有 domain 純函式，依目前型別設計最小共通介面。共用層不呼叫 UI、Firestore 或 Storage。既有呼叫端保留解析、格式化、列號、權限、狀態、衝突、交易和原子性控制。
2. 一次遷移一個呼叫點，先跑對應測試，再跑三路比較。不得改 API、畫面訊息、欄位語意或資料模型。若要修 bug，另列差異與獨立修復結果。
3. 用前測同一批輸入、相同環境與測試名稱複驗，校對資料內容及失敗零寫入。再跑完整回歸。若新增案例，獨立列示。若外部行為意外改變，停止擴大修改並保留差異，不覆蓋原有使用者變更。

## 輸出
提供逐案前後對照、版本及差異摘要、測試命令與報告位置、未驗範圍、未處理提案和下一步。僅對實際驗過的範圍下結論。

## Executable CSV and regression checks

Run `npm run verify:refactor` for the domain and CSV boundary cases. Compare the recorded pre-refactoring test commit and post-refactoring commit with `git diff <before> <after> -- lib/group-buy-data.ts lib/group-buy-domain.ts lib/csv-import.ts` and repeat `npm run verify:group-buy` for transactional behavior. Use the same committed test definitions for before/after comparison and identify added cases separately. The current approval and historical evidence are in `docs/refactor-decision.md`.

## 執行限制
Report in Taiwanese Traditional Chinese. This skill covers R3; the current approval for R1–R4 is documented in `docs/refactor-decision.md`. Preserve user changes and use isolated tests. Never expose credentials or full bearer URLs. Record actual files, cases and outcomes, and distinguish manual SOP execution from IDE activation.
