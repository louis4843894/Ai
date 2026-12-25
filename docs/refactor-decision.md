# 重構前測與決策紀錄

## 2026-12-26 執行與核對

老師已確認 R1–R4 的原評估範圍，依使用者提供資訊記錄。具名負責人、確認日期與評語、實際觀摩者與結果由參與者填寫。PR 課堂同儕檢核依指示跳過。

| 項目 | 原因與決策 | 前後版本與證據 | 回復方式與剩餘風險 |
|---|---|---|---|
| R3 商品驗證 | 手動、CSV 預覽、CSV 批次寫入共用名稱、規格重複與安全整數規則。各自保留列號、格式或草稿與原子交易檢查。 | `488a50c` 是真正前測，9 個 CSV 新情境、26 個單元案例。重構提交 `2892f88`。本輪重新比對 Git 歷史並驗證新版。 | 舊版缺手動與批次交易的完整前測。若需回復，共用規則與呼叫端應一起回復並重跑測試。 |
| R4 需求追溯 | 對照 DOCX、版本內正文、84 AC 矩陣與遠端 Issues。產生可反覆使用的 13 份 Issue 草稿，內含逐條 GWT、實作與驗證。 | 2026-12-26 讀取原 DOCX，84 條 AC 的文字及順序與 Markdown 一致。GitHub #1–#13 均開啟且收錄相同原文。 | 可用 Git 與 Issue 編輯歷史回復。核對 `verify:ac`、`node scripts/generate-issue-drafts.mjs` 與外部 HTML。 |
| R2 資料模組 | 將團購、商品、訂單及 Firestore 讀取轉換拆成四個模組。維持既有公開入口，以免同時改動所有呼叫端。 | `081b29f` → `c4ea055`。TypeScript 語法樹比對 42 個函式與型別宣告、28 個公開匯出。群組依賴商品與共用層，商品和訂單各自依賴共用層，無循環。 | 若資料模組導致回歸，可回復拆分，並將後續圖片驗證重套至原檔。重跑 Rules、整合與 E2E，再核對訂單競態、版本重試、CSV 原子性和鏡像。 |
| R1 管理頁 | 把團購資訊、商品編輯與清單、CSV、訂單區塊移到同路由元件。頁面協調資料讀取、表單狀態和寫入流程，初次載入與寫入後刷新共用入口。 | `c4ea055` → `3eebbf3`，`2cc1a52` 修正首次回歸發現的兩段繁中文字串。 | 若需回復 R1，合併考慮後續文字修復。回歸核對草稿狀態、表單保存、商品、CSV、訂單搜尋與匯出、結單及進度。 |

