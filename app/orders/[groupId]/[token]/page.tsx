"use client";

import { userMessage } from "@/lib/user-message";
import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  cancelMemberOrder,
  getMemberOrder,
  getPublicGroup,
  listProducts,
  updateMemberOrder,
} from "@/lib/group-buy-data";
import {
  calculateOrderTotal,
  formatTaiwanDate,
  formatTwd,
  getEffectiveGroupStatus,
  isRegistrationOpen,
  type CartItem,
  type OrderWithItems,
  type Product,
  type PublicGroup,
} from "@/lib/group-buy-domain";

export default function MemberOrderPage() {
  return (
    <Suspense fallback={<main className="page-shell"><p className="notice">載入訂單頁面…</p></main>}>
      <MemberOrderContent />
    </Suspense>
  );
}

function MemberOrderContent() {
  const { groupId, token } = useParams<{ groupId: string; token: string }>();
  const [entry, setEntry] = useState<OrderWithItems | null>(null);
  const [group, setGroup] = useState<PublicGroup | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      getMemberOrder(groupId, token),
      getPublicGroup(groupId),
      listProducts(groupId),
    ]).then(([memberOrder, publicGroup, groupProducts]) => {
      if (!active) return;
      setEntry(memberOrder);
      setGroup(publicGroup);
      setNow(Date.now());
      setProducts(groupProducts);
      setName(memberOrder.order.name);
      setEmail(memberOrder.order.email);
      setPhone(memberOrder.order.phone);
      setNote(memberOrder.order.note);
      setCart(memberOrder.items.map((item) => ({
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
      })));
    }).catch((loadError: unknown) => {
      if (active) setError(userMessage(loadError, "無法載入訂單。"));
    });
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [groupId, token]);

  const total = useMemo(() => cart.reduce((sum, item) => {
    const variant = products.find((product) => product.id === item.productId)
      ?.variants.find((candidate) => candidate.id === item.variantId);
    return sum + (variant && item.quantity > 0 ? variant.price * item.quantity : 0);
  }, 0), [cart, products]);
  const registrationOpen = group ? isRegistrationOpen(group, now) : false;
  const effectiveStatus = group ? getEffectiveGroupStatus(group, now) : "closed";
  const canEdit = Boolean(entry && entry.order.status === "active" && registrationOpen);

  async function reload() {
    const [memberOrder, publicGroup, groupProducts] = await Promise.all([
      getMemberOrder(groupId, token),
      getPublicGroup(groupId),
      listProducts(groupId),
    ]);
    setEntry(memberOrder);
    setGroup(publicGroup);
    setProducts(groupProducts);
    setName(memberOrder.order.name);
    setEmail(memberOrder.order.email);
    setPhone(memberOrder.order.phone);
    setNote(memberOrder.order.note);
    setCart(memberOrder.items.map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity,
    })));
  }

  async function saveChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entry || !canEdit) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await updateMemberOrder(
        groupId,
        token,
        entry.order.version,
        { name, email, phone, note },
        cart,
      );
      await reload();
      setEditing(false);
      setMessage("訂單已更新，金額依商品資料重新計算。");
    } catch (saveError) {
      setError(userMessage(saveError, "訂單更新失敗。"));
    } finally {
      setBusy(false);
    }
  }

  async function cancelOrder() {
    if (!entry || !canEdit || !window.confirm("取消後會保留訂單紀錄，但不會列入採購統計；此操作無法復原。確定取消嗎？")) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await cancelMemberOrder(groupId, token, entry.order.version);
      await reload();
      setEditing(false);
      setMessage("訂單已取消。");
    } catch (cancelError) {
      setError(userMessage(cancelError, "取消訂單失敗。"));
    } finally {
      setBusy(false);
    }
  }

  function updateQuantity(productId: string, variantId: string, rawValue: string) {
    if (!rawValue) {
      setCart((current) => current.map((item) =>
        item.productId === productId && item.variantId === variantId
          ? { ...item, quantity: 0 }
          : item,
      ));
      return;
    }
    const quantity = Number(rawValue);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) return;
    setCart((current) => current.map((item) =>
      item.productId === productId && item.variantId === variantId
        ? { ...item, quantity }
        : item,
    ));
  }

  function addProduct(productId: string, variantId: string) {
    const existing = cart.find((item) => item.productId === productId && item.variantId === variantId);
    if (existing) {
      setCart((current) => current.map((item) =>
        item.productId === productId && item.variantId === variantId
          ? { ...item, quantity: item.quantity + 1 }
          : item,
      ));
    } else {
      setCart((current) => [...current, { productId, variantId, quantity: 1 }]);
    }
  }

  if (error && !entry) {
    return (
      <main className="mx-auto grid min-h-[70vh] max-w-2xl place-items-center px-4 py-10">
        <section className="panel w-full text-center">
          <h1 className="text-2xl font-bold">無法開啟訂單</h1>
          <p role="alert" className="mt-3 text-slate-600">{error}</p>
          <p className="mt-3 text-sm text-slate-500">請確認你使用的是送出訂單後取得的專屬管理連結，而不是一般團購連結或訂單編號。</p>
        </section>
      </main>
    );
  }

  if (!entry || !group) return <main className="mx-auto max-w-4xl px-4 py-10">載入訂單中…</main>;
  const { order, items } = entry;
  const orderTotal = calculateOrderTotal(items);

  return (
    <main className="pb-24">
      <div className="band band-lift">
        <div className="mx-auto max-w-3xl px-4 pt-6 sm:px-8">
          <Link className="text-sm font-semibold text-emerald-50 underline underline-offset-4" href={`/g/${groupId}`}>← 回到團購頁</Link>
          <header className="mt-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow">我的訂單</p>
              <h1 className="mt-2 text-3xl font-bold">{group.name}</h1>
              <p className="mt-2 break-all text-sm text-emerald-50/85">訂單編號：{order.orderNumber}</p>
            </div>
            <span className={`status ${order.status === "active" ? "status-open" : "status-closed"}`}>
              {order.status === "active" ? "有效訂單" : "已取消"}
            </span>
          </header>
        </div>
      </div>
      <div className="lift mx-auto max-w-3xl px-4 sm:px-8">

        {error && <p role="alert" className="notice-error mb-4">{error}</p>}
        {message && <p role="status" className="notice mb-4">{message}</p>}
        {group.status === "ordered" && (group.orderEta || group.progressMessage) && (
          <section className="mb-5 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-950">
            <h2 className="font-bold">團購進度</h2>
            {group.orderEta && <p className="mt-1">預計到貨：{group.orderEta}</p>}
            {group.progressMessage && <p className="mt-1 whitespace-pre-wrap">{group.progressMessage}</p>}
          </section>
        )}

        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">訂購明細</h2>
            {canEdit && !editing && <button className="button-secondary" type="button" onClick={() => setEditing(true)}>修改訂單</button>}
          </div>
          {!editing ? (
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
              <div className="mt-4 flex justify-between text-lg font-bold"><span>總金額</span><span>{formatTwd(orderTotal)}</span></div>
              <p className="mt-3 text-xs text-slate-500">最後更新：{formatTaiwanDate(order.updatedAt)} · 團購狀態：{effectiveStatus === "open" ? "開放登記" : effectiveStatus === "ordered" ? "已向店家下單" : "已截止"}</p>
              {order.status === "active" && !registrationOpen && <p className="mt-3 text-sm text-amber-800">已截止，只能查看訂單，無法再修改或取消。</p>}
              {order.status === "cancelled" && <p className="mt-3 text-sm text-slate-600">此訂單已取消，保留作為紀錄，不列入採購統計。</p>}
              {canEdit && (
                <button type="button" className="button-secondary mt-5 w-full" disabled={busy} onClick={() => void cancelOrder()}>
                  取消訂單
                </button>
              )}
            </>
          ) : (
            <form className="mt-5 space-y-4" onSubmit={saveChanges}>
              <div>
                <label htmlFor="edit-name">姓名 *</label>
                <input id="edit-name" required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
              </div>
              <div>
                <label htmlFor="edit-phone">電話</label>
                <input id="edit-phone" type="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} />
              </div>
              <div>
                <label htmlFor="edit-email">電子郵件</label>
                <input id="edit-email" type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
              </div>
              <div>
                <label htmlFor="edit-note">備註</label>
                <textarea id="edit-note" maxLength={500} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
              </div>
              <div className="space-y-3">
                <h3 className="font-bold">商品與數量</h3>
                {cart.map((item) => {
                  const product = products.find((candidate) => candidate.id === item.productId);
                  const variant = product?.variants.find((candidate) => candidate.id === item.variantId);
                  return (
                    <div key={`${item.productId}-${item.variantId}`} className="grid grid-cols-[1fr_5.5rem_auto] items-center gap-3 rounded-xl border border-slate-200 p-3">
                      <div><p className="font-semibold">{product?.name ?? item.productId}</p><p className="text-xs text-slate-500">{variant?.name ?? item.variantId} · {formatTwd(variant?.price ?? 0)}</p></div>
                      <div><label className="sr-only" htmlFor={`edit-quantity-${item.productId}-${item.variantId}`}>數量</label><input id={`edit-quantity-${item.productId}-${item.variantId}`} type="number" min={1} step={1} value={item.quantity || ""} onChange={(event) => updateQuantity(item.productId, item.variantId, event.target.value)} /></div>
                      <button className="button-quiet danger" type="button" onClick={() => setCart((current) => current.filter((entry) => entry.productId !== item.productId || entry.variantId !== item.variantId))}>移除</button>
                    </div>
                  );
                })}
                {products.map((product) => product.variants.map((variant) => {
                  const alreadyInCart = cart.some((item) => item.productId === product.id && item.variantId === variant.id);
                  return (
                    <button key={`${product.id}-${variant.id}`} type="button" disabled={alreadyInCart} className="mr-2 mt-1 rounded-full border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800 disabled:opacity-40" onClick={() => addProduct(product.id, variant.id)}>
                      ＋ {product.name}／{variant.name}
                    </button>
                  );
                }))}
              </div>
              <p className="border-t pt-4 text-right text-lg font-bold">重新計算：{formatTwd(total)}</p>
              <p className="text-xs text-slate-500">Email 與電話至少需填一項；商品價格由系統重新計算。</p>
              <div className="flex flex-wrap gap-3">
                <button type="submit" className="button-primary" disabled={busy || cart.length === 0 || cart.some((item) => item.quantity <= 0)}>儲存修改</button>
                <button type="button" className="button-secondary" disabled={busy} onClick={() => {
                  setName(order.name);
                  setEmail(order.email);
                  setPhone(order.phone);
                  setNote(order.note);
                  setCart(items.map((item) => ({ productId: item.productId, variantId: item.variantId, quantity: item.quantity })));
                  setEditing(false);
                }}>放棄修改</button>
              </div>
            </form>
          )}
        </section>
        <section className="mt-5 rounded-xl bg-slate-100 p-4 text-sm leading-6 text-slate-600">
          這是你的專屬管理頁。持有這個網址即可管理訂單，請勿轉傳；一般團購連結和訂單編號無法開啟此頁。
        </section>
      </div>
    </main>
  );
}
