import { formatOrderTotal, formatTaiwanDate, formatTwd, type GroupStatus, type OrderStatus, type OrderWithItems, type PurchaseSummaryRow } from "@/lib/group-buy-domain";

interface OrderOverviewProps {
  activeOrderCount: number;
  orderCount: number;
  groupTotal: number | null;
  effectiveStatus: GroupStatus;
  summary: PurchaseSummaryRow[];
  busy: boolean;
  exportPurchaseCsv: () => void;
  exportOrderCsv: () => void;
  onClose: () => void;
}

export function OrderOverview({
  activeOrderCount, orderCount, groupTotal, effectiveStatus, summary, busy, exportPurchaseCsv,
  exportOrderCsv, onClose,
}: OrderOverviewProps) {
  return (
    <section className="panel">
      <h2 className="text-xl font-bold">訂單概況</h2>
      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-3">
        <div className="rounded-xl bg-[var(--leaf)] p-4">
          <p className="text-sm text-slate-600">有效訂單</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{activeOrderCount}</p>
        </div>
        <div className="rounded-xl bg-[var(--leaf)] p-4">
          <p className="text-sm text-slate-600">有效總額</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{groupTotal === null ? "無法計算" : formatTwd(groupTotal)}</p>
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">{effectiveStatus === "closed" || effectiveStatus === "ordered" ? "最終統計" : "暫定統計"}；已取消訂單不計入。</p>
      <div className="mt-5 space-y-2">
        <button type="button" className="button-secondary w-full" disabled={summary.length === 0} onClick={exportPurchaseCsv}>匯出採購彙整 CSV</button>
        <button type="button" className="button-secondary w-full" disabled={orderCount === 0} onClick={exportOrderCsv}>匯出訂單明細 CSV</button>
      </div>
      {effectiveStatus === "open" && (
        <button type="button" className="button-primary mt-5 w-full" disabled={busy} onClick={onClose}>
          提前結單
        </button>
      )}
    </section>
  );
}

export function PurchaseSummaryTable({ summary, groupTotal }: { summary: PurchaseSummaryRow[]; groupTotal: number | null }) {
  return (
    <section className="panel">
      <h2 className="text-xl font-bold">採購彙整</h2>
      {groupTotal === null ? (
        <p role="alert" className="notice-error mt-4">訂單的數量或金額過大，無法加總。請在「團員訂單」找出數量異常的訂單，開放登記期間可以直接取消；也可以先匯出訂單明細 CSV 自行核對。</p>
      ) : summary.length === 0 ? (
        <p className="empty mt-4">目前沒有有效訂單。</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b text-slate-500"><th className="py-2">商品／規格</th><th className="whitespace-nowrap py-2 pl-3 text-right">數量</th><th className="whitespace-nowrap py-2 pl-3 text-right">小計</th></tr></thead>
            <tbody>
              {summary.map((row) => (
                <tr key={`${row.productName}-${row.variantName}-${row.unitPrice}`} className="border-b border-slate-100">
                  <td className="py-3"><span className="font-medium">{row.productName}</span><span className="block text-xs text-slate-500">{row.variantName} · {formatTwd(row.unitPrice)}／份</span></td>
                  <td className="whitespace-nowrap py-3 pl-3 text-right">{row.quantity}</td>
                  <td className="whitespace-nowrap py-3 pl-3 text-right">{formatTwd(row.subtotal)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="font-bold"><td className="pt-3">合計</td><td className="whitespace-nowrap pl-3 pt-3 text-right">{summary.reduce((sum, row) => sum + row.quantity, 0)}</td><td className="whitespace-nowrap pl-3 pt-3 text-right">{formatTwd(groupTotal)}</td></tr></tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

interface OrderListProps {
  visibleOrders: OrderWithItems[];
  orderSearch: string;
  orderFilter: "all" | OrderStatus;
  setOrderSearch: (value: string) => void;
  setOrderFilter: (value: "all" | OrderStatus) => void;
  canCancel: boolean;
  busy: boolean;
  cancelOrder: (entry: OrderWithItems) => void;
}

export function OrderList({
  visibleOrders, orderSearch, orderFilter, setOrderSearch, setOrderFilter, canCancel, busy, cancelOrder,
}: OrderListProps) {
  return (
    <section className="panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">團員訂單</h2>
        <span className="text-sm text-slate-500">{visibleOrders.length} 筆</span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <div>
          <label htmlFor="order-search">搜尋姓名或訂單編號</label>
          <input id="order-search" value={orderSearch} onChange={(event) => setOrderSearch(event.target.value)} />
        </div>
        <div>
          <label htmlFor="order-filter">訂單狀態</label>
          <select id="order-filter" value={orderFilter} onChange={(event) => setOrderFilter(event.target.value as "all" | OrderStatus)}>
            <option value="all">全部</option>
            <option value="active">有效</option>
            <option value="cancelled">已取消</option>
          </select>
        </div>
      </div>
      {visibleOrders.length === 0 ? (
        <p className="empty mt-4">目前沒有符合條件的訂單。</p>
      ) : (
        <div className="mt-4 space-y-3">
          {visibleOrders.map(({ order, items }) => (
            <article key={order.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold">{order.name}</p>
                  <p className="mt-1 text-xs text-slate-500">{order.orderNumber}</p>
                </div>
                <span className={`status ${order.status === "active" ? "status-open" : "status-closed"}`}>
                  {order.status === "active" ? "有效" : "已取消"}
                </span>
              </div>
              <p className="mt-3 text-sm font-semibold">{formatOrderTotal(items)}</p>
              <p className="mt-1 text-xs text-slate-500">更新：{formatTaiwanDate(order.updatedAt)}</p>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-emerald-800">查看聯絡資料與明細</summary>
                <p className="mt-2 text-slate-700">Email：{order.email || "未提供"}　電話：{order.phone || "未提供"}</p>
                {order.note && <p className="mt-1 whitespace-pre-wrap text-slate-700">備註：{order.note}</p>}
                <ul className="mt-2 space-y-1 text-slate-600">
                  {items.map((item) => <li key={item.id}>{item.productName}／{item.variantName} × {item.quantity} = {formatTwd(item.subtotal)}</li>)}
                </ul>
              </details>
              {canCancel && order.status === "active" && (
                <button type="button" className="button-quiet danger -ml-3 mt-1" aria-label={`取消訂單：${order.name}`} disabled={busy} onClick={() => cancelOrder({ order, items })}>取消訂單</button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
