# 團購系統期末驗收：實作與證據報告

最新結果請見 [2026-12-25 本輪驗收報告](current-acceptance.md)。此文件保留前次實際驗證與歷史紀錄。

## 本輪直接驗證（OneDrive 原工作目錄）

以下結果是本輪在原始 `group-buy` 工作目錄執行；上輪暫存副本結果另列為歷史證據，沒有拿來替代這些結果。

| 檢查 | 本輪命令／範圍 | 實際結果 |
|---|---|---|
| Unit | `npm run test:unit` | exit 0；3 檔、17/17 案例通過：profile 3、domain 8、CSV parser 6。 |
| ESLint | `npm run lint` | exit 0。 |
| Strict typecheck | `npm run typecheck` | exit 0；`next typegen` 與 `tsc --noEmit` 完成。 |
| Playwright E2E | `npm run test:e2e` | exit 0；1 檔、1/1 通過，只驗註冊表單瀏覽器原生密碼長度驗證，不是團購端到端旅程。 |
| Firestore Rules／integration | `npx.cmd firebase emulators:exec --project demo-group-buy --only firestore "npm run test:rules && npm run test:integration"` | **BLOCKED，exit 2；本輪沒有 Rules 或 integration 測試案例結果。** Firebase CLI 讀取 OneDrive `node_modules/exegesis/lib/utils/json-schema-resolve-ref.js` 時發生 `UNKNOWN: unknown error, read`。 |
| Production build | `npm run build` | exit 0；Next.js 16.5.3 完成 production build。 |
| Production smoke | `npm run start -- --hostname 127.0.0.1 --port 3031` 後以 HTTP GET 探測 | `/`、`/g/smoke-check-id`、`/groups/smoke-check-id`、`/orders/smoke-check-id/not-a-real-token` 均 HTTP 200、標題「團購好朋友」。只驗 route shell；沒有提交訂單、登入或寫入 Firebase。臨時 server 已停止。 |
| 外部互動檢查表匯出／列印樣式 | integrated browser 開啟 OneDrive HTML；攔截另存按鈕建立的 Blob 並在瀏覽器重開；套用 print media | 匯出內容仍有標題、84 列 GWT、178 個核對框與本輪狀態；列印樣式隱藏導覽／控制項並保留矩陣。整合瀏覽器未回報實體 download event；未開原生列印對話框或產生 PDF，需一般瀏覽器人工複驗。 |
| 完整 npm audit | `npm audit --json` | exit 1；15 項：14 moderate、1 high，0 low／critical。套件名稱：`@google-cloud/pubsub`、`@opentelemetry/core`、`archiver`、`archiver-utils`、`exegesis`、`firebase-tools`、`gaxios`、`gcp-metadata`、`glob`、`google-gax`、`minimatch`、`rimraf`、`tar`、`uuid`、`zip-stream`。 |
| Production dependency audit | `npm audit --omit=dev --json` | exit 0；0 項。 |
| Audit 修復預覽 | `npm audit fix --dry-run --json` | exit 1；預覽未加入、移除或變更套件，`package-lock.json` 時間戳未改變；因仍有 audit findings，不能視為修復成功。未執行套件升級。 |

本輪新增的 R3 價格邊界測試發現：空字串 CSV 售價會被 JavaScript `Number("")` 轉成 0，造成有錯誤的列仍被放入預覽商品。已修正 parser 在格式錯誤時停止處理該列，新增測試後 17/17 unit 通過。這不是三條商品資料路徑的共用驗證重構；手動商品資料寫入與批次匯入資料寫入仍待隔離 Emulator／UI 流程驗證。逐 AC 狀態見 [acceptance-matrix.md](./acceptance-matrix.md)，R1–R4 對照及決策見 [refactor-decision.md](./refactor-decision.md)。

### GitHub 與本機追蹤狀態

- Remote `louis4843894/Ai` 目前只列出 `main`，其 HEAD 為 `11426f48d57252c999dfa94a8e2a677fef411dbf`；本機功能分支 `copilot/acceptance-readiness-20261225` 尚未 push，沒有遠端 feature branch。
- 遠端 PR 清單沒有此分支的 PR；GitHub Actions 尚未列出 workflow，也沒有本分支 run。`.github/workflows/ci.yml` 目前只是本機工作樹檔案，不能稱為遠端 CI 已通過。
- 遠端只有 OPEN Issues #1（US-01）與 #2（US-02）；尚未找到 US-03～US-13 的 Issue。
- 沒有 commit、push、PR、merge、正式部署或正式 Firebase 資料操作。

