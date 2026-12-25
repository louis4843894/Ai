# 依賴與資料防護稽核

2026-12-26，透過 npm Registry 分別檢查 GitHub 基準 `081b29f` 的 lockfile 與本機 lockfile。完整 `npm audit` 從 15 項（14 moderate、1 high）降為 14 項（13 moderate、1 high）。`npm audit --omit=dev` 為 0 項。完整稽核有發現時會退出 1。原始資料由 `npm audit --json` 與 `npm explain` 依路徑輸出，歷史詳細報告保留在 [final-cve-report.json](final-cve-report.json)。

## 相容修補與剩餘版本

原工作樹已將 `google-gax` 下的 `gcp-metadata` 從 `8.1.4` 調整為父套件範圍內的 `8.1.2`，去掉這一路徑的固定 `gaxios@7.1.3`，改共用 `7.3.1`。以同一時間的 Registry 查詢核對 GitHub 基準與工作樹，只有 `gcp-metadata` 的間接警示移除。CLI 其餘 `gaxios@6.7.1` 路徑仍有警示。`npm outdated` 顯示同 major 的 CLI 已到 `15.40.0`，下一個可用 major 是 `16.0.1`。

| 套件 / 目前版本 | 直接性與上游 | 嚴重度 | Advisory 或傳遞來源 | 修補範圍 |
|---|---|---|---|---|
| `gcp-metadata` 8.1.4 → 8.1.2 | 間接，`google-gax` | moderate 已移除 | 舊版固定 `gaxios` | 相容的 lockfile 修補 |
| `firebase-tools` 15.40.0 | 直接 dev 依賴 | moderate | Pub/Sub、archive、exegesis、gaxios | CLI 16.0.1，待 major 評估 |
| `@google-cloud/pubsub` 5.3.1 | 間接，Firebase CLI | moderate | OpenTelemetry Core | 需上游升級以採用相容修補 |
| `@opentelemetry/core` 1.30.1 | 間接，Pub/Sub | moderate | [GHSA-8988-4f7v-96qf](https://github.com/advisories/GHSA-8988-4f7v-96qf) | 2.8.0 起，現有父依賴相容範圍不足 |
| `archiver` 7.0.1 | 間接，Firebase CLI | moderate | archiver-utils、zip-stream | 需上游調整依賴 |
| `archiver-utils` 5.0.2 | 間接，archiver、zip-stream | moderate | glob | 需上游採用可修補的 glob |
| `exegesis` 4.3.0 | 間接，Firebase CLI、exegesis-express | moderate | glob | 牽涉 Emulator HTTP 工具鏈 |
| `gaxios` 6.7.1 | 間接，Firebase CLI、google-auth-library、gcp-metadata、gtoken | moderate | uuid | 受影響的 6.x 路徑需由上游更新 |
| `glob` 10.5.0 | 間接，archiver-utils、exegesis、rimraf | moderate | [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4)、minimatch | 13.0.8 起處理該 advisory，需父依賴相容更新 |
| `google-gax` 5.0.8 | 間接，Pub/Sub | moderate | rimraf | 確認上游提供的相容版本前保留 |
| `minimatch` 9.0.9 | 間接，glob | moderate | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)、[GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | Registry 報告受影響至 11.0.7，需上游調整 |
| `rimraf` 5.0.10 | 間接，google-gax | moderate | glob | 需上游採用可修補的 glob |
| `tar` 7.5.24 | 間接，Firebase CLI 的 `^7.5.21` | **high** | [GHSA-25mm-r35j-6hgm](https://github.com/advisories/GHSA-25mm-r35j-6hgm) 等，詳見完整 JSON | 多個 advisory 要求 8.x、合併受影響範圍至 8.0.1。CLI 允許的 7.x 已到最高相容版，dry-run 仍回報 high |
| `uuid` 9.0.1 | 間接，gaxios 6.x | moderate | [GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq) | 11.1.1 起，需上游更新 |
| `zip-stream` 6.0.1 | 間接，archiver | moderate | archiver-utils | 需上游更新 |

上述路徑都屬於開發用 Firebase CLI 工具鏈。對應範圍包含 Emulator 啟動、CLI 的檔案與封裝作業及 CI 中的 Firebase 驗證步驟。Next.js production build 使用自己的相依圖，應用程式正式依賴的稽核為 0。完整 `npm audit fix --dry-run --ignore-scripts` 仍回報 14 項，`tar` 的上游範圍未解。重大版本升級列為待決策，實測結果見 [驗收報告](current-acceptance.md)。

## 專案防護檢查

| 項目 | 實作與查驗方式 |
|---|---|
| 資料所有權及隔離 | Firestore Rules 守住私人團購，公開頁使用有限欄位的鏡像，Storage Rules 驗草稿圖檔所有權。Emulator 測試包含不同團長、未登入團員與管理連結。 |
| 訂單管理連結 | 專屬憑證持有人可管理該筆訂單，顯示用訂單編號不具管理權限。清單讀取受 Rules 限制。兩種 CSV 使用固定匯出欄位，未包含管理憑證。 |
| 金額、數量及輸入 | UI、資料層及 Rules 各有適用的檢查。交易重讀可信的商品資料，價格與小計有規則檢查；CSV 有公式字首防護，並測試失敗寫入回滾。 |
| 圖片 | 客戶端與 Storage Rules 拒絕空白、過大及不支援類型。Storage Rules 檢查 MIME metadata，檔案內容掃描不在目前 MVP。取得下載網址代表有可分享的讀取連結，應保護草稿連結。跨服務限制與清理競態見 [人工驗收](manual-acceptance.md)。 |
| 機密與記錄 | 以 Git 追蹤清單及 staged diff 查驗環境檔、私鑰與測試產物。CI 使用本機合成設定及最小 repository 讀取權限，摘要遮蔽訂單識別及常見連結憑證。正式外部服務狀態仍須人工驗證。 |
