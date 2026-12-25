# 2026-12-25 團購系統本輪驗收報告

本輪在原始 OneDrive 專案目錄執行。前次報告（包含歷史失敗與暫存副本結果）保留於 [acceptance-report.md](acceptance-report.md)。所有本輪功能測試使用本機 `demo-group-buy` Emulator，正式路由 smoke 僅作本機 HTTP GET。

## A. 修復與重構

| 問題 | 實際修改與證據 | Commit |
|---|---|---|
| OneDrive Firebase CLI 載入 `exegesis` 失敗 | 診斷到 `node_modules/json-ptr/dist/cjs/index.js` 具有雲端離線、固定屬性，Windows 讀取顯示 cloud operation unsuccessful。`npm cache verify` 完成；保留原始碼與 lockfile 後，`npm ci --prefer-offline --no-audit --no-fund` 重建 1055 個依賴，重新載入 `exegesis` 成功，Rules／Integration／E2E 全部實際執行。 | 基準 `b71772d`；依賴重建無需變更 lockfile |
| R3 商品驗證分散 | 先新增 9 個 CSV 邊界前測、26/26 通過；共用商品名稱、規格名稱正規化、非負安全整數價格與重複規格檢查。CSV 仍保留文字格式、列號及欄位訊息。手動與批次交易保留各自的權限和狀態檢查。 | `488a50c` → `2892f88` |
| 原子商品建立遭 Rules 拒絕 | 新商品和規格同交易建立時，Rules 原先要求商品已存在，實際 E2E 失敗；新增 Integration 正例亦先失敗（4/5）。改為 `existsAfter`，讓交易完成後的商品存在性作判定。保留 draft、owner 與同次寫入限制。修復後 Rules 12/12、Integration 5/5，後續完整旅程通過。 | `e8f2f21` |
| 免登入團員無法送單、修改及取消 | E2E 發現新訂單讀取不存在文件時被拒，且交易讀取了團長私有 group。允許有效格式 token 取得不存在文件的結果、保留無效格式與 list 拒絕；團員交易改讀公開鏡像，Rules 仍以 private/public 狀態及 server time 驗證。 | `42a9ead` |
| 同規格數量修改遭 Rules 拒絕 | E2E 送單成功後，刪除再建立同 ID 品項遭安全規則拒絕。保留仍在清單的品項，以父訂單版本加一與可信價格、數量和小計規則允許同次更新；只刪除移除的品項。整合案例確認單獨或偽造價格更新失敗且資料不變，實際 E2E 刷新後 270 元一致。 | `42a9ead` |
| R4 規格追溯與驗收自動化 | 13 US、84 AC 已納入 Git；更新矩陣、老師四關 PR 模板與驗收命令；增加隔離 Auth／Firestore／Storage 瀏覽器測試、CI 工作流程及去識別化報告程式。 | 後續測試與文件提交，見 `git log` |

## B. 實際執行結果

| 測試 | 檔案數 | 案例 | Pass | Fail | Skip | Exit Code | 證據 |
|---|---:|---:|---:|---:|---:|---:|---|
| Unit | 3 | 27 | 27 | 0 | 0 | 0 | `lib/*.test.ts`，2026-12-25 16:04 |
| Firestore Rules | 1 | 12 | 12 | 0 | 0 | 0 | `tests/rules/firestore.rules.test.ts`，16:07 |
| Integration | 1 | 8 | 8 | 0 | 0 | 0 | `tests/integration/firestore.integration.test.ts`，16:07 |
| Playwright | 3 | 3 | 3 | 0 | 0 | 0 | `tests/e2e/*.spec.ts`，16:07–16:08，含實際雙角色流程 |
| Lint | — | — | — | — | — | 0 | `npm run lint` |
| TypeScript strict | — | — | — | — | — | 0 | `npm run typecheck` |
| R3 回歸子集 | 2 | 24 | 24 | 0 | 0 | 0 | `npm run verify:refactor`；已包含在 Unit，勿重複計入 |
| Production build | — | — | — | — | — | 0 | `npm run build`，Turbopack 編譯、TypeScript、7 頁生成 |
| Production smoke | — | 4 路由 | 4 | 0 | 0 | 0 | `/`、`/groups/smoke-test`、`/g/smoke-test`、`/orders/smoke-test/invalid-token` 均 HTTP 200 |
| AC 統計 | 1 矩陣 | 84 AC | — | — | — | 0 | `npm run verify:ac` |
| Agent／Skill 靜態檢查 | 3 Agents、12 Skills | — | — | 0 錯誤 | — | 0 | `npm run verify:agents` |