## 判讀原則

- 「已找到程式」只代表程式存在；「已撰寫測試」不代表測試通過。
- AC 情境定義、程式審查、執行測試、遠端 CI 與人工驗收分開記錄。
- 本報告僅反映目前本機工作樹；沒有 commit、push、PR、merge、正式部署或正式 Firebase 資料操作。
- OneDrive 原檔 `團購系統_User_Story_v1.1 - 複本.docx` 共盤點 13 個 User Story、84 個 AC；每個 AC 均在 [acceptance-matrix.md](./acceptance-matrix.md) 有 Given-When-Then 情境。84 條是驗收規格，不是 84 條已執行測試。

## 執行環境與基準

| 項目 | 實際狀態 |
|---|---|
| 工作目錄 | `group-buy`（OneDrive） |
| 分支 | `copilot/acceptance-readiness-20261225` |
| 工作樹 | 保留既有及本次未提交變更；未建立 commit |
| 作業系統 | Windows |
| Node.js / npm | 24.14.0 / 11.9.0 |
| Next.js / React / TypeScript | 16.5.3 / 19.3.0 / 5.9.3 |
| Firebase 專案設定 | 程式預設僅接受 `ai-deta-464d4`；Emulator 測試使用隔離的 `demo-group-buy` |
| 憑證 | 本次不讀取或複製 `.env.local`，不加入版本控制 |

開始修改前的工作樹基準備份在本機 Copilot session 私有目錄，外部互動檢查表也先備份並以 SHA-256 驗證與原檔一致。備份不納入 repository。

## 13 個 User Story 盤點

狀態用語：**已實作但未完整驗收**表示讀過程式並做了相關修正，但 AC 尚無足夠的執行證據；**部分有測試**表示現有測試只涵蓋故事的一部分。

| User Story | 本次實作／觀察 | 驗收判定與主要缺口 |
|---|---|---|
| US-01 登入與登出 | 既有 Google 登入、登出及 owner Rules；補強／新增 owner 隔離 Rules 案例 | 已實作但未完整驗收；成功、取消、登出 E2E 與 Rules 執行證據未齊 |
| US-02 建立／編輯草稿 | 新增可信任截止時間檢查：資料層與 Rules 均拒絕已到期期限 | 已實作但未完整驗收；表單流程、失敗後保留輸入及持久化需 E2E |
| US-03 商品／規格管理 | 商品與規格異動會更新群組版本時間；Rules 限制僅草稿可寫 | 已實作但未完整驗收；圖片限制、各種價格邊界、他人權限需 Emulator／E2E |
| US-04 發布與分享 | 發布前使用群組更新時間作併發協調，避免商品變更與發布互相穿越 | 已實作但未完整驗收；需實際測試空商品、同時刪除／發布、分享失敗 |
| US-05 公開團購頁 | 公開鏡像與隱私 Rules 已有程式 | 部分有測試；手機尺寸、未發布頁面、公開資料不含私人欄位需 E2E／Rules |
| US-06 選購與金額 | 補總額安全整數界線；既有購物車合併及計算 | 部分有測試；單元有購物車／金額邊界，瀏覽器操作尚未成功驗收 |
| US-07 送出訂單 | 改用高熵訂單編號並以 Firestore reservation 防碰撞；相同提交 token 可重試，頁面重新整理仍保存 token | 已實作但未完整驗收；Rules 隔離與 reservation／訂單建立 integration 案例在隔離 Emulator 通過；同 token 重送、刷新後完整 UI 流程仍未測 |
| US-08 修改／取消訂單 | 既有 bearer token、版本、狀態及截止檢查 | 已實作但未完整驗收；此流程以秘密 bearer token（不是登入 UID）授權，Rules 驗證訪客不能列出訂單、未知 token 不能取得資料；token 遭分享／外洩時持有人即可管理該訂單，無登入身分可區分團員。舊版本競態、截止後修改／取消仍需測試 |
| US-09 團長檢視訂單 | 既有團長清單、搜尋、彙總及明細 | 已實作但未完整驗收；不同團長資料隔離與篩選 UI 未完整 E2E |
| US-10 截止／結單 | Rules 使用可信任 `request.time`；新增等於／逾期邊界案例 | 部分有測試；純 domain deadline 測試通過；Emulator 截止競態尚未通過驗證 |
| US-11 統計／CSV 匯出 | 既有彙總與公式防護；補金額安全整數檢查 | 部分有測試；純函式案例通過，完整匯出欄位與畫面一致性未 E2E 驗證 |
| US-12 已向店家下單 | 加入確認對話框；既有 `orderedAt` 與進度更新 | 已實作但未完整驗收；流程、狀態及團員端同步尚未跑通 |
| US-13 CSV 匯入 | 既有解析與單一交易寫入；新增 Emulator integration 案例驗證無效商品規格批次不留下部分資料 | 已實作但未完整驗收；CSV 匯入 service、500 筆上限、完整 owner 權限與發布競態仍未直接測試 |

