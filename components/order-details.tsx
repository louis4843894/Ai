import { calculateOrderTotal, formatTwd, type OrderWithItems } from "@/lib/group-buy-domain";

/** Contact details, items and total of one saved order. */
export function OrderDetails({ entry: { order, items } }: { entry: OrderWithItems }) {
  return (
    <>
      <dl className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-slate-500">姓名</dt><dd className="font-medium">{order.name}</dd></div>
        <div><dt className="text-slate-500">聯絡方式</dt><dd className="font-medium">{order.email || "未提供 Email"}{order.phone ? ` · ${order.phone}` : ""}</dd></div>
        {order.note && <div className="sm:col-span-2"><dt className="text-slate-500">備註</dt><dd className="whitespace-pre-wrap font-medium">{order.note}</dd></div>}
      </dl>
      <div className="mt-5 divide-y divide-slate-100 border-y border-slate-100">
        {items.map((item) => (
          <div key={item.id} className="flex items-start justify-between gap-4 py-4">
            <div>
              <p className="font-semibold">{item.productName}</p>
              <p className="mt-1 text-sm text-slate-500">{item.variantName} · {formatTwd(item.unitPrice)} × {item.quantity}</p>
            </div>
            <p className="font-semibold">{formatTwd(item.subtotal)}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex justify-between text-lg font-bold"><span>總金額</span><span>{formatTwd(calculateOrderTotal(items))}</span></div>
    </>
  );
}
