# 期末驗收 Demo 與口試指南

開啟 `group-buy` 專案。全程採隔離測試資料；現場畫面若有專屬訂單管理連結，報告和截圖應遮蔽。實際進度以 [最新版驗收紀錄](current-acceptance.md) 及 [84 條 AC 矩陣](acceptance-matrix.md) 為準。組員姓名、貢獻度及觀摩內容請由本人補寫。

## 現場操作環境

```powershell
npm.cmd ci
npm.cmd run verify:environment
npm.cmd run verify:group-buy
```

若要人工操作隔離網站，第一個終端機執行 `npx.cmd firebase emulators:start --project demo-group-buy --only auth,firestore,storage`，第二個終端機設定下列測試環境後啟動 Next.js。結束時分別以 Ctrl+C 停止這兩個自己啟動的終端機服務。

```powershell
$env:NEXT_PUBLIC_GROUP_BUY_EMULATOR='1'
$env:NEXT_PUBLIC_FIREBASE_PROJECT_ID='demo-group-buy'
$env:NEXT_PUBLIC_FIREBASE_API_KEY='playwright-emulator-key'
$env:NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN='localhost'
$env:NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET='demo-group-buy.appspot.com'
$env:NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID='0'
$env:NEXT_PUBLIC_FIREBASE_APP_ID='1:0:web:playwright'
npm.cmd run dev -- --hostname 127.0.0.1 --port 3100
```

開啟 `http://127.0.0.1:3100`。使用自行註冊的 `@example.test` 合成帳號，另一個無痕視窗代表團員。下列每項有備用證據可在現場展示；仍未驗證的項目應明確說明。

## 30 步驟口試流程