完整回歸和環境見 [驗收報告](current-acceptance.md)。模組依賴見 [架構圖](../ARCHITECTURE.md#folder-structure-and-responsibilities)。

## 2026-12-25 決策與歷史證據

老師已確認重構（依使用者提供資訊）。本輪實際優先完成 R3、R4；R2、R1 暫緩，因兩者涉及交易、Storage、公開鏡像及 UI 狀態的更大範圍。原始 Word、具名負責人、實際觀摩日期與結果、老師確認日期與評語尚未提供，人工欄位保留空白。

| 項目 | 本輪決策及證據 |
|---|---|
| R3 | 前次基準 `b71772d`；9 個新增 CSV 前測 `488a50c`（26/26），實際重構 `2892f88`（27/27，新增 helper 案例）；R3-only 回歸 24/24；實際手動新增、修改及批次匯入的後測由 `tests/e2e/group-buy-lifecycle.spec.ts` 執行通過。前測時 Emulator 尚未修復，不能宣稱完整三路前後等價。 |
| R4 | `docs/acceptance-matrix.md`、`docs/user-story-v1.1.md` 已版本管理 13 US／84 AC；81 條完整驗收、3 部分、0 無覆蓋，使用 `npm run verify:ac` 核對。遠端 Issues #1–#13 已逐項鏈結、Draft PR #14 與遠端 CI 成功。 |
| R2 | 暫緩整體資料模組拆分；目前保留公開鏡像、權限、Transaction、Storage 與資料存取責任，先以新 E2E 建立可重播基準。 |
| R1 | 暫緩整體管理頁拆分；目前保留草稿、商品、CSV、訂單、狀態與載入相依關係，後續優先抽可獨立驗證的展示元件。 |

### R3 實際共用規則比較

| 規則 | 手動新增 | CSV 解析 | 批次匯入 | 正確規格／一致性 |
|---|---|---|---|---|
| 名稱及規格 | `isValidProductLabel`、`areProductVariantsValid` | `isValidProductLabel` | 同手動 | trim 後非空白；共用 |
| 重複規格 | `productLabelKey`（在共用檢查中） | `productLabelKey`，同商品分組 | 同手動 | trim 後不區分大小寫；共用 |
| 價格 | `isValidPrice`（在共用檢查中） | 十進位字串格式之後 `isValidPrice` | 同手動 | 非負安全整數；共用數值規則，保留 CSV 字串轉型與列號 |
| 權限、狀態與衝突 | Transaction 與原始查詢 | 預覽及列錯誤 | Transaction、原子性和衝突檢查 | 原責任邊界保持 |

### 前後實際檢查

| 檢查 | 前版結果 | 後版結果 | 證據 |
|---|---|---|---|
| CSV/domain 同一輸入前測 | 26/26（488a50c） | 27/27（新增一個純 helper 案例） | Unit runner |
| Lint/TypeScript | 前次成功紀錄 | 本輪 exit 0 | 最新驗收報告 |
| Rules/Integration | R3 前測時原目錄阻擋 | 本輪 13/13（含 Storage）、14/14 | Emulator 實際驗證 |
| Playwright | 前次 1/1，僅原生註冊欄位 | 本輪 5/5，含雙角色資料流及 Google Auth Emulator | `tests/e2e/` |
| Build/Smoke | 前次成功紀錄 | 本輪 build exit 0、4 路由 HTTP 200 | Production runner |

本輪修復商品原子建立及免登入訂單更新時發現的功能缺陷，分別提交 `e8f2f21`、`42a9ead`；重構不將這些功能修復混為同一項成果。詳細結果、尚缺的驗證及 PR 審查見 [本輪驗收報告](current-acceptance.md)。

| 輪次 | 盤點與實際執行日期 | 負責人 | 觀摩決策 | 老師確認 | 對應提交及 PR |
|---|---|---|---|---|---|
| 本輪 R3/R4 | 2026-12-25 |  |  | 老師已確認重構（依使用者提供資訊） | `488a50c`、`2892f88`、[Draft PR #14](https://github.com/louis4843894/Ai/pull/14) |

老師確認日期與評語：

觀摩組別、輪次、日期與紀錄：

## 早期基準的判讀範圍

12/14 原始《程式碼重構評估》Word 檔在目前可讀取的工作目錄與已提供附件中沒有找到。R1–R4 歷史基準只依使用者提供的前次摘要及 [原評估對照](../.github/skills/refactor-decision/references/原評估對照.md) 整理，不宣稱直接讀過原 Word。原基準列出的行數只作歷史定位線索，本文件以目前工作樹重新觀察的程式責任為準。

本輪是前測與文件追溯，不是架構重構。沒有取得小組與老師的重構核准，也沒有執行 R1、R2 或抽取共用驗證層。

## R1–R4 對照

| 原項目 | 本輪現況與佐證 | 執行／驗證 | 決策 |
|---|---|---|---|
| R1 God Component | [app/groups/[groupId]/page.tsx](../app/groups/%5BgroupId%5D/page.tsx) 的 `GroupManagementContent` 集中處理團購載入、草稿欄位、商品表單、商品圖片、訂單清單、搜尋／篩選及 CSV 匯出。檔案約 702 行，函式自第 75 行起；責任邊界偏多，狀態與事件彼此相依。 | 本輪沒有拆元件。既有 lint、strict typecheck、E2E、build 成功，但它們不是重構前後比較。沒有完整管理頁 E2E 基準。 | **PENDING REVIEW**：需小組／老師核准範圍與至少兩輪觀摩；若核准，先拆單一展示／表單邊界，保持 props、互動、錯誤及行動版行為。 |
| R2 God Module | [lib/group-buy-data.ts](../lib/group-buy-data.ts) 超過 1,000 行，涵蓋群組、商品、圖片 Storage、CSV 批次匯入、訂單交易、取消及彙整資料讀取。`saveProduct`、`importDraftProducts`、`submitOrder`、`updateMemberOrder` 等交易及授權前置條件集中於此。 | 本輪沒有搬移資料存取或改 API。Rules／integration Emulator 本輪被 OneDrive 依賴讀取錯誤阻擋，因此缺可用的模組拆分前測。 | **PENDING REVIEW**：先畫出群組／商品／訂單資料邊界與依賴，再由小組核准；拆分時需維持交易、權限、Storage、錯誤與原子性。 |
| R3 商品驗證分散 | [lib/csv-import.ts](../lib/csv-import.ts) 的 `parseProductCsv` 驗證文字格式、列號與重複規格；[lib/group-buy-data.ts](../lib/group-buy-data.ts) 的 `saveProduct` 與 `importDraftProducts` 分別驗證寫入資料、草稿所有權／狀態、衝突及交易；[lib/group-buy-domain.ts](../lib/group-buy-domain.ts) 已有 `isValidPrice`，但三條路徑未共用。 | 已新增 `isValidPrice` 整數邊界單元測試與 CSV 價格邊界測試。測試首次發現空白 CSV 價格會被 `Number("")` 轉成 0，雖然同列已有錯誤仍會出現在預覽商品中；已在 parser 遇到非數字格式時提早結束該列，17/17 單元測試通過。沒有重構共用驗證器；資料寫入路徑和真正匯入 UI 仍未在 Emulator／E2E 執行。 | **前測完成；共用驗證器仍 PENDING REVIEW**。修復的是已確認的 CSV 無效預覽缺陷，不代表三路驗證已重構或端到端驗收。 |
| R4 規格追溯 | [docs/acceptance-matrix.md](./acceptance-matrix.md) 有 84 條 GWT 及本輪六狀態／覆蓋分類；[docs/acceptance-report.md](./acceptance-report.md)、[README.md](../README.md)、[ARCHITECTURE.md](../ARCHITECTURE.md)、[AGENTS.md](../AGENTS.md) 及專案專用 Copilot 指示／Agents／Skills 提供交叉連結。 | 本輪確認原工作樹目前 13 US、84 AC。GitHub 目前只有 main 分支；本機功能分支尚未 push，PR 清單為空，遠端 Actions 未建立 workflow／無執行。GitHub Issues 只查到 US-01 #1 與 US-02 #2；其餘 User Story 尚無遠端 Issue 證據。新建的 `.github/` 與 `docs/` 檔案目前為未追蹤，README／ARCHITECTURE／AGENTS 為本地修改，尚未提交。 | **本機文件追溯已補；遠端追蹤 PENDING**：不能把檔案存在稱為已提交或遠端可讀。建立／連結其餘 Issues、提交或 PR 均須另行授權。 |

## R3 規則差異與前測結果

| 檢查面向 | CSV 解析 `parseProductCsv` | 手動商品 `saveProduct` | 批次寫入 `importDraftProducts` | 結論 |
|---|---|---|---|---|
| 名稱 | trim；空白名稱列出 row／field／reason；相同字串商品合併 | trim；拒絕空白；商品名稱以不區分大小寫方式檢查衝突 | trim；拒絕空白與本批重複名稱；與既有商品不區分大小寫檢查衝突 | 輸入格式不同屬刻意差異；CSV 預覽未先檢出大小寫不同的同名商品，可能延後到確認階段才報衝突，待需求確認。 |
| 規格名稱 | trim；同商品內不區分大小寫檢查重複 | trim；不區分大小寫檢查重複 | trim；不區分大小寫檢查本批重複 | 規則大致一致，但沒有對三條真實資料路徑做本輪整合對照。 |
| 售價 | 只接受非負十進位數字字串及 JavaScript safe integer；`0`、前導零可用 | 接收 number；要求 `Number.isSafeInteger` 且 `>= 0` | 接收 number；要求 `Number.isSafeInteger` 且 `>= 0` | 數值規則一致，文字表示因 CSV 格式而不同。`isValidPrice` 尚未被三路共用。 |
| 錯誤與寫入 | 回傳預覽錯誤；解析階段不寫入 | 以錯誤中止表單保存；確認團購 owner／draft 後 transaction 寫入 | 先檢查資料與既有名稱，再在 transaction 重查 owner／draft 並原子寫入 | 權限、狀態、衝突、交易與原子性不能併入純價格 helper。 |

### 本輪新增測試與修復

- `lib/group-buy-domain.test.ts`：涵蓋價格 0、正整數、`Number.MAX_SAFE_INTEGER`、負數、小數、超出 safe integer、NaN 與 Infinity；購物車同規格合併改為完整物件斷言。
- `lib/csv-import.test.ts`：CSV 售價涵蓋 0、safe integer 上限、負數、小數、超出上限及空字串；每個無效值都斷言欄位錯誤且不產生預覽商品。
- 修復前，空字串價格經 `Number("")` 轉成 0；修復後，格式不符的列先記錄錯誤並停止加入商品。此變更不改驗收規則、不放寬匯入交易。
- 驗證結果：`npm run test:unit` 3 檔／17 案例通過；`npm run lint`、`npm run typecheck` 通過。Rules／integration／手動商品 UI／CSV 匯入 UI 沒有在本輪成功執行，故三條資料路徑的等價性尚未證實。

## R4 規格與遠端追溯缺口

| 層級 | 已有證據 | 缺口 |
|---|---|---|
| 原始需求 | OneDrive User Story v1.1：13 個 US、84 個 AC | 原始 DOCX 在 repo 外；提交者仍需確認最終版文件及連結可用。 |
| AC／GWT | 84 條情境在 acceptance matrix；本輪狀態回算 PASS 0、BLOCKED 8、NOT RUN 76 | 不是每條都有完整自動化；目前自動化完整 0、部分 23、無 61。 |
| GitHub Issues | #1、#2 為 OPEN，對應 US-01、US-02 | US-03～US-13 尚未找到 Issue；不得假設 Word 內編號等於遠端 Issue 存在。 |
| 本機檔案 | Agents／Skills、Instructions、CI、矩陣與報告存在於本機工作樹 | 多數為未追蹤或未提交，遠端尚不可見；runtime 是否載入也尚待 VS Code 現場確認。 |
| PR／CI | 本機 PR template／workflow 定義四關與檢查 | 遠端只有 `main` 分支；此 feature branch 未 push；沒有此分支 PR；GitHub Actions 尚無 workflow／run 結果。 |

## 待決策的架構級提案（沒有執行）

| 提案 | 對應項目 | 建議邊界 | 前後驗證最低要求 |
|---|---|---|---|
| 拆分團購管理頁 | R1 | 先抽單一產品表單或訂單摘要展示元件，不移動資料權限 | 拆分前後驗證載入、編輯、取消、圖片錯誤、空狀態及手機版；先有可重播的 Playwright flow。 |
| 依領域拆資料存取模組 | R2 | 由商品／匯入、群組、訂單建立明確模組；共用 transaction helper 僅在證明必要後抽取 | Emulator Rules／integration 前測，含所有權、截止、原子性、retry、stale version 與 failure rollback。 |
| 建立商品驗證純 domain 邊界 | R3 | 只共用名稱／規格／價格純驗證；CSV 列號與文字轉換、Firestore 狀態／權限／交易留在原呼叫端 | 同一資料表先跑三路 before／after，CSV preview 與零寫入、手動保存、批次原子性均需驗證。 |
| 統一公開鏡像狀態轉換 | R2 關聯 | 集中 publish／close／ordered 的 private/public 狀態協調；避免跨越未驗證的 Firestore edition/API 假設 | 各狀態交易、截止競態、公開資料不含私人欄位，以及失敗時雙文件一致性測試。 |
| 定義超量 CSV 匯入流程及測試 harness | R2／R3 關聯 | 先決定超過單一 transaction 文件上限時的原子性，再選 staging／分批策略；另設 emulator-only 測試資料 factory | 唯一 run ID、專用測試資料、owner/run ID 雙重 cleanup 防護、重複／並行／失敗 recovery 測試。 |

每一項都需要小組與老師決策；尚未核准，不把提案寫成已完成重構。提交、push、PR、merge、部署與正式資料操作均不在本輪執行範圍。