本輪自動化案例總數 50（27+12+8+3），不重複計算子集、建置與 HTTP smoke。新增 10 個單元、4 個 Rules、4 個 Integration、2 個 E2E 案例。瀏覽器行為透過實際 Emulator，不使用 Mock。成功流程為登入、開團、商品 CRUD 的新增與編輯、CSV 無效及重複匯入、發布、行動版團員送單、修改與取消、團長搜尋／篩選、兩種 CSV、提前結單、店家進度。瀏覽器預期的私有草稿權限拒絕有紀錄；沒有捕捉到影響流程的 hydration/page error。測試輸出摘要保存於本機已忽略 `reports/verify-group-buy.json` 等檔，CI 設定只上傳去識別化摘要。

## C. AC 驗收前後統計

| 狀態 | 前次 | 本輪 | 差異 |
|---|---:|---:|---:|
| PASS | 0 | 36 | +36 |
| FAIL | 0 | 0 | 0 |
| BLOCKED | 8 | 0 | -8 |
| NOT RUN | 76 | 48 | -28 |
| PENDING REVIEW | 0 | 0 | 0 |
| N/A | 0 | 0 | 0 |

| 自動化覆蓋 | 前次 | 本輪 |
|---|---:|---:|
| 完整 | 0 | 36（42.86%） |
| 部分 | 23 | 40（47.62%） |
| 無 | 61 | 8（9.52%） |