| 步驟 | 實際操作、檔案或指令 | 預期結果與講稿 | 老師追問與答法／備用證據 |
|---|---|---|---|
| 1 系統介紹 | 首頁 `/` | 「團購好朋友讓團長開團、收單、統計與通知進度，團員透過分享連結免登入購買。」 | 為什麼免登入？降低團員操作門檻；管理連結是專屬憑證。見 US-07。 |
| 2 開發環境 | `node --version`、`java -version`、`npm.cmd run verify:environment` | 「Next.js App Router、TypeScript strict、Firebase Enterprise Firestore；驗收採本機 Emulator。」 | 為什麼要 Java？Firestore Emulator 需要 JVM；健康檢查會檢查端口與依賴。 |
| 3 分工 | 開原檢核表第 02 頁，由每位組員填實際分工 | 「每位組員展示自己的 Issue、程式及測試證據。」 | 誰負責？由組員本人說明；總和 100%，不可代填未提供資料。 |
| 4 GitHub Repository | [Ai Repository](https://github.com/louis4843894/Ai)、`git status --short --branch`、`git log -5 --oneline` | 「從指定功能分支追蹤改善紀錄。」 | 為何使用 feature branch？讓審查在合併前進行；以最新真實遠端狀態為準。 |
| 5 User Story | `docs/acceptance-matrix.md` 的 US-01～US-13 | 「角色、操作與預期結果皆來自 v1.1。」 | 某功能對應什麼？用故事與 AC 複合 ID 對照。 |
| 6 AC | `npm.cmd run verify:ac` | 「共 84 條 Given-When-Then，完整驗收與部分覆蓋分開計算。」 | 為何成功率非測試通過數？一條 AC 可能需要多個測試。 |
| 7 Instruction Files | `AGENTS.md`、`.github/copilot-instructions.md` | 「共同規定資料權限、測試隔離、strict 型別及真實證據。」 | 如何防止憑證外洩？不讀取或提交環境秘密，Rules 端檢查。 |
| 8 Agents | `.github/agents/`，在 VS Code Chat 選擇 reviewer | 「需求、測試、架構三種責任緒。」 | 是否真的觸發？出示選單及 session；SOP 手動執行與 runtime 證據分列。 |
| 9 Skills | `npm.cmd run verify:agents`，選 `.github/skills/` | 「技能把反覆驗收步驟標準化並呼叫真實測試指令。」 | 如何知道可執行？靜態檢查與各實際命令結果。 |
| 10 建立團購 | 註冊團長 → 建立團購 → 填名稱、說明、未來截止、取貨、聯絡 → 儲存 → 更新頁面 | 「草稿只有自己的團長能看到。」 | 可直接讀草稿嗎？US-02 Rules 與 E2E 的拒絕存取證據。 |
| 11 商品管理 | 新增商品紅茶／大杯／80 → 儲存 → 編輯改 90 | 「價格必須非負安全整數，發布後鎖定商品。」 | 為什麼規格要一致？R3 共用純驗證函式。 |
| 12 CSV 匯入 | 下載範本 → 先上傳空白價格，再上傳正確 CSV → 確認 | 「錯誤有列號、欄位及原因；預覽階段還沒有寫資料。」 | 原子性？Integration 的有效批次與失敗回滾。US-13。 |
| 13 發布 | 發布 → 複製團購連結 → 無痕視窗開啟 | 「私有團購與公開鏡像同步，公開頁只顯示必要資料。」 | 截止可修改嗎？發布後 Rules 限制欄位。US-04。 |
| 14 團員下單 | 選紅茶兩次 → 數量 2 → 輸入合成姓名及 Email → 送出 | 「90 元乘以 2 等於 180；送單由交易重讀價格。」 | 能改封包中的價格嗎？Integration 拒絕偽造單價及數量。US-06/07。 |
| 15 管理連結 | 成功頁開啟專屬連結 → 修改數量 3 → 重載 | 「持有連結即可管理該筆訂單，請勿轉傳。」 | 其他人可以列出所有訂單嗎？Rules 拒絕訪客 list；有效 bearer 的語意與身分登入不同。US-07/08。 |
| 16 管理訂單 | 團長重載 → 搜尋團員 → 點查看聯絡資料與明細 → 篩選狀態 | 「修改後團長與團員均顯示 270 元。」 | 取消後呢？保留紀錄但排除有效採購總額。US-09。 |
| 17 訂單 CSV | 匯出採購彙整及訂單明細 | 「商品、規格、數量、單價及金額與頁面相符；公式字首會轉義。」 | 是否含管理 Token？匯出函式的固定欄位與檔案內容可確認。US-11。 |
| 18 結單與進度 | 提前結單 → 確認 → 填預計到貨、說明 → 向店家下單 → 更新進度 | 「截止後團員僅能檢視，兩端同步進度。」 | 取消確認是否不結單？E2E 有取消／接受對話框。US-10/12。 |
| 19 Firebase 驗證 | Emulator UI `http://127.0.0.1:4000`（若 CLI 顯示啟用）或 Rules 測試 | 「用獨立 demo project 的資料核對，正式資料不參與。」 | 可信任的截止時間在哪？Rules 使用 `request.time`。 |
| 20 Unit Tests | `npm.cmd run test:unit` | 「檢查整數價格、購物車、CSV、時區及輸入正規化。」 | 有邊界嗎？0、負數、小數、safe integer。 |
| 21 Rules Tests | `npx.cmd firebase emulators:exec --project demo-group-buy --only firestore,storage "npm run test:rules"`（先停止既有 emulator） | 「檢查 owner、發布鎖定、狀態轉換及草稿圖片的權限。」 | 為何需要 Rules？介面隱藏不能代替伺服器權限。 |
| 22 Integration Tests | 同上，把命令改成 `npm run test:integration` | 「原子性、搶訂單編號、錯誤回滾與版本衝突都有資料斷言。」 | 先失敗再修復的例子？商品規格建立的 `existsAfter`。 |
| 23 Playwright E2E | `npm.cmd run verify:group-buy`（先停止人工測試服務） | 「兩個獨立 Context 走完整團購流程，並驗登入。」 | 如何證明是真資料流？隔離 Auth/Firestore/Storage，刷新重新讀取。 |
| 24 GitHub Actions | GitHub Actions／PR Checks 或 `gh run list --workflow CI` | 「以指定 commit 的實際 job 與測試摘要為準。」 | 遠端若未開始？顯示實際狀態，不用本機結果冒充 CI。 |
| 25 PR Review 四關 | `.github/pull_request_template.md` | 「依需求、測試對齊、真實執行、合併裁決逐關審查。」 | 同儕活動？依本次課程安排跳過；真人 merge 仍待確認。 |
| 26 Technical Debt | `docs/refactor-decision.md` | 「重複驗證、功能集中及規格分散會增加後續修改成本。」 | 如何排優先？R3→R4→R2→R1，依已取得證據採小步處理。 |
| 27 Cognitive Debt | 開 `ARCHITECTURE.md` 和 AC 矩陣 | 「讓接手者能從需求找到程式與測試，減少只靠個人記憶的知識。」 | 如何改善？版本管理規格與 SOP。R4。 |
| 28 重構 | `git show 2892f88 --stat` | 「商品/規格名稱及非負整數價格共用純函式，交易留在資料層。」 | 是否改 API？相同輸入、錯誤語意與資料模型維持；測試比較。 |
| 29 前後證據 | `git show 488a50c --stat`、`npm.cmd run verify:refactor` | 「前測含 26 案例；後續新增純驗證測試，且修 bug 另行提交。」 | 是否證明每一條路徑所有輸入？部分前測不足，完整行為的結論以實證範圍為準。 |
| 30 最終檢核表 | 開工作區 `期末驗收_互動檢查表.html` | 「手動勾選只代表核對進度；實際 AC 通過率從矩陣計算。」 | 可以打勾代表測試通過嗎？不可；待人工欄位與測試結果各自留證。 |

## 現場 Agent／Skill 驗收

在 VS Code 開啟完整 Git repository，進入 Chat Agent 選單並確認名稱與路徑。輸入下表提示詞。保存名稱顯示、提示詞、實際執行結果與 commit 的畫面，避免截入敏感資料。靜態驗證指令 `npm.cmd run verify:agents` 只能確認檔案與必要欄位。

| 名稱 | 可直接貼上的提示詞 | 預期輸出與成功判準 |
|---|---|---|
| requirements-reviewer | 逐條核對 US-07 的 Given-When-Then 和目前測試斷言，列出缺口。 | 對應 AC 與實際檔案，不推測通過。 |
| qa-reviewer | 審查訂單修改、取消與截止測試，執行隔離測試並讀取結果。 | 真實測試名稱、斷言、案例數與退出碼。 |
| architecture-reviewer | 檢查 R1～R4 目前責任邊界及已執行的 R3 重構。 | 標記真實變更、未處理項目與理由。 |
| qa-workflow | 使用測試流程核對 CSV 邊界與匯入資料。 | 執行 unit／Emulator 並提供真實結果。 |
| scaffold-feature | 依既有架構規劃 US-13 的測試改善；先讀現有功能，不重複建立。 | 正確的路徑、型別與驗收條件。 |
| firestore-rules | 核對團員不得列出私人訂單、驗證失敗不寫入。 | Rules／Integration 證據與錯誤原因。 |
| pr-preflight | 核對功能分支的 PR 前檢查與尚缺的證據。 | status、diff、測試與敏感檔案檢查。 |
| ac-evidence-map | 執行 verify:ac，找出 US-08 未完整覆蓋的 Then。 | 84 條 ID 一致、狀態統計正確、缺驗細節。 |
| group-buy-journeys | 執行 verify:group-buy，核對跨角色、CSV 與訂單一致性。 | 三組真正測試結果及失敗時診斷。 |
| pr-four-gates | 依老師四關審查目前 PR 或分支；附遠端 Run 證據。 | 四關各項實際狀態與人工合併待確認。 |
| refactor-decision | 讀取 R1～R4 決策，核對老師已確認的範圍及前後提交。 | 正確的決策、未採用理由。 |
| product-validation-refactor | 執行 verify:refactor，比對 488a50c 與 2892f88 的商品驗證差異。 | 前後案例、原子性與錯誤格式，避免混入 bug fix。 |
| acceptance-reconcile | 核對驗收矩陣、最新文件與 HTML 勾選資料。 | 數字一致、下載重開、紙本保留備註。 |
| firebase-emulator-health | 執行 verify:environment，確認依賴、Java、端口與隔離設定。 | 每個健康條件及實際測試退出碼。 |
| acceptance-demo | 依 demo-guide.md 演練 US-02 至 US-13，若有缺漏列出證據。 | 可操作指令、講稿與實際結果。 |
