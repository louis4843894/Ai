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
| 團長無法取得剛上傳的草稿圖片網址 | 原規則在本機讓團長上傳成功、讀取網址卻被拒。`storage.rules` 允許本人草稿圖片的單筆讀取，其他團長與訪客仍遭拒。`uploadProductImage` 在取網址失敗時只清理本次圖片。新 Rules 與瀏覽器案例通過，正式環境限制見下方。 | `30f165f` |
| R4 規格追溯與驗收自動化 | 13 US、84 AC 已納入 Git；更新矩陣、老師四關 PR 模板與驗收命令；增加隔離 Auth／Firestore／Storage 瀏覽器測試、CI 工作流程及去識別化報告程式。 | 後續測試與文件提交，見 `git log` |

## B. 實際執行結果

| 測試 | 檔案數 | 案例 | Pass | Fail | Skip | Exit Code | 證據 |
|---|---:|---:|---:|---:|---:|---:|---|
| Unit | 3 | 27 | 27 | 0 | 0 | 0 | `lib/*.test.ts` |
| Firestore Rules | 1 | 12 | 12 | 0 | 0 | 0 | `tests/rules/firestore.rules.test.ts` |
| Storage Rules | 1 | 1 | 1 | 0 | 0 | 0 | `tests/rules/storage.rules.test.ts`，草稿讀寫、跨團長拒絕、發布後唯讀 |
| Integration | 2 | 14 | 14 | 0 | 0 | 0 | `tests/integration/*.test.ts`，包含實際呼叫應用程式資料層與資料讀回 |
| Playwright | 4 | 5 | 5 | 0 | 0 | 0 | `tests/e2e/*.spec.ts`，含實際雙角色、兩個團長及 Auth Emulator Google popup 流程 |
| Lint | — | — | — | — | — | 0 | `npm run lint` |
| TypeScript strict | — | — | — | — | — | 0 | `npm run typecheck` |
| R3 回歸子集 | 2 | 24 | 24 | 0 | 0 | 0 | `npm run verify:refactor`；已包含在 Unit，勿重複計入 |
| Production build | — | — | — | — | — | 0 | `npm run build`，Turbopack 編譯、TypeScript、7 頁生成 |
| Production smoke | — | 4 路由 | 4 | 0 | 0 | 0 | `/`、`/groups/smoke-test`、`/g/smoke-test`、`/orders/smoke-test/invalid-token` 均 HTTP 200 |
| AC 統計 | 1 矩陣 | 84 AC | — | — | — | 0 | `npm run verify:ac` |
| Agent／Skill 靜態檢查 | 3 Agents、12 Skills | — | — | 0 錯誤 | — | 0 | `npm run verify:agents` |

本輪自動化共 59 個案例（27+13+14+5）。相較前次基準新增 10 個單元、5 個 Rules、10 個 Integration、4 個 E2E 案例。瀏覽器使用實際 Emulator 和合成身分，涵蓋兩位團長資料隔離、Google popup 取消及重試、商品圖片與 CSV、兩角色送單和取消、舊頁面逾期及舊版本修改、CSV 下載、結單及店家進度。資料層直接測試使用同一個本機 Firestore SDK 和 Emulator Rules，核對缺規格發布拒絕、重複發布及結單、匯入全批回滾及失效的匯入請求。Storage 上傳及失敗清理都呼叫 Emulator，公開頁圖像使用測試提供的點陣素材。測試沒出現影響流程的 hydration 或頁面執行錯誤。整套驗收可執行 `npm run verify:capture -- verify:acceptance`，本機摘要在 `reports/verify-acceptance.json`，CI 僅上傳去識別化摘要。

## C. AC 驗收前後統計

| 狀態 | 前次 | 本輪 | 差異 |
|---|---:|---:|---:|
| PASS | 0 | 81 | +81 |
| FAIL | 0 | 0 | 0 |
| BLOCKED | 8 | 0 | -8 |
| NOT RUN | 76 | 3 | -73 |
| PENDING REVIEW | 0 | 0 | 0 |
| N/A | 0 | 0 | 0 |

| 自動化覆蓋 | 前次 | 本輪 |
|---|---:|---:|
| 完整 | 0 | 81（96.43%） |
| 部分 | 23 | 3（3.57%） |
| 無 | 61 | 0（0%） |