48 條未完整驗收的 AC 逐條原因與測試方式列在 [矩陣最新逐條證據](acceptance-matrix.md#本輪逐條證據更新2026-12-25)。主要缺口為 Google 登入成功／失敗、草稿儲存失敗復原、圖片邊界、部分欄位及異常 UI、同 token 重送、截止與結單競態、重複店家更新及完整跨帳號驗收。這些項目維持 NOT RUN，有部分證據者保留部分覆蓋；不能從測試總數推導全 AC 通過。

## D. Agents／Skills 成果

| 類型 | 實際名稱 | 運作與證據 |
|---|---|---|
| 既有 Agents | requirements-reviewer、qa-reviewer、architecture-reviewer | 依檔案 SOP 已檢視矩陣、實體測試及架構；CLI 靜態檢查通過，VS Code 介面觸發待本人示範。 |
| 既有／擴充 Skills | qa-workflow、scaffold-feature、firestore-rules、pr-preflight、ac-evidence-map、group-buy-journeys、pr-four-gates、refactor-decision、product-validation-refactor、acceptance-reconcile | 依任務需求擴充 AC 統計、生命週期、CSV／重構、完整驗收指令與證據。 |
| 新增 Skills | firebase-emulator-health、acceptance-demo | 環境健康檢查、隔離測試與現場操作手冊；`verify:environment`、`verify:group-buy` 已實際成功。 |
| Instructions | `AGENTS.md`、`.github/copilot-instructions.md` | 專案指令可讀，測試隔離使用 `demo-group-buy`；VS Code runtime 待確認。 |

每個實際路徑、提示詞及預期證據，見 [Demo 與 Agent/Skill 驗收手冊](demo-guide.md)。

## E. GitHub 與老師四關

- Repository [louis4843894/Ai](https://github.com/louis4843894/Ai)，Feature Branch `copilot/acceptance-readiness-20261225`。
- 基準 `b71772d2ecf254d921c35996b8bc93e3685409d4`；R3 前測 `488a50c`，R3 重構 `2892f88`，商品修復 `e8f2f21`，訂單修復 `42a9ead`。
- 專案分支與遠端進度以實際 `git status`, `git ls-remote`, GitHub PR、Actions 為準。GitHub Credential Manager 已確認帳號 `louis4843894`，GitHub CLI OAuth 需本人完成。
- 第一關：規格有 13 US／84 GWT，36 AC 已完整、48 未完整，**部分完成**。
- 第二關：有實際單元、Rules、Integration、雙角色瀏覽器及 CSV 斷言，部分 AC 未完全覆蓋，**部分完成**。
- 第三關：本機全部必要測試已執行且通過，遠端 CI 仍需指定 commit 的實際 run 證據，**PENDING REVIEW**。
- 第四關：資料權限、交易原子性及介面完成本機驗證，必要的人工審查、遠端 CI 與未完成 AC 尚待確認，**Request Changes／PENDING REVIEW**。

## F. 重構成果與風險

| 項目 | 決策、前後證據 |
|---|---|
| R3 | 已執行。老師已確認重構（依使用者提供資訊）。基準同一份 CSV 前測 26/26，重構後 Unit 27/27（1 個新增 domain helper 案例），實際手動／批次匯入分支後來由 E2E 驗證。三路完整前後資料層比較並未在 R3 前完成，故只確認有證據的等價範圍。Bug fix 已獨立提交。 |
| R4 | 已實際版本管理規格與測試、更新 README/ARCHITECTURE/Instructions、對照 AC 與測試；GitHub Issue／PR 鏈仍依遠端認證實況。 |
| R2 | 暫緩。`group-buy-data.ts` 同時包含 Firebase、Storage、團購、商品、訂單、公開鏡像及交易。此輪 E2E 剛建立，拆分複合交易責任應另有充分的每條回歸基準。 |
| R1 | 暫緩。`GroupManagementContent` 集中草稿、商品、CSV、訂單、篩選、結單、進度；本輪優先驗證實際操作，未擅自擴大拆分。 |

原評估 Word 未取得；歷史內容依既有重構決策記錄。小組觀摩輪次、負責人及日期、老師評語沒有提供，維持空白。[重構決策](refactor-decision.md)。

## G. 最終檢核表對照

| 原表順序 | 狀態 | 證據 |
|---|---|---|
| 分工與貢獻度 | 待人工確認 | 組員填寫既有互動檢查表第 02、21 頁 |
| 開發環境 | 已完成 | verify:environment、本輪依賴修復及實際隔離測試 |
| Instructions | 已完成檔案 | AGENTS.md、Copilot instructions；runtime 待確認 |
| Agents | 部分完成 | 3 Agents、靜態檢查、依 SOP 工作；實際 VS Code 選單待確認 |
| Skills | 部分完成 | 12 Skills、可執行 scripts；runtime 待確認 |
| User Story/AC | 部分完成 | 13/84 已版本管理、36 PASS、48 待補驗 |
| 單元測試 | 已完成本輪 | 3 檔 27 案 |
| E2E | 已完成本輪 | 3 檔 3 案，實際雙角色流程 |
| PR Review 四關 | 部分完成 | PR template、本輪報告、遠端 CI／真人終審待確認 |
| Code Refactoring | 部分完成 | R3/R4、前後證據；R1/R2 暫緩、人工觀摩紀錄待確認 |
| 驗收展示 | 部分完成 | Demo 指南、互動檢查表、實際測試；現場操作待本人註記 |

## H. 剩餘需人工處理的事項

1. GitHub OAuth：用正確帳號完成裝置登入頁面，由操作者確認授權；完成後 `gh auth status` 成功。
2. VS Code Agent／Skill：依 demo-guide.md 選取並執行 3 Agents、12 Skills，各保留名稱、提示詞、輸出與測試證據。
3. 課堂分工和觀摩：組員本人填實際姓名、角色、貢獻度及觀摩內容，老師確認時間與評語按實際紀錄；本次同儕檢核活動跳過。
4. 依賴重大升級：討論相容性及 Java 25／Firebase CLI 16 升級，確認範圍後重跑所有隔離測試；目前完整 audit 仍 15 項，production audit 0。
5. 真人審查合併：核對剩餘 AC、實際 Actions run、PR 四關後，由有權限的人確認，保留最終決定。

## 依賴弱點與管理連結安全檢查

2026-12-25 實跑 `npm audit --json` exit 1，共 15 項（14 moderate、1 high）；`npm audit --omit=dev --json` exit 0，0 項。另實跑 `npm audit fix --dry-run --json`，結果新增 0、移除 0、變更 0，仍 15 項，未發現 npm 能直接套用的相容更新。下表列 npm audit 受影響套件與 lockfile 版本；部分為傳遞依賴的連鎖報警。重大版本的建議先留待核准，避免對 CLI/Java/Emulator 相容性造成未驗證影響。

| 套件 | 來源／影響依賴 | 嚴重度 | 受影響版本（lockfile） | 修補條件或 npm 建議 | 升級風險與決策 |
|---|---|---|---|---|---|
| @google-cloud/pubsub | firebase-tools → opentelemetry | Moderate | 5.3.1 | firebase-tools 16.0.1 | Major；CLI 相容性待確認 |
| @opentelemetry/core | pubsub | Moderate | 1.30.1 | >=2.8.0；CLI 16.0.1 | Major；遙測 API 變動 |
| archiver | firebase-tools → archiver-utils/zip-stream | Moderate | 7.0.1 | npm audit 標可修復，需檢查實際依賴解法 | 檔案打包回歸驗證 |
| archiver-utils | archiver → glob | Moderate | 5.0.2 | 更新相關 glob/minimatch | 傳遞相容性待確認 |
| exegesis | firebase-tools → glob | Moderate | 4.3.0 | CLI 16.0.1 | Major；Emulator API 相容性 |
| firebase-tools | 開發及 CI | Moderate | 15.40.0 | 16.0.1 | Major、Java 25；待核准 |
| gaxios | Firebase CLI／Google client | Moderate | 6.7.1、7.1.3 | 避開 6.4.0–6.7.1 與 7.1.3，npm 建議 CLI 16.0.1 | HTTP client 與重試相容性 |
| gcp-metadata | google-gax | Moderate | 8.1.4 | 避開 8.1.3–8.1.4；npm audit 標可修復 | Metadata client 相容性 |
| glob | archiver-utils、exegesis、rimraf | Moderate | 10.5.0 | >=13.0.7 並核對 minimatch；CLI 16.0.1 | Major API/模式比對 |
| google-gax | Firebase CLI → rimraf | Moderate | 5.0.8 | 避開 5.0.5–5.0.8；npm audit 標可修復 | Google API 依賴相容性 |
| minimatch | glob | Moderate | 9.0.9（受影響樹） | >=11.0.8；npm 建議 CLI 16.0.1 | Major；glob 呼叫端相容性 |
| rimraf | gaxios/google-gax → glob | Moderate | 5.0.10 | >6.1.1；npm 建議 CLI 16.0.1 | Major；檔案清理 API |
| tar | Firebase CLI 依賴 | High | 7.5.24 | >=8.0.2（npm audit 範圍 <=8.0.1） | Major；檔案解壓縮回歸，待核准 |
| uuid | gaxios | Moderate | 9.0.1 | >=11.1.1；npm 建議 CLI 16.0.1 | Major；模組載入相容性 |
| zip-stream | archiver → archiver-utils | Moderate | 6.0.1 | npm audit 標可修復，需核對傳遞解法 | 壓縮串流相容性 |

安全審查結果：公開群組規則只允許固定公開欄位；私人訂單 list 只允許團長，隨機高熵 bearer ID 才能讀該筆訂單；無效格式拒絕、格式有效但不存在的文件返回空結果，支援安全的重複送單交易。Reservation 禁止讀取。兩種 CSV 匯出欄位固定，實際瀏覽器下載含訂單資料及金額，不含管理連結。共用報告程式遮蔽訂單 bearer ID；未將真實連結或個資加入 repo。持有連結即具使用權的產品設計需保留使用者警告。剩餘風險是遺失或轉傳連結後的存取，若要改成到期／撤銷／額外身分驗證，需另行產品與資料模型決策。

## 工作追蹤清單

| ID | 工作／US／AC | 優先 | 核心檔案與執行 | 驗收與證據 | 狀態／原因 |
|---|---|---|---|---|---|
| T01 | 環境修復（所有 US） | 高 | node_modules、firebase.json；`npm ci`、verify:environment | CLI 載入、端口、Rules/Integration/E2E 實測 | PASS |
| T02 | R3（US-03 AC03/04、US-13 AC01–06） | 高 | group-buy-domain.ts、csv-import.ts、group-buy-data.ts；verify:refactor | 26 → 27 unit、commit 2892f88 | PASS，三路完整重構前測仍缺 |
| T03 | 商品交易（US-03 AC01、US-13 AC05） | 高 | firestore.rules、integration | 修復前 1 失敗，後 0 失敗 | PASS |
| T04 | 訂單流程（US-07/08/09） | 高 | group-buy-data.ts、firestore.rules、E2E | 送單、修改、取消、原子性、版本、金額 | PASS，48 條 AC 缺口另列 |
| T05 | R4／AC（所有 US） | 高 | docs/acceptance-matrix.md、verify:ac | 13/84 統計成功 | PASS 本機，遠端 Issue 待認證 |
| T06 | 完整 AC（所有 US） | 高 | docs/acceptance-matrix.md | 每條 Then 完整驗證 | IN PROGRESS，48 個缺口 |
| T07 | CI 與 PR | 高 | `.github/workflows/ci.yml`、PR template | 遠端實際 run、PR、真人審查 | PENDING REVIEW，OAuth |
| T08 | Agent/Skill 驗收 | 中 | `.github/agents/`、`.github/skills/`、scripts | 靜態及實際命令；介面觸發 | PENDING REVIEW |
| T09 | R2/R1 | 中 | group-buy-data.ts、GroupManagementContent | 小步重構需獨立完整回歸 | PENDING REVIEW，暫緩 |
| T10 | 資安 | 高 | npm audit、Rules、CSV export | prod audit 0；開發依賴 15 | PENDING REVIEW，重大升級 |
| T11 | Demo | 中 | docs/demo-guide.md、HTML | 實際操作／口試／人工紀錄 | PENDING REVIEW 現場演練 |
