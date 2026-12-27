import type { ChangeEvent } from "react";
import type { CsvImportPreview } from "@/lib/csv-import";
import { formatTwd } from "@/lib/group-buy-domain";

interface ProductCsvPanelProps {
  busy: boolean;
  importFileName: string;
  importPreview: CsvImportPreview | null;
  downloadImportTemplate: () => void;
  previewImport: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  confirmImport: () => Promise<void>;
  cancelImport: () => void;
}

export function ProductCsvPanel({
  busy, importFileName, importPreview, downloadImportTemplate, previewImport, confirmImport, cancelImport,
}: ProductCsvPanelProps) {
  return (
    <section className="panel space-y-4">
      <div>
        <h2 className="text-xl font-bold">批次匯入商品</h2>
        <p className="mt-1 text-sm text-slate-600">
          使用 UTF-8 CSV；每列代表一個規格，同名商品會在預覽中合併。
        </p>
      </div>
      <button type="button" className="button-secondary" onClick={downloadImportTemplate}>
        下載 CSV 範本
      </button>
      <div>
        <label htmlFor="product-csv">上傳商品 CSV</label>
        <input id="product-csv" type="file" accept=".csv,text/csv" onChange={(event) => void previewImport(event)} />
      </div>
      {importFileName && <p className="text-sm text-slate-600">已選擇：{importFileName}</p>}
      {importPreview?.errors.length ? (
        <div className="rounded-xl bg-red-50 p-4 text-sm text-red-900">
          <p className="font-bold">請修正以下資料後重新上傳：</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {importPreview.errors.map((item, index) => (
              <li key={`${item.row}-${item.field}-${index}`}>
                第 {item.row} 列／{item.field}：{item.reason}
              </li>
            ))}
          </ul>
        </div>
      ) : importPreview ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="font-bold">
            預覽：{importPreview.products.length} 項商品、{importPreview.variantCount} 個規格
          </p>
          <div className="mt-3 space-y-3 text-sm">
            {importPreview.products.map((product) => (
              <div key={product.name}>
                <p className="font-semibold">{product.name}</p>
                <p className="mt-1 text-slate-700">
                  {product.variants.map((variant) => `${variant.name}（${formatTwd(variant.price)}）`).join("、")}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-600">確認前尚未寫入；確認後會一次建立所有商品與規格。</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className="button-primary" disabled={busy} onClick={() => void confirmImport()}>
              確認匯入
            </button>
            <button type="button" className="button-secondary" disabled={busy} onClick={cancelImport}>
              取消
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