完整 AC 對照及目前證據記載於 [acceptance-matrix.md](./acceptance-matrix.md)。

## 修復內容

| 領域 | 實際修改 |
|---|---|
| 時區與金額 | 嚴格解析台灣 `datetime-local` 日期；保護不安全整數金額；domain 型別不再載入 Firebase runtime |
| 草稿期限 | 資料層與 Firestore Rules 拒絕非未來截止時間 |
| 商品異動與發布 | 商品變更同步更新群組版本時間，發布交易重新確認，降低空商品或過期資料競態 |
| 訂單唯一性 | 128-bit 隨機顯示編號以 reservation 文件原子保留；Rules 驗證訂單與 reservation token 對應並禁止讀取 reservation |
| 訂單重試 | 使用 `sessionStorage` 保存同一頁籤的冪等 token；成功後才清除，允許重新整理後安全重試 |
| 操作確認 | 團長第一次標記已向店家下單前須再次確認 |
| 測試清理 | Rules／integration 測試清理前比對 owner、group、test-run ID 及資料內容，不使用廣泛清空資料庫 |

## 測試與實際結果

| 類型 | 檔案數／案例數 | 狀態 |
|---|---:|---|
| Vitest 單元 | 3 檔／15 案例 | **已執行、15 通過**；含 profile 正規化 3、domain 7、CSV parser 5 |
| Firestore Rules | 1 檔／8 案例 | **本機暫存副本已執行、8/8 通過**；從 OneDrive 工作目錄啟動 Firebase CLI 仍遇 OS 426 |
| Firestore Emulator integration | 1 檔／4 案例 | **本機暫存副本已執行、4/4 通過**；含訂單／項目原子持久化、reservation rollback、並行碰撞及無效商品規格批次無部分寫入；使用隔離 Emulator 專案 `demo-group-buy`，不連正式資料 |
| Playwright E2E | 1 檔／1 案例 | **本機暫存副本已執行、1/1 通過**；OneDrive 工作目錄原始嘗試的 webServer 等待 120 秒逾時 |
| ESLint | — | **本機暫存副本已執行、通過** |
| TypeScript strict typecheck | — | **本機暫存副本已執行、通過**；`typecheck` 指令已更新為先執行 `next typegen`，修正乾淨安裝時缺少路由型別的問題 |
| Production build | — | **本機暫存副本已執行、成功**；OneDrive 工作目錄 Turbopack 讀取雲端依賴檔仍遇 OS 426 |
| Production smoke test | — | **本機暫存副本已執行**；啟動 production server 後首頁 HTTP 200，頁面標題為「團購好朋友」 |

Unit tests 真正涵蓋案例名稱可查看 `lib/profile-values.test.ts`、`lib/group-buy-domain.test.ts`、`lib/csv-import.test.ts`。Rules 與 integration 案例名稱可查看 `tests/rules/firestore.rules.test.ts`、`tests/integration/firestore.integration.test.ts`。Rules 測試另確認團員無法管理團長群組、訪客不能列出私人訂單；由於下單採無登入 bearer-token 模型，持有訂單 token 就代表持有管理權，無法在 Rules 端辨識「團員 A／B」的真實身分。Playwright 現有案例只驗證註冊表單的瀏覽器原生密碼長度檢查。

### 上輪 OneDrive OS 426 記錄（歷史）

