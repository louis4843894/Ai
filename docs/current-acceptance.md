# 2026-12-26 團購系統本輪驗收

本次接續自乾淨的 0fc5e6f，前測 66/66。Firebase CLI 16.0.1 搭配 Java 25.0.5.1，最新回歸涵蓋 20 個檔案、120 個測試。當天稍早 Google 登入尚未啟用，啟用後已由本人登入成功。

## A. 起始版本與變更

本機 `081b29f` 是實作基準。重跑 Windows 原工作區前測時，Node 24.14.0、npm 11.9.0、Java 24.0.1、Firebase CLI 15.40.0。前測 59 個案例通過，`npm.cmd run verify:capture -- verify:acceptance` 耗時約 115 秒，exit 0。前測摘要保存於 `reports/baseline-081b29f/`。上一輪原始證據可從 [基準版本報告](https://github.com/louis4843894/Ai/blob/081b29feff83769783593886c8f3041667f281aa/docs/current-acceptance.md) 查閱。

查核 GitHub 時，遠端功能分支為 `86b97cf`，與本機基準有 8 個遠端提交差。以本機檔案為基準，逐項比對並驗證適用的程式、測試與文件變更。GitHub 最新版本以 [PR #14](https://github.com/louis4843894/Ai/pull/14) 的 head 與 [Checks](https://github.com/louis4843894/Ai/pull/14/checks) 為準。

| 項目 | 前測 | 本輪 | 證據 |
|---|---|---|---|
| R3 商品驗證 | 26 個歷史前測 | 從 Git 唯讀載入兩版，在同一組規則實跑 CSV 預覽、手動寫入及批次匯入。案例結果一致 | `488a50c`、`2892f88`、`verify:r3-history`、`verify:refactor` |
| R4 需求追溯 | 13 US、84 AC、13 則 Issue | 加入實作路徑與 Issue 正常／異常流程檢查，CI 核對實跑數字 | `verify:ac`、`verify:delivery`、`generate-issue-drafts.mjs` |
| R2 資料層 | 1,040 行單檔 | 37 行公開入口及四個實作模組，39 個函式內容逐項比對 | `e1da447`、`reports/r2-local/` |
| R1 管理頁 | 737 行，表單與操作集中 | 初次拆分後 486 行，原 24 個 state 和 1 個 effect 保留 | `f43e77c`、`reports/r1-local/` |
| 圖片 | 上傳到 Storage，正式環境會被規則擋下 | 瀏覽器壓縮後與商品存在同一筆 Firestore 資料，可更換與移除，發布後鎖定 | `lib/product-image.ts`、Firestore Rules、Integration、Playwright |
| 登入與訂單 | Google 模擬成功及取消、單筆訂單資料流 | 加驗 Google 斷線、重整、登出、重新登入以及兩位團員並行而有不同訂單及正確金額 | Auth E2E、Firestore Integration |
| 截止 | 單元相等、實際截止前後 | 以實際 Rules 引擎跑原比較式的可信毫秒邊界 | Firestore Rules、Unit |
| 訂單的商品種類 | 一張訂單最多 7 種 | 發布時另存一份價目表，規則只查這一份，種類不限 | `lib/group-buy-domain.ts`、Firestore Rules、Integration、Playwright |
| AI 工具 | 3 Agents、12 Skills | 3 Agents、19 Skills，檢查允許工具、指令、路徑與 frontmatter | `npm run verify:agents`，Copilot CLI 部分實跑 |

## B. 驗收條件

| 狀態 | 修改前 | 修改後 |
|---|---:|---:|
| PASS | 81 | 84 |
| FAIL | 0 | 0 |
| BLOCKED | 0 | 0 |
| PENDING REVIEW | 0 | 0 |
| NOT RUN | 3 | 0 |
| N/A | 0 | 0 |
| 合計 | 84 | 84 |

完整、部分及無自動化覆蓋為 83、1、0，通過率 **100%**。[完整矩陣](acceptance-matrix.md)

| 曾待補的 AC | 已取得證據與完成方式 |
|---|---|
| US-01 AC01 | PASS。模擬器已實測 Google popup 成功、取消、斷線、重整、登出及重新登入。正式專案的 Google 與 Email／密碼登入已啟用。2026-12-26 本人以 Google 登入成功，截圖顯示「我的團購」與本人的四個草稿。截圖未含網址，由本人保存。 |
| US-03 AC01 | PASS。原本上傳到 Storage，但正式專案只有自訂名稱的資料庫，Storage 規則無法查詢。2026-12-26 使用者同意改為壓縮後與商品一起存進 Firestore。新增、重整、換圖、移除、權限與發布後鎖定已在模擬器通過，圖片規則也用 Google 的規則測試服務驗證。 |

經使用者同意，Firestore 規則已在 2026-12-27 更新為 `044a101`，取回後核對一致，Storage 規則維持 `ec66a5f`。網站也已更新，目前為 `f569d45`，還不含 [合併前修正的三個問題](review-evidence.md#合併前檢查2026-12-27)。本人已用 Google 登入並建立草稿，圖片上傳、發布與下單已用測試帳號在正式網站走完，見 [功能複查](review-evidence.md#功能複查與正式網站實測2026-12-26) 與 [更新後的實測](review-evidence.md#更新後的正式網站實測)。矩陣中的 PASS 來自隔離模擬器。唯讀查核結果與處理順序見 [正式 Firebase 現況](manual-acceptance.md#正式-firebase-現況)，可用 `npm.cmd run verify:firebase-live` 重查。

US-10 AC01 的完整訂單流程在截止前通過、截止後拒絕。精確相等使用隔離的 Rules 測試路徑，以同次請求的服務端 timestamp 驗證原比較式。這兩種證據合併支持原 AC，固定既有團購文件的 deadline 並讓完整送單請求恰好同毫秒仍非本輪的測法。[人工操作、設定選項及限制](manual-acceptance.md)

## C. 本機與 CI 測試

| 測試 | 檔案數 | 案例數 | 通過 | 失敗 | 跳過 | Exit | 證據 |
|---|---:|---:|---:|---:|---:|---:|---|
| Unit | 6 | 55 | 55 | 0 | 0 | 0 | `test-unit.json`，含台灣跨日月年、精確截止、需求金額案例、數量與售價上限、CSV 防護、圖片限制、AI 請求防護、時間上限與回應檢查 |
| Firestore Rules | 1 | 18 | 18 | 0 | 0 | 0 | `verify-group-buy.json`，精確 request.time 比較式、字數與價格邊界、價目表鎖定、圖片格式及實際權限 |
| Storage Rules | 1 | 1 | 1 | 0 | 0 | 0 | 同上，網站已不使用 Storage，保留測試以確認已部署的規則仍受保護 |
| Integration | 3 | 27 | 27 | 0 | 0 | 0 | 同上，含商品圖片存取、兩位團員並行、數量上限、60 種商品的訂單與團長取消訂單 |
| Playwright | 9 | 19 | 19 | 0 | 0 | 0 | 同上，Chromium，含 Google 斷線、註冊後名稱沒存到、完整購物流程、草稿預覽、AI 辨識套用與客服、刪除草稿及隱藏團購、未儲存內容保留、超大數量、團長取消訂單與手機下單 |
| 合計 | 20 | 120 | 120 | 0 | 0 | 0 | 規則和整合使用本機合成資料 |
| Production smoke | — | 4 路由 | 4 | 0 | 0 | 0 | `verify-smoke.json`，四條本機正式建置路由均 HTTP 200 |

完整驗收命令為 `npm.cmd run verify:capture -- verify:acceptance`。其中包括環境檢查、AI 設定與矩陣、lint、strict typecheck、全部測試、正式建置、本機 HTTP 檢查及正式相依稽核。時間、命令、工作樹、exit code、檔案與案例摘要寫入 `reports/verify-acceptance.json`。CI 的分項摘要可在該次 Actions 的 `verification-summaries` 下載。用 `npm.cmd run verify:delivery -- reports --aggregate` 核對本機摘要與本報告。Rules 及瀏覽器使用 `demo-group-buy`，CI 使用 Linux／Node 24／Java 25。

## D. GitHub 審查

- [Issue #1～#13](https://github.com/louis4843894/Ai/issues) 保留開啟。每則包含原需求、GWT、正常和例外、實作位置及驗收證據。
- 功能分支 `copilot/acceptance-readiness-20261225`。推送、PR 實際 GitHub Actions 及版本證據見 [PR #14](https://github.com/louis4843894/Ai/pull/14)。
- 第一關需求與第二關測試皆列出 84 條對照，正式網站已用測試帳號走完，見 [功能複查](review-evidence.md)。第三關依 PR head 相符的 push 與 PR 工作紀錄查證。第四關的 [技術檢查](review-evidence.md) 已完成，專案負責人在 2026-12-27 決定合併，見 [合併前檢查](review-evidence.md#合併前檢查2026-12-27)。課堂同儕檢核依指示跳過。

- 組員在 2026-12-27 [要求修改](https://github.com/louis4843894/Ai/pull/14#pullrequestreview-6516966358)，共三點，查證與處理見 [組員審查意見](review-evidence.md#組員審查意見2026-12-27)。組員沒有重新審查，合併不代表組員核准。

## E. 依賴、AI 與口試

- 完整 npm audit 經 CLI 16.0.1 更新從 14 項降至 7 項，均為中度。正式相依稽核為 0 項。經授權升級 CLI 後，tar 為 8.2.1，高風險 0。 [稽核明細](dependency-audit.md)
- Requirements、QA、Architecture 三個 Agent 與 19 個 Skills 的設定均經靜態檢查，部分流程已由命令執行。VS Code 1.151.1 已實測辨識全部 22 項。Copilot CLI 已實際觸發三個 Agent，需求審查完成，測試審查部分完成，架構審查因額度用完而中斷，見 [執行紀錄](review-evidence.md)。 [逐項提示詞、30 步驟、3／5／10 分鐘腳本及 30 題口試](demo-guide.md)
- 依本輪證據已可用隔離環境做現場 Demo 與技術說明。合併由專案負責人決定，見 D 節。

## F. 變更檔案查閱與回復

- 功能與拆分檔案見 `app/groups/[groupId]/`、`lib/group-buy-data.ts`、`lib/group-buy-data/`、`firestore.rules`。前後驗證、決策及回復方式見 [重構決策](refactor-decision.md)。
- 回歸測試見 `lib/group-buy-domain.test.ts`、`tests/rules/`、`tests/integration/` 與 `tests/e2e/`。變更明細以 `git diff --name-status 081b29f HEAD` 追蹤新增與修改。
- Agent、Skills 和 CI 變更見 `.github/`，驗收自動化見 `scripts/` 和 `package.json`，相容修補見 `package-lock.json`。工作區外部 HTML 保留原有人工資料與備份，列印 PDF 保存於 `reports/handbook-preview.pdf`。

## G. 老師期末核對表

| 原檢核順序 | 狀態 | 證據 |
|---|---|---|
| 01 驗收手冊 | 已完成 | 本報告、互動檢查表的最新驗收章與列印 PDF |
| 02 分工表 | 待人工確認 | 個人工作、檢查責任與貢獻度由組員本人填寫 |
| 03 環境與版本 | 已完成 | README、`verify:environment`、最新功能分支與 Actions |
| 04 Prompt、Context 與執行環境 | 部分完成 | 專案 Instructions 與 [Demo 指南](demo-guide.md) 的可複製提示詞，課堂執行畫面待確認 |
| 05 指令檔與專案憲法 | 已完成，待組員確認同一版 | `AGENTS.md`、`.github/copilot-instructions.md`、`verify:agents`、新對話引用規則的紀錄 |
| 06 Agents | 部分完成 | 需求審查員已實跑三輪並修正停止條件。架構審查未完成，人的決定待填 |
| 07 Skills | 部分完成 | 19 個設定檔及 `verify:*` 實跑。10 個曾在 Copilot 載入，9 個尚未觸發 |
| 08 常用指令 | 已完成 | README 的驗證指令與本機實跑摘要 |
| 09 User Story 到 Issue | 已完成追溯 | [PRD](prd.md)、原需求正文、84 條矩陣、實作路徑及 GitHub #1～#13 |
| 10 資料庫、登入、權限 | 部分完成 | 隔離 Google／Email、Firestore Rules、跨角色交易，正式 Google 登入已由本人確認，正式下單流程已用測試帳號走完 |
| 11 測試檔數 | 已完成 | 本報告 C 節列出檔案數與案例數，輔助 fixture 不計入 |
| 12 第一關需求 | 已完成 | 84 條 GWT 與逐條驗收證據，見 [審查證據](review-evidence.md) |
| 13 第二關測試 | 已完成 | 單元、Rules、整合與跨角色瀏覽器測試，另以刻意改錯程式確認測試會失敗 |
| 14 讀測試及執行 | 已完成 | Demo 指南第 20～23 步，`verify:group-buy` 實際執行 |
| 15 第三關 CI | 已完成遠端驗證 | PR Checks 與 `verification-summaries`，依 PR 最新 SHA 核對 |
| 16 第四關合併及同儕 | 已裁決／不適用 | 專案負責人在 2026-12-27 決定合併 PR #14。組員要求的三點已處理，但沒有重新審查。課堂同儕活動依使用者要求跳過 |
| 17 重構準備 | 部分完成 | R3 基準與前測提交；重構前的所有 Firebase 路徑未完成前測 |
| 18 重構與觀摩 | 部分完成 | R1～R4 有程式、追溯及前後證據。老師確認依使用者回報，觀摩欄位保留。 |
| 19 現場講解 | 部分完成 | 30 步 Demo 與備用證據，實際組員口試需現場操作 |
| 20 Agent 實作提示 | 已完成文字 | Demo 指南逐一提供 3 Agents、19 Skills 使用提示與成效判斷 |
| 21 驗收紀錄單 | 待人工確認 | 原 HTML 人工備註與核對欄位已實驗保存，填寫者提供簽核與實際結果 |
| 22 教材索引及複核 | 已完成 | 原連結保留，最新實測證據附於新增的驗收章 |

## H. 人工、授權與後續處理

| 分類 | 具體完成方式 |
|---|---|
| 使用者登入或操作 | 保存 Google 登入截圖。Copilot 額度恢復後，依 Demo 指南補跑架構審查員與截止邊界 Skill。用 Gemini 或 ChatGPT 檢查需求，見 [需求審查](requirements-review.md)。 |
| 小組填寫 | 由實際參與者填姓名、分工、貢獻、觀摩及老師驗收。 |
| 額外授權 | 圖片改存 Firestore、規則與網站部署已於 2026-12-26 獲同意。價目表、9,999 份上限、團長取消團員訂單與再次部署已於 2026-12-27 獲同意。CLI 16 升級依紀錄為已授權，請本人確認。合併前修正的三個問題要更新到正式網站，需另外同意部署。 |
| 外部服務 | 授權網域已含 `localhost` 與 `group-buy-steel.vercel.app`。Storage 跨服務查詢不支援命名資料庫，圖片因此改存 Firestore。 |
| 人工審查 | 專案負責人已決定合併 PR #14，不等組員重新審查。組員之後若有意見，另開 Issue 或 PR 處理。 |
| 倉庫設定 | 2026-12-27 已為 `main` 設定分支保護，合併需要 PR 且 `checks` 通過，管理者也不能略過。是否要求組員核准由小組決定，目前設為 0 人。 |
| 依指示跳過 | 課堂同儕檢核。真人裁決及觀摩欄位保留給實際紀錄。 |

## I. 目前進度總覽

| 項目 | 狀態 | 白話說明 |
|---|---|---|
| 團購功能程式 | 已完成 | 開團、商品、CSV、下單、改單、結單、匯出與店家進度都已寫好，在測試環境通過 |
| 刪除與隱藏團購 | 已上線 | 正式規則已更新。草稿可永久刪除。已發布的團購可從列表隱藏及恢復，團員連結不受影響 |
| 介面重新設計 | 已完成 | 首頁、管理頁、團購頁與訂單頁改版，AI 客服改為機器人圖示，已檢查電腦與手機版面 |
| 自動測試 | 已完成 | 120 個案例全數通過 |
| 組員回報的兩個問題 | 已上線 | 超大數量讓管理頁打不開、儲存商品後團購資訊被清空，見 [邊界測試](review-evidence.md#組員回報與邊界測試2026-12-26) |
| 一張訂單超過 7 種商品 | 已上線，已在正式網站實測 | 發布時另存一份價目表，訂單的商品種類不再受限。較早發布的團購仍是最多 7 種 |
| 團長取消團員的訂單 | 已上線，已在正式網站實測 | 截止前可以取消數量異常或重複的訂單，紀錄會保留但不列入採購彙整，見 [說明](review-evidence.md#團長取消團員的訂單2026-12-27) |
| 再次檢查找到的 13 個問題 | 已上線 | 包含 CSV 公式、Excel 中電話少了 0、按 Enter 誤註冊，見 [清單](review-evidence.md#再次檢查找到的問題2026-12-27) |
| 合併前找到的三個問題 | 已修正，尚未更新到正式網站 | 註冊後名稱沒存到的提示、草稿預覽的規格、AI 照片辨識的時間上限，見 [清單](review-evidence.md#合併前檢查2026-12-27) |
| AI 照片辨識 | 已上線，已在正式網站實測 | 用照片帶入商品名稱、說明與標價，套用後同一張照片也會成為商品圖片。已用 Gemini 實測 |
| AI 客服 | 已上線 | 回答網站使用問題，已在正式網站實測。看不到訂單與個人資料 |
| 程式重構 R1～R4 | 已完成 | 大檔案已拆小，並核對前後行為 |
| Firebase 資料庫 | 已完成 | `group-buy` 已建立，第一筆資料寫入後才會出現集合 |
| Firebase 安全規則 | 已完成 | 2026-12-27 部署最新版，取回後核對一致 |
| Firebase 登入方式 | 已完成 | 本人已用 Google 登入並看到自己的團購 |
| Vercel 公開網站 | 已上線 | https://group-buy-steel.vercel.app 已用瀏覽器檢查首頁、登入提示、權限保護與手機版面 |
| 商品圖片 | 已上線，已在正式網站實測 | 圖片會先縮小再和商品一起存進資料庫，不再使用 Firebase Storage |
| 正式環境開團與下單 | 已用測試帳號走完 | 本人可以再用自己的帳號走一次開團、發布與下單 |
| 分工、貢獻度與觀摩紀錄 | 待小組填寫 | 必須由實際參與者填寫 |
| PR 審查與合併 | 已決定合併 | 組員要求的三點已處理。專案負責人決定不等重新審查，合併狀態以 [PR #14](https://github.com/louis4843894/Ai/pull/14) 為準 |