全部 84 條均至少有部分自動化證據。以下 3 條維持 NOT RUN，逐條成果見 [矩陣最新逐條證據](acceptance-matrix.md#本輪逐條證據更新2026-12-25)。

| AC | 尚缺的驗證 |
|---|---|
| US-01 AC01 | 已在 Auth Emulator 實測 Google provider 成功與取消。仍需專用帳號在正式 Google OAuth 設定下成功進入「我的團購」。 |
| US-03 AC01 | 已實測兩份草稿的同名商品互不影響，涵蓋新增、修改、刪除。草稿圖片上傳、下載網址及公開圖片讀取也各有證據。正式 Storage 與命名 Firestore 的相容性及完整上傳、保存、讀回流程尚待確認。 |
| US-10 AC01 | 已實測伺服器截止前與逾期，單元測試精確對到截止相等。仍缺將 Rules 的可信任 `request.time` 固定到與 deadline 完全相等的獨立執行證據。 |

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
- 已推送功能分支，遠端 SHA 與本機核對一致。第一個 [CI run 51754408225](https://github.com/louis4843894/Ai/actions/runs/51754408225) 已完成 success，`checks` 所有步驟均 success，實際下載 Artifact `verification-summaries`（ID 17835599262）並核對該版本 27 Unit、12 Rules、8 Integration、3 E2E 通過、4 路由 HTTP 200。後續提交以最新 run 為準。
- `eb023e0` 的 [push 驗證](https://github.com/louis4843894/Ai/actions/runs/51760390314) 與 [PR 驗證](https://github.com/louis4843894/Ai/actions/runs/51760395198) 都已完成，`checks` 結果為 success。後續的草稿圖片修復及其精確 SHA、案例與 Artifact 以 [PR Checks](https://github.com/louis4843894/Ai/pull/14/checks) 及 PR 描述為準。
- `eb023e0` 的 [push 驗證](https://github.com/louis4843894/Ai/actions/runs/51760390314) 與 [PR 驗證](https://github.com/louis4843894/Ai/actions/runs/51760395198) 都已完成，`checks` 結果為 success。後續的草稿圖片修復及其精確 SHA、案例與 Artifact 以 [PR Checks](https://github.com/louis4843894/Ai/pull/14/checks) 及 PR 描述為準。
- 原 Issue [#1](https://github.com/louis4843894/Ai/issues/1) 與 [#2](https://github.com/louis4843894/Ai/issues/2) 已讀取、保留原內容並補齊 AC；已新增 [#3～#13](https://github.com/louis4843894/Ai/issues)。已透過 API 核對 13 個 Issue 均為 OPEN 且包含 Acceptance Criteria。原需求正文見 [user-story-v1.1.md](user-story-v1.1.md)。
- 已建立 [Draft PR #14](https://github.com/louis4843894/Ai/pull/14)，來源 `copilot/acceptance-readiness-20261225`、目標 `main`，狀態 OPEN。使用者已授權的 GitHub 專案帳號為 `louis4843894`；最終合併仍待真人決定。
- 第一關：規格有 13 US／84 GWT，81 AC 已完整、3 未完整，**部分完成**。
- 第二關：有實際單元、Rules、Integration、雙角色瀏覽器及 CSV 斷言，部分 AC 未完全覆蓋，**部分完成**。
- 第三關：本機整套必要測試通過；遠端最初 `77c83f4` run 已完成 success。最新版請在 [PR Checks](https://github.com/louis4843894/Ai/pull/14/checks) 核對目前 SHA 與測試摘要。
- 第四關：資料權限、交易原子性及介面完成本機驗證，必要的人工審查、遠端 CI 與未完成 AC 尚待確認，**Request Changes／PENDING REVIEW**。

## F. 重構成果與風險

| 項目 | 決策、前後證據 |
|---|---|
| R3 | 已執行。老師已確認重構（依使用者提供資訊）。基準同一份 CSV 前測 26/26，重構後 Unit 27/27（1 個新增 domain helper 案例），實際手動／批次匯入分支後來由 E2E 驗證。三路完整前後資料層比較並未在 R3 前完成，故只確認有證據的等價範圍。Bug fix 已獨立提交。 |
| R4 | 已實際版本管理原始規格與測試、更新 README/ARCHITECTURE/Instructions、對照 AC 與測試；GitHub Issues #1–#13 與 PR #14 已實際建立並核對。 |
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
| User Story/AC | 部分完成 | 13/84 已版本管理、81 PASS、3 待補驗 |
| 單元測試 | 已完成本輪 | 3 檔 27 案 |
| E2E | 已完成本輪 | 4 檔 5 案，實際雙角色、兩位團長與 Google Auth Emulator 流程 |
| PR Review 四關 | 部分完成 | PR template、本輪報告、遠端 CI／真人終審待確認 |
| Code Refactoring | 部分完成 | R3/R4、前後證據；R1/R2 暫緩、人工觀摩紀錄待確認 |
| 驗收展示 | 部分完成 | Demo 指南、互動檢查表、實際測試；現場操作待本人註記 |

下表按原互動檢查表教材章節的順序補充定位。個別原核對框、已填值與備註保留於工作區 HTML 原檔；章節狀態依所列證據判定。

| 原章節 | 狀態 | 實際證據／待核對事項 |
|---|---|---|
| 01 驗收手冊 | 已完成 | 本報告、原互動檢查表第 29 章最新證據 |
| 02 分工表 | 待人工確認 | 個人工作、檢查責任與貢獻度由組員本人填寫 |
| 03 環境與版本 | 已完成 | README、`verify:environment`、最新功能分支與 Actions |
| 04 Prompt、Context 與執行環境 | 部分完成 | 專案 Instructions 與 [Demo 指南](demo-guide.md) 的可複製提示詞，課堂執行畫面待確認 |
| 05 指令檔與專案憲法 | 已完成檔案 | `AGENTS.md`、`.github/copilot-instructions.md`、`verify:agents` |
| 06 Agents | 部分完成 | 3 個設定檔與 SOP 產出，VS Code runtime 待確認 |
| 07 Skills | 部分完成 | 12 個設定檔及 `verify:*` 實跑，VS Code runtime 待確認 |
| 08 常用指令 | 已完成 | README 的驗證指令與本機實跑摘要 |
| 09 User Story 到 Issue | 已完成追溯 | 原需求正文、84 條矩陣與 GitHub #1～#13 |
| 10 資料庫、登入、權限 | 部分完成 | 隔離 Google／Email、Firestore Rules、跨角色交易，正式 Google OAuth 與部分 AC 待確認 |
| 11 測試檔數 | 已完成 | 本報告 B 節列出檔案數與案例數，輔助 fixture 不計入 |
| 12 第一關需求 | 部分完成 | 84 條 GWT 與逐條驗收證據，缺少完整 Then 項目維持 NOT RUN |
| 13 第二關測試 | 部分完成 | 單元、Rules、整合與跨角色瀏覽器測試，完整缺口對照矩陣 |
| 14 讀測試及執行 | 已完成 | Demo 指南第 20～23 步，`verify:group-buy` 實際執行 |
| 15 第三關 CI | 已完成遠端驗證 | PR Checks 與 `verification-summaries`，依 PR 最新 SHA 核對 |
| 16 第四關合併及同儕 | 待人工確認／不適用 | Draft PR #14 待真人最後裁決，課堂同儕活動依使用者要求跳過 |
| 17 重構準備 | 部分完成 | R3 基準與前測提交；重構前的所有 Firebase 路徑未完成前測 |
| 18 重構與觀摩 | 部分完成 | R3/R4 提交與後測，R1/R2 暫緩，老師確認依使用者回報，觀摩欄位保留 |
| 19 現場講解 | 部分完成 | 30 步 Demo 與備用證據，實際組員口試需現場操作 |
| 20 Agent 實作提示 | 已完成文字 | Demo 指南逐一提供 3 Agents、12 Skills 使用提示與成效判斷 |
| 21 驗收紀錄單 | 待人工確認 | 原 HTML 人工備註與核對欄位已實驗保存，填寫者提供簽核與實際結果 |
| 22 教材索引及複核 | 已完成 | 原連結保留，最新實測證據附在第 29 章 |

## H. 剩餘需人工處理的事項

1. GitHub 真人終審：開啟 [Draft PR #14](https://github.com/louis4843894/Ai/pull/14)，核對最新 CI、3 條 AC 的缺口與四關證據，由本人決定何時轉正式 PR 與合併。
2. VS Code Agent／Skill：依 demo-guide.md 選取並執行 3 Agents、12 Skills，各保留名稱、提示詞、輸出與測試證據。
3. 課堂分工和觀摩：組員本人填實際姓名、角色、貢獻度及觀摩內容，老師確認時間與評語按實際紀錄；本次同儕檢核活動跳過。
4. 依賴重大升級：討論相容性及 Java 25／Firebase CLI 16 升級，確認範圍後重跑所有隔離測試；目前完整 audit 仍 15 項，production audit 0。
5. 正式 Google OAuth：以授權驗收帳號開啟既有團購首頁，按「使用 Google 登入」，看到「我的團購」才算成功。保存畫面及版本，遮蔽 Email 等個資。
6. 正式圖片資料架構：在 Firebase Console 核對既有 Firestore 資料庫、Storage 跨服務授權及相容性。確認跨資料庫權限設計後，再用專用帳號完成上傳與讀回，留下去識別化證據。 [Firebase Storage 規則文件](https://firebase.google.com/docs/storage/security/rules-conditions)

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

安全審查結果：公開群組規則只允許固定公開欄位；私人訂單 list 只允許團長，隨機高熵 bearer ID 才能讀該筆訂單；無效格式拒絕、格式有效但不存在的文件返回空結果，支援安全的重複送單交易。Reservation 禁止讀取。兩種 CSV 匯出欄位固定，實際瀏覽器下載含訂單資料及金額，不含管理連結。共用報告程式遮蔽訂單 bearer ID；SDK 的 RPC warning 可能包含請求文件路徑，正常模式設定 Firestore SDK 日誌等級為 error，保留應用程式例外處理與錯誤提示，Emulator 仍維持診斷及測試錯誤輸出。未將真實連結或個資加入 repo。持有連結即具使用權的產品設計需保留使用者警告。剩餘風險是遺失或轉傳連結後的存取，若要改成到期／撤銷／額外身分驗證，需另行產品與資料模型決策。

正式圖片風險已核對。Storage 規則指向 `group-buy`。本機 Emulator 可讀取同名資料庫，Firebase 官方文件明定多資料庫環境的 Storage Rules 跨服務只能查預設資料庫。正式環境須核對此條件，資料庫搬遷、權限鏡像或可信後端方案需另定授權。 [Firebase 官方 Storage 規則文件](https://firebase.google.com/docs/storage/security/rules-conditions)

## 工作追蹤清單

| ID | 工作／US／AC | 優先 | 核心檔案與執行 | 驗收與證據 | 狀態／原因 |
|---|---|---|---|---|---|
| T01 | 環境修復（所有 US） | 高 | node_modules、firebase.json；`npm ci`、verify:environment | CLI 載入、端口、Rules/Integration/E2E 實測 | PASS |
| T02 | R3（US-03 AC03/04、US-13 AC01–06） | 高 | group-buy-domain.ts、csv-import.ts、group-buy-data.ts；verify:refactor | 26 → 27 unit、commit 2892f88 | PASS，三路完整重構前測仍缺 |
| T03 | 商品交易（US-03 AC01、US-13 AC05） | 高 | firestore.rules、integration | 修復前 1 失敗，後 0 失敗 | PASS |
| T04 | 訂單流程（US-07/08/09） | 高 | group-buy-data.ts、firestore.rules、E2E | 送單、修改、取消、原子性、版本、金額 | PASS，剩餘 AC 缺口另列 |
| T05 | R4／AC（所有 US） | 高 | docs/user-story-v1.1.md、docs/acceptance-matrix.md、verify:ac | 13/84 統計成功，13 件 GitHub Issue 已核對 | PASS 本機及遠端追溯 |
| T06 | 完整 AC（所有 US） | 高 | docs/acceptance-matrix.md | 每條 Then 完整驗證 | IN PROGRESS，3 個缺口 |
| T07 | CI 與 PR | 高 | `.github/workflows/ci.yml`、PR template | 遠端實際 run 51754408225 success、PR #14 開啟，13 件 Issue | PASS 遠端建立與執行；PENDING REVIEW 真人裁決 |
| T08 | Agent/Skill 驗收 | 中 | `.github/agents/`、`.github/skills/`、scripts | 靜態及實際命令；介面觸發 | PENDING REVIEW |
| T09 | R2/R1 | 中 | group-buy-data.ts、GroupManagementContent | 小步重構需獨立完整回歸 | PENDING REVIEW，暫緩 |
| T10 | 資安 | 高 | npm audit、Rules、CSV export | prod audit 0；開發依賴 15 | PENDING REVIEW，重大升級 |
| T11 | Demo | 中 | docs/demo-guide.md、HTML | 178 核對框與 84 AC；實際勾選、備註、重開、搜尋、篩選、下載重開與 PDF 產出成功 | PASS 互動功能；現場演練待人工確認 |