上輪錯誤曾在 Next.js Turbopack（例如 `node_modules/@js-sdsl/ordered-map/dist/esm/index.js`）與 Firebase CLI 載入 `node_modules/exegesis/.../json-schema-resolve-ref.js` 時出現。上輪曾使用排除 `.env.local`、憑證、`node_modules` 與 build cache 的本機暫存副本，重新安裝 lockfile 依賴並執行測試；那些結果只屬於當時副本，不是本輪原工作目錄的測試結果。

本輪原目錄的 lint、strict typecheck、unit、Playwright、production build 與 production route smoke 都已實際執行；目前仍受 OneDrive 讀檔錯誤阻擋的範圍是 Firebase Emulator 啟動，因此 Rules／integration 沒有本輪案例結果。不要把此單一阻擋擴大描述成所有建置或測試都失敗。

## Dependency audit 與 CVE

| 範圍 | 修復前 | 修復後／目前 |
|---|---:|---:|
| 全部 dependencies | 29：1 low、21 moderate、5 high、2 critical | 15：0 low、14 moderate、1 high、0 critical |
| Production dependencies (`npm audit --omit=dev`) | 5 項 | **0 項** |
| GitHub Security Advisories 掃描 | — | 27 筆 advisory findings，對應 9 個 lockfile 節點／5 個套件名稱 |

目前剩餘高風險集中於 `tar@7.5.24`（需 `tar >=8.0.0`／部分 advisory `>=8.0.2`）；其餘建議亦涉及 `@opentelemetry/core`、`glob`、`minimatch`、`uuid` 的較新 major。依「不擅自重大升級」限制，未強制套用可能破壞相容性的 major。掃描明細與 advisory ID 在 [final-cve-report.json](./final-cve-report.json)；最新 npm audit 摘要為執行當下結果。全套弱點未清零，不宣稱 dependency audit 全部通過。

## CI、四關審查與人工驗收

- [CI workflow](../.github/workflows/ci.yml) 已建立本機檔案，包含 lint、typecheck、unit、Rules／integration、production audit 與 build；遠端 GitHub Actions 尚未執行／驗證。
- [PR Template](../.github/pull_request_template.md) 已列出四關：需求／AC、架構與資料權限、測試證據、資安與操作風險。
- 目前未建立 PR，四關沒有真人 reviewer 的核准／退回紀錄；AI 產出的檢核項目不等於 PR Review。
- Firebase Console 資料庫 edition／部署設定、GitHub branch protection、Agent／Skill 是否在 VS Code 實際載入，均待人工確認。
- 沒有部署至正式環境，沒有寫入正式 Firebase 資料。

### GitHub 後續操作（本次未執行）

確認 OneDrive 同步完成並由小組核准後，再由操作者逐項執行：

```powershell
git status --short
git diff --check
git diff
git add <逐項確認過的檔案路徑>
git commit -m "Prepare group-buy acceptance evidence"
git push -u origin copilot/acceptance-readiness-20261225
```

接著在 GitHub 選擇 base `main`、compare `copilot/acceptance-readiness-20261225` 建立 PR，填入 User Story／AC、實際測試結果與尚未解決限制；檢查 PR 的 Checks 頁面或使用 `gh pr checks <PR 編號>`。只有遠端 workflow 全部通過、真人完成四關 review、必要的 branch protection 生效後才可考慮合併。本次未 commit／push／開 PR／merge／deploy；不得把這些指令視為已執行。

## Instruction Files、Agents 與 Skills

