# 2026-12-26 團購系統期末驗收

## A. 交付與基準

本輪從 GitHub 取得 `081b29f`，本機、功能分支與 Draft PR #14 的起始版本一致。保留原工作樹的 R2 拆分、期限測試、依賴與文件修改，再逐項驗證及提交。[2026-12-25 歷史報告](https://github.com/louis4843894/Ai/blob/081b29feff83769783593886c8f3041667f281aa/docs/current-acceptance.md)保留上一輪實際證據。

| 項目 | 起始狀態 | 本輪結果 | 證據 |
|---|---|---|---|
| 驗收 | 81 PASS、3 NOT RUN | 81 PASS、1 BLOCKED、2 NOT RUN | [84 AC 矩陣](acceptance-matrix.md#本輪逐條證據更新) |
| 系統測試 | GitHub 基準 59 個案例 | 工作樹 62 個案例全部通過 | 下方測試紀錄 |
| 資料模組 | 單一大型資料檔 | 四個實作模組，既有 API 入口 | [架構](../ARCHITECTURE.md#folder-structure-and-responsibilities) |
| 管理頁 | 737 行、畫面和操作集中 | 486 行路由及四個同路由元件檔 | [重構決策](refactor-decision.md) |
| 開發依賴 | 15 項，1 high | 14 項，1 high | [資安稽核](dependency-audit.md) |
| AI 工具 | 3 Agents、12 Skills | 3 Agents、19 Skills，靜態驗證過關 | [驗證提示詞](demo-guide.md#現場-agentskill-驗收) |

## B. 84 AC 統計

| PASS | FAIL | BLOCKED | NOT RUN | PENDING REVIEW | N/A | 合計 | 通過率 |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 81 | 0 | 1 | 2 | 0 | 0 | 84 | 96.43% |

| 剩餘 AC | 驗收狀態與理由 |
|---|---|
| US-01 AC01 | NOT RUN。Auth Emulator 已驗 Google popup、取消、重整、登出後保護及同一帳號重登入。正式 Google OAuth 由使用者自行登入驗證。 |
| US-03 AC01 | BLOCKED。Emulator 已驗合法圖片上傳、權限及公開讀取，圖片網址因 HTTP 未能存入商品時可正確清理。正式跨服務規則所需的資料庫架構待決策。 |
| US-10 AC01 | NOT RUN。單元有精確相等與時區測試，Rules 實跑截止前後。仍缺可重複控制可信 `request.time` 恰等於截止時間的 Emulator 證據。 |

實際手動驗收的操作步驟、紀錄欄位與正式環境依賴見 [人工驗收紀錄](manual-acceptance.md)。

## C. 測試與版本

Windows OneDrive 原目錄，Node 26.15.0、npm 11.21.3、Temurin Java 25.0.5.1、Firebase CLI 15.40.0、合成資料 `demo-group-buy`。以下是 2026-12-26 01:23～01:26（台灣時間）在程式版本 `07de595` 與待提交文件工作樹的結果。所有指令使用 `npm.cmd run verify:capture -- <script>` 保存去識別摘要。

| 測試 | 檔案數 | 案例 | 通過 | 失敗 | 跳過 | Exit Code | 紀錄與耗時 |
|---|---:|---:|---:|---:|---:|---:|---|
| Unit | 3 | 30 | 30 | 0 | 0 | 0 | `test:unit`，3.36 秒（含啟動） |
| Firestore Rules | 1 | 12 | 12 | 0 | 0 | 0 | `verify:group-buy` 的 Rules，與 Storage 合計 10.35 秒 |
| Storage Rules | 1 | 1 | 1 | 0 | 0 | 0 | 同上。單一案例含合法、錯誤檔案、不同角色及發布後下載斷言 |
| Integration | 2 | 14 | 14 | 0 | 0 | 0 | `verify:group-buy` 的 Integration，7.40 秒 |
| Playwright | 4 | 5 | 5 | 0 | 0 | 0 | `verify:group-buy` 的 E2E，約 1.5 分鐘 |
| 合計 | 11 | 62 | 62 | 0 | 0 | 0 | `reports/test-unit.json`、`reports/verify-group-buy.json` |
| Lint | — | — | — | — | — | 0 | `lint`，11.39 秒 |
| Strict TypeScript | — | — | — | — | — | 0 | `typecheck`，9.87 秒 |
| Production build | — | — | — | — | — | 0 | `build`，14.40 秒 |
| Production smoke | — | 4 路由 | 4 | 0 | 0 | 0 | `verify:smoke`，2.04 秒，四條 GET 回應 HTTP 200 |
| 環境、AC、AI 設定 | — | — | — | — | — | 0 | `verify:environment` 3.03 秒、`verify:ac` 0.97 秒、`verify:agents` 0.87 秒 |

第一次 `npm ci` 遇 OneDrive 鎖定檔，重跑成功安裝 1066 個套件。第一輪管理頁 E2E 抓到結單訊息的兩段繁體中文轉碼錯誤，`2cc1a52` 修正後全套回歸通過。首次遠端推送缺少 Auth 技能引用的人工驗收文件，CI 在靜態技能檢查回報缺檔，後續提交將檔案納入版本管理。[首次遠端 CI 紀錄](https://github.com/louis4843894/Ai/actions/runs/51821758619) Production smoke 確認本機 production build 路由可回應。

## D. R1～R4 重構

| 編號 | 實際修改 | 前測 | 後測與限制 |
|---|---|---|---|
| R3 | 歷史提交 `2892f88` 共用純商品驗證。本輪核對三個入口和原規格。 | `488a50c` 已保存 CSV 前測。 | 新版 Unit、手動商品及 CSV 生命週期通過。完整三路同條件的歷史前測仍缺。 |
| R4 | 原始 DOCX 的 84 條及順序與 Markdown 相同，矩陣可驗證，產生 13 則含 GWT 的 Issue 更新。 | GitHub 13 則已有完整 AC 原文，缺逐條 GWT 表。 | `verify:ac` 與 Issue 草稿產生器成功。 |
| R2 | `c4ea055` 拆出團購、商品、訂單及 Firestore 共用轉換。 | GitHub 基準保留原模組及 CI。 | 42 個宣告與 28 個公開匯出一致，隔離 Rules、整合、E2E 通過。 |
| R1 | `3eebbf3` 拆管理頁的表單、商品、CSV 和訂單區塊，`2cc1a52` 修復訊息。 | 原管理頁在 R2 工作樹的 E2E 5/5。 | 相同生命週期 E2E 加上新斷言共 5/5。 |

## E. 資安和 AI 工程

正式依賴稽核 0 項。完整依賴稽核 14 項，退出 1，其中 1 項 high 為 Firebase CLI 依賴的 `tar`。相容調整移除一個間接警示，CLI 重大升級待評估。[依賴樹、advisory 與防護檢查](dependency-audit.md)

3 個 Agents 的工具範圍依角色分配，需求及架構使用 read/search，QA 加上 execute 以執行隔離測試。19 個 Skills 納入版本管理。格式、相對引用、專案 npm 指令與 Agent 工具範圍檢查通過。各技能的命令、用途、提示詞及 IDE 執行流程見 [Demo 指南](demo-guide.md#現場-agentskill-驗收)。VS Code 載入與觸發仍待本人操作。

## F. GitHub 與驗收裁決

- Repository `louis4843894/Ai`，功能分支 `copilot/acceptance-readiness-20261225`。初始基準的 CI [51793357975](https://github.com/louis4843894/Ai/actions/runs/51793357975) 已核對所有步驟成功。最新交付的 SHA、CI job、案例及結果由 PR Checks 與 PR 說明共同追蹤。 [Draft PR #14](https://github.com/louis4843894/Ai/pull/14) · [PR Checks](https://github.com/louis4843894/Ai/pull/14/checks) · [需求 Issues](https://github.com/louis4843894/Ai/issues)
- 第一關需求，13 US、84 AC 與 GWT 均已對照。完整驗收 81 條。
- 第二關測試，以隔離 Auth、Firestore、Storage 執行 62 個案例。正式圖片與 OAuth、伺服器等時仍是缺口。
- 第三關 CI，應核對 PR 最終 head 的實際 run 與各步驟。簽核時以 GitHub 顯示的版本為準。
- 第四關裁決，保留 Draft 並建議 Request Changes。適合以 Emulator 進行課堂 Demo。正式驗收及合併前應關閉剩餘缺口並完成真人審查。依使用者指示跳過課堂 PR 同儕檢核。

## G. 交付物與人工待辦

- [重構與恢復方式](refactor-decision.md)涵蓋四個資料模組、四個管理頁元件檔及驗證前後版本。
- [Demo 指南](demo-guide.md)提供 30 步驟、3／5／10 分鐘路線、30 題口試及全部 Agents／Skills 的實測提示詞。
- 工作區外部互動檢查表由 `scripts/update-checklist.mjs` 更新，`scripts/check-handbook.mjs` 核對保存、搜尋、篩選、下載、重開與列印。指定的來源檔實際有 68 個既有勾選欄位，前次所述 178 欄需以該版本 HTML 再核對。分工、貢獻及觀摩由參與者填寫。
- 正式 OAuth 使用者本人在允許的網域及驗收版本登入。正式圖片架構、資料庫及權限模式的變更待授權。截止等時待官方支援的可控環境。依賴 major、真實 Copilot runtime 與真人審查仍需人工操作或決策。
