# 期末驗收 Demo 與口試指南

開啟 `group-buy` 專案。全程採隔離測試資料；現場畫面若有專屬訂單管理連結，報告和截圖應遮蔽。實際進度以 [最新版驗收紀錄](current-acceptance.md) 及 [84 條 AC 矩陣](acceptance-matrix.md) 為準。組員姓名、貢獻度及觀摩內容請由本人補寫。

## 現場操作環境

```powershell
npm.cmd ci
npm.cmd run verify:environment
npm.cmd run verify:group-buy
```

手動呼叫 Firebase CLI 前先以 `java -version` 確認目前終端機使用 Java 25 或以上。Windows 的自動驗收指令也會尋找 VS Code 隨附的 Java 25。若要人工操作隔離網站，第一個終端機執行 `npx.cmd firebase emulators:start --project demo-group-buy --only auth,firestore,storage`，第二個終端機設定下列測試環境後啟動 Next.js。結束時分別以 Ctrl+C 停止這兩個自己啟動的終端機服務。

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

展示正式網站前先執行 `npm.cmd run verify:firebase-live`。出現 TODO 時請改用上述模擬器展示，並依 [正式 Firebase 現況](manual-acceptance.md#正式-firebase-現況) 處理。測試指令請在 PowerShell 執行。Git Bash 若以小寫 `c:` 啟動，Vitest 會找不到測試。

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
| 11 商品與圖片 | 團長新增紅茶／大杯／80，選空白或不支援圖片展示拒絕，換成正常照片後儲存，再編輯改 90 | 「圖片失敗時表單會保留。照片會先縮小，再和商品一起存進資料庫。」 | 為什麼不用 Storage？它的權限規則查不到自訂名稱的資料庫。見 US-03 AC01、AC05、AC06。 |
| 12 CSV 匯入 | 下載範本 → 先上傳空白價格，再上傳正確 CSV → 確認 | 「錯誤有列號、欄位及原因；預覽階段還沒有寫資料。」 | 原子性？Integration 的有效批次與失敗回滾。US-13。 |
| 13 發布 | 發布 → 複製團購連結 → 無痕視窗開啟 | 「私有團購與公開鏡像同步，公開頁只顯示必要資料。」 | 截止可修改嗎？發布後 Rules 限制欄位。US-04。 |
| 14 團員下單 | 選紅茶兩次 → 數量 2 → 輸入合成姓名及 Email → 送出 | 「90 元乘以 2 等於 180；送單由交易重讀價格。」 | 能改封包中的價格嗎？Integration 拒絕偽造單價及數量。US-06/07。 |
| 15 管理連結 | 成功頁開啟專屬連結 → 修改數量 3 → 重載 | 「持有連結即可管理該筆訂單，請勿轉傳。」 | 其他人可以列出所有訂單嗎？Rules 拒絕訪客 list；有效 bearer 的語意與身分登入不同。US-07/08。 |
| 16 管理訂單 | 團長重載 → 搜尋團員 → 點查看聯絡資料與明細 → 篩選狀態 | 「修改後團長與團員均顯示 270 元。」 | 取消後呢？保留紀錄但排除有效採購總額。截止前，團長也能取消數量異常或重複的訂單。US-09。 |
| 17 訂單 CSV | 匯出採購彙整及訂單明細 | 「商品、規格、數量、單價及金額與頁面相符；公式字首會轉義。」 | 是否含管理 Token？匯出函式的固定欄位與檔案內容可確認。US-11。 |
| 18 結單與進度 | 提前結單 → 確認 → 填預計到貨、說明 → 向店家下單 → 更新進度 | 「截止後團員僅能檢視，兩端同步進度。」 | 取消確認是否不結單？E2E 有取消／接受對話框。US-10/12。 |
| 19 Firebase 驗證 | Emulator UI `http://127.0.0.1:4000`（若 CLI 顯示啟用）或 Rules 測試 | 「用獨立 demo project 的資料核對，正式資料不參與。」 | 可信任的截止時間在哪？Rules 使用 `request.time`。 |
| 20 Unit Tests | `npm.cmd run test:unit` | 「檢查整數價格、購物車、CSV、時區及輸入正規化。」 | 有邊界嗎？售價 0 到 9,999,999 元、數量 1 到 9,999 份，另有負數與小數。 |
| 21 Rules Tests | `npx.cmd firebase emulators:exec --project demo-group-buy --only firestore,storage "npm run test:rules"`（先停止既有 emulator） | 「檢查 owner、發布鎖定、狀態轉換及商品圖片的權限。」 | 為何需要 Rules？介面隱藏不能代替伺服器權限。 |
| 22 Integration Tests | 同上，把命令改成 `npm run test:integration` | 「原子性、搶訂單編號、錯誤回滾與版本衝突都有資料斷言。」 | 先失敗再修復的例子？商品規格建立的 `existsAfter`。 |
| 23 Playwright E2E | `npm.cmd run verify:group-buy`（先停止人工測試服務） | 「兩個獨立 Context 走完整團購流程，並驗登入。」 | 如何證明是真資料流？隔離 Auth/Firestore，刷新重新讀取。 |
| 24 GitHub Actions | GitHub Actions／PR Checks 或 `gh run list --workflow CI` | 「以指定 commit 的實際 job 與測試摘要為準。」 | 遠端若未開始？顯示實際狀態，不用本機結果冒充 CI。 |
| 25 PR Review 四關 | `.github/pull_request_template.md` | 「依需求、測試對齊、真實執行、合併裁決逐關審查。」 | 同儕活動？課堂活動依安排跳過。組員在 PR 提出三點意見，都已處理；由專案負責人決定合併，組員沒有重新審查。 |
| 26 Technical Debt | `docs/refactor-decision.md` | 「重複驗證、功能集中及規格分散會增加後續修改成本。」 | 如何排優先？R3→R4→R2→R1，依已取得證據採小步處理。 |
| 27 Cognitive Debt | 開 `ARCHITECTURE.md` 和 AC 矩陣 | 「讓接手者能從需求找到程式與測試，減少只靠個人記憶的知識。」 | 如何改善？版本管理規格與 SOP。R4。 |
| 28 重構 | 開架構圖及 `git show 2892f88 e1da447 f43e77c --stat` | 「商品驗證先共用，同一個資料入口拆出四個模組，管理頁再拆表單與訂單元件。」 | 是否改 API？保留公開入口及交易函式內容，介面由相同瀏覽器案例回歸。 |
| 29 前後證據 | `git show 488a50c --stat`、`npm.cmd run verify:r3-history` | 「把兩版程式放到同一套模擬規則，實跑三條商品路徑，最後商品與錯誤都一致。」 | 比較範圍有哪些？這組有效及無效資料已驗，原始瀏覽器與歷史規則的所有組合仍未重現。 |
| 30 最終檢核表 | 開工作區 `期末驗收_互動檢查表.html` | 「手動勾選只代表核對進度；實際 AC 通過率從矩陣計算。」 | 可以打勾代表測試通過嗎？不可；待人工欄位與測試結果各自留證。 |

## 現場 Agent／Skill 驗收

Windows 可執行 `node scripts/verify-vscode-discovery.mjs`。本次 VS Code 1.151.1 在獨立設定檔辨識 3 個 Agent、19 個 Skill。第 4、5 層由實際對話及輸出判定，2026-12-26 的結果見 [執行紀錄](review-evidence.md)。

在 VS Code 直接開啟 `group-buy` 資料夾，選 Copilot，避免讀到上層資料夾的同名設定。每一項都開新的對話，依序檢查以下五層。

1. **有檔案**　Agent 的路徑為 `.github/agents/名稱.agent.md`，Skill 的路徑為 `.github/skills/名稱/SKILL.md`。
2. **靜態檢查**　執行 `npm.cmd run verify:agents`，確認名稱、必要欄位、Agent 工具清單、專案路徑、npm 指令和下表提示詞一致。這個指令只涵蓋前兩層。
3. **編輯器辨識**　按 Ctrl+Shift+P 執行 `Chat: Open Customizations`，核對來源為本專案。前三項在 Agent 選單找名稱，其餘在聊天框輸入 `/` 找 Skill。找不到就記下項目、版本與錯誤，不推測執行結果。
4. **實際觸發**　選好 Agent 再貼提示詞。測試 Skill 時切回一般 Agent，貼完整的斜線指令，確認選到對應 Skill。檢查工具活動與讀取的檔案，記錄能證明使用該設定的畫面。只照文件手動跑指令時，記為「手動依 SOP」。
5. **輸出核對**　依右欄對照程式、實際指令與報告。需求和架構審查只能讀取及搜尋，QA 另可執行核准的本機測試。演練不修改程式、推送 GitHub、部署或存取正式資料。每次測試結束再開下一個模擬器。

每項可複製以下欄位填寫。缺乏直接證據的欄位保留「未驗」，截圖請先遮蔽帳號、憑證與完整管理連結。

```text
日期、VS Code 與 Copilot 版本、Git 提交：
名稱、來源路徑、提示詞：
檔案／靜態檢查／辨識／觸發／輸出：未驗／未驗／未驗／未驗／未驗
實際工具與結果、差異、去識別證據位置：
```

操作依據見 VS Code 的 [自訂 Agent 驗證方式](https://code.visualstudio.com/docs/agent-customization/custom-agents#_verify-your-custom-agent) 和 [Skill 呼叫及驗證方式](https://code.visualstudio.com/docs/agent-customization/agent-skills#_verify-a-skill)。

| 名稱 | 可直接貼上的提示詞 | 預期輸出與成功判準 |
|---|---|---|
| requirements-reviewer | 逐條核對 US-07 的 Given-When-Then 和目前測試斷言，列出缺口。 | 對應 AC 與實際檔案，不推測通過。 |
| qa-reviewer | 僅執行核准的隔離測試，審查訂單修改、取消與截止證據。 | 真實測試名稱、斷言、案例數與退出碼。 |
| architecture-reviewer | 檢查 R1～R4 的模組、Rules 與交易邊界。 | 標記實際變更、未處理項目與理由。 |
| qa-workflow | /qa-workflow 使用測試流程核對 CSV 邊界與匯入資料。 | 執行 unit／Emulator 並提供真實結果。 |
| scaffold-feature | /scaffold-feature 讀取現有功能，依既有架構規劃 US-13 的測試改善，不改檔案。 | 正確的路徑、型別與驗收條件。 |
| firestore-rules | /firestore-rules 檢查目前規則與案例，核對團員不得列出私人訂單、驗證失敗不寫入，不改規則。 | Rules／Integration 證據與錯誤原因。 |
| pr-preflight | /pr-preflight 核對功能分支的 PR 前檢查與尚缺的證據。 | status、diff、測試與敏感檔案檢查。 |
| ac-evidence-map | /ac-evidence-map 執行 verify:ac，列出 US-01 AC01 和 US-03 AC01 的證據，分開說明模擬器與正式網站的結果，不改狀態。 | 84 條 ID 一致、狀態統計正確、證據來源清楚。 |
| group-buy-journeys | /group-buy-journeys 執行 verify:group-buy，核對跨角色、CSV 與訂單一致性。 | 三組真正測試結果及失敗時診斷。 |
| pr-four-gates | /pr-four-gates 唯讀審查 PR #14 的四關，附遠端 Run 證據，不更新 GitHub。 | 四關各項的實際狀態與合併決定。 |
| refactor-decision | /refactor-decision 唯讀核對 R1～R4 的決策、老師已確認的範圍及前後提交。 | 正確的決策、未採用理由。 |
| product-validation-refactor | /product-validation-refactor 執行 verify:refactor 與 verify:r3-history，比對 488a50c 與 2892f88 的商品驗證差異。 | 前後案例、原子性與錯誤格式，避免混入 bug fix。 |
| acceptance-reconcile | /acceptance-reconcile 核對驗收矩陣、最新文件與 HTML 勾選資料，僅驗證，不覆寫原件。 | 數字一致、下載重開、PDF 保留備註。 |
| firebase-emulator-health | /firebase-emulator-health 執行 verify:environment，確認依賴、Java、連接埠與隔離設定，不重裝套件。 | 逐項說明環境檢查結果與退出碼。 |
| acceptance-demo | /acceptance-demo 依 demo-guide.md 演練 US-02 至 US-13，若有缺漏列出證據。 | 可操作指令、講稿與實際結果。 |
| firebase-config-review | /firebase-config-review 檢查 named database、Storage Rules、Auth 與 Emulator 設定差異。 | 設定表、官方文件限制與需人工確認項目。 |
| auth-flow-verification | /auth-flow-verification 驗證 Google popup、取消、登入持久性、登出及管理頁保護。 | 隔離測試結果與正式登入紀錄。 |
| image-upload-verification | /image-upload-verification 執行隔離測試，檢查圖片上傳、保存、替換、移除、失敗保留及公開讀取，不改檔案。 | 圖片規則、瀏覽器案例及正式網站的上傳紀錄。 |
| deadline-boundary-check | /deadline-boundary-check 核對截止前 1 毫秒、相等、後 1 毫秒與伺服器時間。 | 可重複 domain/Rules 證據與工具限制。 |
| dependency-health | /dependency-health 執行完整 audit，追蹤 tar 及其上游相依套件，不變更相依版本。 | 版本、Advisory、修補選項與剩餘風險。 |
| architecture-consistency | /architecture-consistency 核對 R1/R2 的資料流、匯入介面及交易邊界。 | 源碼、架構文件、模組關係和測試一致。 |
| agent-skill-validation | /agent-skill-validation 執行 verify:agents 並逐一盤點專案 Agents 與 Skills 的可用命令。 | 格式、連結、命令及 IDE runtime 狀態。 |

## 限時展示路線

| 時間 | 角色與操作 | 對應需求與預期結果 | 異常時備援 |
|---|---|---|---|
| 3 分鐘 | 0:00–0:30 團長介紹架構並登入；0:30–1:15 開啟已準備的草稿、展示商品與 CSV 預覽、發布；1:15–2:00 團員無痕視窗選購送單；2:00–2:40 團長查看訂單、金額及結單；2:40–3:00 查看 AC 矩陣和 CI | US-01–04、US-06–11、US-13；團員送單後兩端金額相符，結單禁止新增。 | 使用隔離測試紀錄展示已驗證行為，說明實際故障。 |
| 5 分鐘 | 0:00–0:45 說明架構及團長登入；0:45–2:00 建立草稿、商品、CSV 錯誤與成功；2:00–3:10 團員下單、管理連結及修改；3:10–4:15 團長查詢、匯出、結單與店家進度；4:15–5:00 展示測試、R1–R4、PR 四關 | US-01–13；草稿資料不公開、CSV 原子匯入、訂單持久、狀態同步。 | 開啟已準備的隔離草稿或測試摘要；正式網站尚未實測的步驟須如實說明。 |
| 10 分鐘 | 依上方 30 步驟，前 6 分鐘由團長及團員跑完整流程；第 7–8 分鐘展示權限、截止、交易測試；第 9 分鐘展示 GitHub、Instructions、Agents、Skills；第 10 分鐘展示重構與 AC 缺口 | 完整流程與 84 AC 判定、真實 CI、重構前後證據。 | 若服務暫時不可用，切至最新報告與本機測試證據，保留未執行狀態。 |

## 老師可能追問的 30 題

| 問題 | 建議回答 |
|---|---|
| 1. 為什麼選 Next.js？ | 它提供 React UI、路由及建置，適合以少量頁面管理團購。 |
| 2. 為什麼用 Firebase？ | Auth 提供登入，Firestore 保存資料和縮小後的圖片，Rules 可直接守住資料權限。 |
| 3. 系統架構如何設計？ | 頁面負責操作畫面，domain 處理業務計算，資料層與 Firebase 互動，Rules 決定允許的資料操作。 |
| 4. 團長與團員如何區分？ | 團長登入並擁有團購；團員可看公開頁、持專屬憑證管理訂單。 |
| 5. 管理連結的用途？ | 團員免註冊，憑不可猜測的專屬連結存取該訂單。 |
| 6. 如何避免重複送單？ | 同一次送單使用同一憑證重試，交易發現既有訂單便回傳原結果。 |
| 7. 如何處理同時送單？ | Firestore 交易協調讀寫，獨立 reservation 確保訂單編號唯一。 |
| 8. 怎麼防止金額錯誤？ | 交易重讀商品規格價格並重新計算，Rules 驗證價格快照及小計。 |
| 9. 為何不能只靠前端驗證？ | 使用者可能直接送資料請求，伺服器 Rules 必須獨立檢查。 |
| 10. 如何處理截止時間？ | 顯示依台灣時區，伺服器以 `request.time < deadline` 決定能否寫入。 |
| 11. CSV 錯誤會不會部分寫入？ | 預覽先驗證，確認時透過交易再次檢查並原子寫入。 |
| 12. Unit 測什麼？ | 單獨驗證價格、數量、時間、CSV 與純函式。 |
| 13. Integration 測什麼？ | 使用隔離 Firestore 驗證實際資料讀寫、原子性及回滾。 |
| 14. Rules 測什麼？ | 驗證允許的身份及資料操作，並確認違規請求遭拒。 |
| 15. E2E 測什麼？ | 啟動瀏覽器走真實團長、團員與隔離 Firebase 流程。 |
| 16. 測試數與 AC 數如何對應？ | 一個案例可驗多條需求，一條需求也可能需要數個案例，以矩陣追蹤。 |
| 17. 如何判定 AC 通過？ | 要有目前版本的斷言或人工觀察支持全部預期結果。 |
| 18. CI 執行哪些工作？ | 安裝 lockfile、環境檢查、lint、型別、各類測試、build、smoke 與 production audit。 |
| 19. PR 四關是什麼？ | 需求、測試品質、真實 CI、最終裁決。真人保留最後審查決定。 |
| 20. Instructions 是什麼？ | 專案共通的架構、程式、測試與安全指示。 |
| 21. Agent 與 Skill 差在哪？ | Agent 是特定審查角色；Skill 封裝某類可重複執行的流程。 |
| 22. 如何觸發 Skill？ | 在 Copilot Chat 提及對應名稱和任務，依指南驗證實際辨識及執行結果。 |
| 23. 如何驗證 AI 工具真的執行？ | 保存 IDE 辨識、觸發提示詞、輸出與實際命令證據。 |
| 24. 重構前的問題？ | 管理頁和資料模組的責任集中，商品驗證分散，需求追蹤成本高。 |
| 25. R3 改善什麼？ | 共用名稱、規格及價格驗證規則，保留各呼叫端的必要檢查。 |
| 26. R4 改善什麼？ | 讓需求、AC、程式、測試、Issue 和交付文件能互相追溯。 |
| 27. 如何證明重構維持功能？ | 以相同測試環境及輸入重跑前後測，核對結果與資料狀態。 |
| 28. 完整 npm audit 為何可能仍有警示？ | 開發工具的間接依賴可能需要新版工具，會先處理可相容修補並記錄剩餘風險。 |
| 29. 商品圖片存在哪裡？ | 照片在瀏覽器縮小後，和商品存在同一筆 Firestore 資料。Storage 規則只能查預設資料庫，而我們的資料庫有自訂名稱，所以改用這個做法。限制是照片會縮到 800 px 以內。 |
| 30. 目前有哪些待驗證項目？ | 開啟最新 AC 矩陣，84 條都通過。正式網站的圖片上傳、發布與下單已用測試帳號走完。還沒完成的是實體手機測試、PR 的最後裁決，以及小組要填寫的欄位。 |