| 類型 | 檔案 | 設計用途與使用方式 | 驗證狀態 |
|---|---|---|---|
| Instruction | `.github/copilot-instructions.md` | Copilot 專案規則；載入 workspace 後引導架構、安全、測試及交付 | 檔案已建立；本工具無法確認 VS Code 是否載入 |
| Instruction | `AGENTS.md` | Agent 共用規則；開啟 repository 後自動提供專案脈絡 | 檔案已建立；需在 VS Code 檢查 Agent context |
| Architecture | `ARCHITECTURE.md` | 元件、資料流、Firestore 邊界、測試及已知限制 | 已更新；文件內容可直接查閱 |
| Agent | `.github/agents/requirements-reviewer.agent.md` | 檢查 AC 可測試性與需求缺口；呼叫方式：於支援的 Copilot Agent 選擇名稱並要求 review | 檔案已建立；實際載入／觸發待人工驗證 |
| Agent | `.github/agents/qa-reviewer.agent.md` | 依 AC 檢查測試斷言、測試盲點與執行證據 | 同上 |
| Agent | `.github/agents/architecture-reviewer.agent.md` | 檢查分層、資料一致性、授權邊界及重構風險 | 同上 |
| Skill | `.github/skills/qa-workflow/SKILL.md` | 依 AC 建立測試與跑測試；以 `qa-workflow`／支援的技能選擇器觸發 | 檔案已建立；觸發待人工驗證 |
| Skill | `.github/skills/scaffold-feature/SKILL.md` | 依本專案分層新增功能骨架；以 `scaffold-feature` 觸發 | 同上 |
| Skill | `.github/skills/firestore-rules/SKILL.md` | 修改 Firestore Rules 並搭配 Emulator 測試；以 `firestore-rules` 觸發 | 同上 |
| Skill | `.github/skills/pr-preflight/SKILL.md` | PR 前檢查 AC、CI、review 與安全項目；以 `pr-preflight` 觸發 | 同上 |
| Skill | `.github/skills/ac-evidence-map/SKILL.md` | 將 User Story／84 AC 對到程式、測試、執行結果及缺口；例：「列出 US-07 每條 AC 的測試與缺口」 | 檔案存在；Skill runtime 待人工驗證 |
| Skill | `.github/skills/acceptance-reconcile/SKILL.md` | 對齊驗收報告、矩陣及互動 HTML，驗匯出與列印；例：「核對驗收手冊與 84 AC 狀態」 | 檔案存在；本輪人工作業遵照 SOP，但不能稱已觸發 Skill |
| Skill | `.github/skills/group-buy-journeys/SKILL.md` | 設計跨角色、截止、CSV 與持久性旅程；例：「規劃並驗證開團到團長結單的旅程」 | 檔案存在；runtime 待人工驗證；本輪 Emulator BLOCKED |
| Skill | `.github/skills/pr-four-gates/SKILL.md` | 核對 PR 四關及 GitHub Actions 真實結果；例：「檢查這個 PR 的四關審查證據」 | 檔案存在；目前沒有 PR／遠端 workflow run，未實際觸發 |
| Skill | `.github/skills/refactor-decision/SKILL.md` | 比較 R1–R4、近期重構提案、決策與前後證據；例：「依 12/14 評估做 R1–R4 前測」 | 檔案存在；歷史 12/14 Word 未找到，runtime 待人工驗證 |
| Skill | `.github/skills/product-validation-refactor/SKILL.md` | 預設只做 R3 商品／CSV 驗證前測；例：「先比較商品表單、CSV 與批次匯入的價格規則」 | 檔案存在；本輪前測已記錄，但 VS Code Skill runtime 未驗證 |

目前共 3 個 Custom Agents、10 個專案 Skills（原 4 個加本輪 6 個）。本機已檢查 Agents／Skills frontmatter 必要欄位、Skill 名稱與資料夾一致性、相對連結；格式檢查 0 項失敗。檔案存在或格式正確仍不代表 VS Code runtime 已載入。現場示範：開啟 repository，在 Agent／Skill 選單選取項目，輸入本表用途，確認產出與所列結果相符，再保留 session／輸出作為使用證據。無法選取時，確認 Copilot 版本、檔案目錄格式與 workspace 信任設定。

## 重構評估（提案，不是已執行重構）

1. **抽離訂單 transaction service**：集中送單、重試、價格快照、版本驗證；先建立跨頁流程 integration baseline，再由小組審查相容性。
2. **建立明確的資料 repository／DTO 層**：區分 Firestore 文件、domain 型別與 UI，逐步移除頁面對儲存細節的認知。
3. **公開鏡像更新改用穩定的 domain service**：集中管理 private/public group 狀態一致性並測試每個狀態轉換。
4. **CSV 大批匯入採分段／暫存流程**：先定義超過 Firestore batch 上限時的原子性與回復需求，避免直接擴張單一 transaction。
5. **導入可重現的 Emulator／E2E test harness**：提供專用測試資料 factory、唯一 run ID、嚴格 cleanup 與 CI emulator 版本鎖定。

是否進行以上架構變更須由小組及老師確認；本次沒有執行需觀摩的架構級重構，因此沒有虛構重構前後效能或測試比較。

