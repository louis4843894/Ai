# 依賴與資料防護稽核

## 本輪結果

2026-12-26 11:13 至 11:15（台北時間），Windows、Node.js 24.14.0、npm 11.9.0。依使用者授權，開發工具 `firebase-tools` 從 15.40.0 升至 16.0.1。**完整稽核從 14 項降為 7 項，剩餘全為中度，高度與重大均為 0。正式依賴維持 0 項。** 表內依 npm 統計受影響套件數，同一個套件可能對應多則公告。

| 稽核範圍 | 升級前（`0fc5e6f`） | 升級後 | 本輪結束碼 |
|---|---|---|---|
| `npm audit` 與 `npm audit --json` | 13 中度、1 高度 | 7 中度 | 各 1，仍有警示 |
| `npm audit --omit=dev`，含 JSON 版本 | 0 | 0 | 各 0 |
| `npm audit fix --dry-run --json --ignore-scripts` | 14 | 7，新增、移除、變更各 0 | 1，模擬未找到可直接套用的修補 |
| `npm outdated` | CLI 最新相容版 15.40.0 | CLI 已是 16.0.1，另有 10 個直接套件列出新版 | 1，仍有可更新套件 |
| `npm explain <套件名稱> --json` | 14 個受影響套件 | 7 個受影響套件逐項核對，另查 5 個已消除警示的套件 | 均為 0 |

本機證據分別在 `reports/continuation-audit/` 與 `reports/after-cli16/`，含 `commands.jsonl`、`full.json`、`production.json`、`dry-run.json` 與 `dependency-paths.json`。原始報告可能含本機路徑，留在 Git 忽略目錄。稽核過程前後 `package-lock.json` 雜湊相同。工具升級後的 Emulator、建置及應用程式回歸另見[驗收報告](current-acceptance.md)。

## 已移除的 7 項警示

| 原先受影響的路徑 | 升級後的實際依賴 | 查驗結果 |
|---|---|---|
| CLI → `tar@7.5.24`（高度） | CLI 的允許範圍從 `^7.5.21` 改為 `^8.1.2`，安裝 `8.2.1` | 原本 1 個高度套件含 22 則公告，包含[解壓縮停滯](https://github.com/advisories/GHSA-25mm-r35j-6hgm)及[資源耗盡](https://github.com/advisories/GHSA-7c32-79xj-j3jp)。新版已超過這批公告要求的 8.0.2。 |
| CLI → `@google-cloud/pubsub@5.3.1` → `@opentelemetry/core@1.30.1` | `6.5.2` → `2.12.2` | 已符合[修補版本 2.8.0](https://github.com/advisories/GHSA-8988-4f7v-96qf)，少 2 項中度。 |
| Pub/Sub → `google-gax@5.0.8` → `rimraf@5.0.10` | `google-gax@6.18.1`，鎖定檔已無 `rimraf` | 移除這條舊的 `glob` 路徑，少 2 項中度。 |
| CLI → `gaxios@6.7.1` → `uuid@9.0.1` | `gaxios@8.4.0`，鎖定檔已無 `uuid` | 移除[舊版 uuid](https://github.com/advisories/GHSA-w5hq-g745-h8pq)路徑，少 2 項中度。 |

## 剩餘 7 項中度警示

逐一比對 `npm explain`、已安裝版本及鎖定檔，受影響的套件節點全部屬於開發依賴。來源是 3 則安全公告及它們向上影響的工具套件。

| 套件與版本 | 上游及允許範圍 | 影響與修補條件 |
|---|---|---|
| `firebase-tools@16.0.1` | 直接開發依賴，固定 `16.0.1` | 經由 `archiver` 和 `exegesis` 受影響。追蹤 CLI 的上游修補。 |
| `archiver@7.0.1` | 間接，CLI `^7.0.0` | 封裝檔案時使用 `archiver-utils` 和 `zip-stream`。須採用已修補的相依鏈。 |
| `zip-stream@6.0.1` | 間接，`archiver` 要求 `^6.0.1` | 透過 `archiver-utils` 受影響。需上游更新。 |
| `archiver-utils@5.0.2` | 間接，`archiver` 要求 `^5.0.2`、`zip-stream` 要求 `^5.0.0` | 封裝時所用的 `glob` 限制在 `^10.0.0`。 |
| `exegesis@4.3.0` | 間接，CLI `^4.2.0`、`exegesis-express` 要求 `^4.1.0` | Emulator HTTP 工具鏈所用的 `glob` 限制在 `^10.3.10`。 |
| `glob@10.5.0` | 間接，上述兩條路徑各 1 份 | [取消作業後仍可能遍歷目錄](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4)。公告列出 13.0.7 或 14.0.2 的修正，還需處理其 `minimatch` 依賴。兩個父套件指定的 10.x 均無法採用。 |
| `minimatch@9.0.9` | 間接，兩份 `glob@10.5.0` 均要求 `^9.0.4` | [資源耗盡](https://github.com/advisories/GHSA-g3hv-75wg-m249)與[比對範圍偏差](https://github.com/advisories/GHSA-c859-jr93-m5j4)。兩項合併至少需 11.0.8，超過父套件指定的 9.x。 |

### 風險與處理方式

- 專案 `next dev` 和 `next build` 指令都未呼叫 Firebase CLI。開發機和 CI 仍會安裝這些工具，Emulator 測試也會啟動 CLI。稽核結果無法單獨證明某條程式路徑已觸發漏洞。
- 避免把未信任的檔案比對模式交給 CLI。使用隔離的測試目錄和模擬器，CI 保持最低權限。公開輸入不得直接變成檔案路徑或封裝條件。
- 目前 npm 建議強制改成 `firebase-tools@13.11.2`，會跨主要版本倒退。本次未執行強制修補，也未覆寫子套件版本。等上游放寬相容範圍後，先重查兩條巢狀路徑，再跑完整稽核與回歸。

## 歷史基準

`081b29f` 的完整稽核曾為 15 項（14 中度、1 高度）。前一輪把 `google-gax` 下的 `gcp-metadata` 從 8.1.4 調整為相容的 8.1.2，移除固定的 `gaxios@7.1.3`，共用 7.3.1，當時降為 14 項。更早的[歷史稽核 JSON](final-cve-report.json)僅供回溯。

## 專案防護檢查

| 項目 | 實作與查驗方式 |
|---|---|
| 資料所有權及隔離 | Firestore Rules 守住私人團購，公開頁使用有限欄位的鏡像，Storage Rules 驗草稿圖檔所有權。Emulator 測試包含不同團長、未登入團員與管理連結。 |
| 訂單管理連結 | 專屬憑證持有人可管理該筆訂單，顯示用訂單編號不具管理權限。清單讀取受 Rules 限制。兩種 CSV 使用固定匯出欄位，未包含管理憑證。 |
| 金額、數量及輸入 | UI、資料層及 Rules 各有適用的檢查。交易重讀可信的商品資料，價格與小計有規則檢查；CSV 有公式字首防護，並測試失敗寫入回滾。 |
| 圖片 | 客戶端與 Storage Rules 拒絕空白、過大及不支援類型。Storage Rules 檢查 MIME metadata，檔案內容掃描不在目前 MVP。取得下載網址代表有可分享的讀取連結，應保護草稿連結。跨服務限制與清理競態見 [人工驗收](manual-acceptance.md)。 |
| 機密與記錄 | 以 Git 追蹤清單及 staged diff 查驗環境檔、私鑰與測試產物。CI 使用本機合成設定及最小 repository 讀取權限，摘要遮蔽訂單識別及常見連結憑證。正式外部服務狀態仍須人工驗證。 |