## Demo 流程與口試問答

### Demo

1. 以專用測試帳號登入；展示團長建立草稿、未來截止時間驗證及商品規格。
2. 發布團購並複製公開連結；用無登入瀏覽器查看公開資料與商品。
3. 以測試團員下單，展示訂單號與管理連結；刷新同一頁後以相同提交 token 重試，確認不重複建立。
4. 用團長查看訂單、搜尋／統計、下載 CSV；展示公式字首輸入會被中和。
5. 結單並標記已向店家下單，展示確認對話框與公開進度同步。
6. 顯示本次實際測試報告、audit、CI workflow 與未完成欄位；若 Emulator／build 仍受 OS 426 阻塞，明確示範錯誤證據而不展示假成功。

Demo 只能使用專用測試帳號與唯一標記資料；刪除資料前需核對 owner 與 run ID。

### 老師可能提問

| 問題 | 建議回答 |
|---|---|
| 84 個 AC 都完成了嗎？ | 84 條已逐條整理為 Given-When-Then，但不是都已由自動測試或人工驗收。此報告把程式存在、測試撰寫與測試通過分開記錄。 |
| 為什麼沒有說全部測試通過？ | 本輪原目錄 17 個 unit、1 個 Playwright、lint、strict typecheck、production build 與 route smoke 通過；Rules／integration 因 Emulator／OneDrive 讀檔錯誤沒有執行案例。Playwright 只驗註冊欄位瀏覽器原生驗證，不是完整團購流程。上輪暫存副本的 8 個 Rules、4 個 integration 通過紀錄只列為歷史，不能替代本輪結果。 |
| 訂單重試如何避免重複？ | 使用同一提交 token 作冪等鍵；頁面重新整理時仍由 sessionStorage 保留 token，資料層沿用已存在的訂單。 |
| 截止時間只靠瀏覽器嗎？ | 否。資料層會驗證，Firestore Rules 以可信任的 `request.time` 作最後邊界。 |
| 公開頁怎麼避免洩露訂單？ | 公開鏡像只存團購公開資料，Rules 不允許一般訪客查詢私人訂單或 reservation；仍需實際 Emulator 測試證據補齊。 |
| 為什麼還有 npm audit 弱點？ | 可安全相容更新後，剩餘 advisories 的修補建議涉及重大版本；依授權沒有強制升級。Production audit 目前 0 項，全套 audit 仍有 15 項。 |
| Agent／Skill 確定可用嗎？ | 專案檔案已建立，但尚未在目前執行環境驗證 VS Code runtime 載入；需現場選取並保留執行證據。 |
| 有做架構重構嗎？ | 沒有執行需小組／老師觀摩的重大重構；完成的是針對已確認風險的局部修正，架構提案仍待決策。 |

## 尚待完成與人工操作

1. 對 `group-buy` 在檔案總管選「一律保留在此裝置上」，等待 `node_modules` 完成 hydration；或在 OneDrive 外重建 dependencies。
2. 對專案資料夾在檔案總管選「一律保留在此裝置上」並等待 `node_modules` hydration；之後只針對目前未有本輪結果的 Emulator Rules／integration 重跑，再更新 AC 狀態。其他本輪已通過的檢查不得因為歷史暫存副本結果而重複標記。
3. 由小組確認可否在允許範圍升級 `tar`、`uuid` 等相依套件；不得以 npm audit 0 作為必要條件而跳過相容性審查。
4. 在 VS Code 驗證 3 個 Agents 與 4 個 Skills 是否實際出現在選單，逐一觸發並保存輸出。
5. 提交後才可驗證遠端 Actions、branch protection 與 PR 四關；本次沒有 commit／push／PR。
6. 由小組／老師確認具名分工、貢獻度、重構觀摩及期末驗收簽核。

## 交叉複核

已依老師原始互動檢查表涵蓋的教材索引、環境、Prompt/Context、指令檔、Agent、Skill、User Story／Issue、Firestore 與角色權限、測試、需求審查、CI、PR 四關、重構、現場紀錄、Demo 及口試等章節逐項檢查；原教材與既有互動功能保留。使用者可編輯欄位、checkbox、HTML 另存、列印功能由原檔保留。外部檢查表的最新增補與工作樹其他證據以該 HTML 新增的「本次最新證據」章節為準。
