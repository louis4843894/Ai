"use client";

import { userMessage } from "@/lib/user-message";
import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { GroupIntro, ProductCards } from "@/components/group-view";
import { OrderDetails } from "@/components/order-details";
import { QuantityStepper } from "@/components/quantity-stepper";
import { useParams } from "next/navigation";
import { getMemberOrder, getPublicGroup, listProducts, submitOrder } from "@/lib/group-buy-data";
import {
  calculateSubtotal,
  formatTaiwanDate,
  formatTwd,
  getEffectiveGroupStatus,
  isRegistrationOpen,
  mergeCartItems,
  type CartItem,
  type OrderWithItems,
  type Product,
  type PublicGroup,
} from "@/lib/group-buy-domain";

export default function PublicGroupPage() {
  return (
    <Suspense fallback={<main className="page-shell"><p className="notice">載入團購內容…</p></main>}>
      <PublicGroupContent />
    </Suspense>
  );
}

function PublicGroupContent() {
  const { groupId } = useParams<{ groupId: string }>();
  const [group, setGroup] = useState<PublicGroup | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [manageUrl, setManageUrl] = useState("");
  const [savedOrder, setSavedOrder] = useState<OrderWithItems | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const submissionToken = useRef<string | null>(null);

  function getSubmissionToken(): string {
    if (submissionToken.current) return submissionToken.current;
    const storageKey = `group-buy-order-submission:${groupId}`;
    const savedToken = window.sessionStorage.getItem(storageKey);
    const token = savedToken && /^[0-9a-f]{32}$/.test(savedToken)
      ? savedToken
      : crypto.randomUUID().replaceAll("-", "");
    window.sessionStorage.setItem(storageKey, token);
    submissionToken.current = token;
    return token;
  }

  useEffect(() => {
    let active = true;
    Promise.all([getPublicGroup(groupId), listProducts(groupId)])
      .then(([publicGroup, groupProducts]) => {
        if (!active) return;
        setGroup(publicGroup);
        setNow(Date.now());
        setProducts(groupProducts);
      })
      .catch((loadError: unknown) => {
        if (active) setError(userMessage(loadError, "無法載入團購內容。"));
      });
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [groupId]);

  const cartDetails = useMemo(() => cart.flatMap((item) => {
    const product = products.find((entry) => entry.id === item.productId);
    const variant = product?.variants.find((entry) => entry.id === item.variantId);
    if (!product || !variant) return [];
    return [{
      ...item,
      productName: product.name,
      variantName: variant.name,
      unitPrice: variant.price,
      subtotal: item.quantity > 0 ? calculateSubtotal(variant.price, item.quantity) : 0,
    }];
  }), [cart, products]);
  const total = cartDetails.reduce((sum, item) => sum + item.subtotal, 0);
  const registrationOpen = group ? isRegistrationOpen(group, now) : false;
  const status = group ? getEffectiveGroupStatus(group, now) : "draft";
  const statusLabel = status === "open" ? "開放登記" : status === "ordered" ? "已向店家下單" : "已截止";

  function addToCart(product: Product, variantId: string) {
    const existing = cart.find((item) => item.productId === product.id && item.variantId === variantId);
    try {
      setCart(mergeCartItems(existing
        ? cart.map((item) => item.productId === product.id && item.variantId === variantId
          ? { ...item, quantity: item.quantity + 1 }
          : item)
        : [...cart, { productId: product.id, variantId, quantity: 1 }]));
      setError("");
      setMessage(`${product.name} 已加入選購清單。`);
    } catch (cartError) {
      setError(userMessage(cartError, "無法加入商品。"));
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

  function removeCartItem(productId: string, variantId: string) {
    setCart((current) => current.filter((item) =>
      item.productId !== productId || item.variantId !== variantId,
    ));
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!group || !registrationOpen) {
      setError("團購已截止，無法送出訂單。");
      return;
    }
    if (cart.some((item) => item.quantity <= 0)) {
      setError("請將數量欄位修正為正整數，或移除該商品。");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const token = getSubmissionToken();
      const result = await submitOrder(groupId, token, {
        name,
        email,
        phone,
        note,
        items: cart,
      });
      // Show what was stored, not the form: a retry can return an order saved earlier.
      // The order already exists here, so a failed read must not look like a failed order.
      setSavedOrder(await getMemberOrder(groupId, token).catch(() => null));
      window.sessionStorage.removeItem(`group-buy-order-submission:${groupId}`);
      submissionToken.current = null;
      setOrderNumber(result.orderNumber);
      setManageUrl(`/orders/${groupId}/${token}`);
      setMessage("訂單已成功送出，請保存專屬管理連結。");
    } catch (submitError) {
      setError(userMessage(submitError, "訂單送出失敗，請保留資料後重試。"));
    } finally {
      setBusy(false);
    }
  }

  if (error && !group) {
    return (
      <main className="mx-auto grid min-h-[70vh] max-w-2xl place-items-center px-4 py-10">
        <section className="panel w-full text-center">
          <h1 className="text-2xl font-bold">目前無法查看這個團購</h1>
          <p role="alert" className="mt-3 text-slate-600">{error}</p>
          <Link className="button-secondary mt-6" href="/">回到首頁</Link>
        </section>
      </main>
    );
  }

  if (!group) return <main className="mx-auto max-w-4xl px-4 py-10">載入團購內容中…</main>;

  if (orderNumber && manageUrl) {
    return (
      <main className="mx-auto grid min-h-[70vh] max-w-2xl place-items-center px-4 pb-28 pt-10">
        <section className="panel w-full">
          <p className="eyebrow">登記完成</p>
          <h1 className="mt-2 text-3xl font-bold">謝謝你一起團購！</h1>
          <p className="mt-3 break-all text-slate-600">訂單編號：<strong>{orderNumber}</strong></p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            請保存下方專屬管理連結。持有連結即可查看、修改或取消這筆訂單，請勿轉傳給他人。
          </p>
          <Link className="button-primary mt-5 w-full break-all px-3 text-center" href={manageUrl}>開啟訂單管理頁</Link>
          <input className="mt-3" aria-label="專屬訂單管理連結" readOnly value={`${window.location.origin}${manageUrl}`} onFocus={(event) => event.target.select()} />
          {savedOrder && (
            <div className="mt-8">
              <h2 className="text-xl font-bold">你的訂單內容</h2>
              <OrderDetails entry={savedOrder} />
            </div>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className="pb-24">
      <GroupIntro
        name={group.name} description={group.description} pickupInfo={group.pickupInfo} contactInfo={group.contactInfo}
        deadlineText={formatTaiwanDate(group.deadline)} status={status} statusLabel={statusLabel}
        progress={group.status === "ordered" ? group : undefined}
      />

      <div className="page-width mt-10">

        {error && <p role="alert" className="notice-error mb-4">{error}</p>}
        {message && <p role="status" className="notice mb-6">{message}</p>}

        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold">這次有哪些好物？</h2>
              <p className="mt-1 text-sm text-slate-600">選擇規格加入清單，價格以新臺幣計算。</p>
            </div>
          </div>
          <ProductCards products={products} disabled={!registrationOpen} onAdd={addToCart} />
        </section>

        <section className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_0.85fr]">
          <div className="panel">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">我的選購清單</h2>
                <p className="mt-1 text-sm text-slate-600">同商品、同規格會合併數量。</p>
              </div>
              <button type="button" className="button-quiet" disabled={!cart.length} onClick={() => setCart([])}>清空</button>
            </div>
            {cartDetails.length === 0 ? (
              <p className="empty mt-5">尚未選擇商品。</p>
            ) : (
              <div className="mt-4 space-y-3">
                {cartDetails.map((item) => (
                  <div key={`${item.productId}-${item.variantId}`} className="border-b border-slate-100 pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{item.productName}</p>
                        <p className="text-xs text-slate-500">{item.variantName} · {formatTwd(item.unitPrice)}／份</p>
                      </div>
                      <button type="button" aria-label={`移除 ${item.productName}`} className="button-quiet danger" onClick={() => removeCartItem(item.productId, item.variantId)}>移除</button>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3">
                      <QuantityStepper id={`quantity-${item.productId}-${item.variantId}`} label={`${item.productName} ${item.variantName}`} quantity={item.quantity} onChange={(value) => updateQuantity(item.productId, item.variantId, value)} />
                      <p className="font-semibold tabular-nums">{formatTwd(item.subtotal)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4 text-lg font-bold">
              <span>總金額</span><span>{formatTwd(total)}</span>
            </div>
          </div>

          <form className="panel space-y-4" onSubmit={placeOrder}>
            <div>
              <h2 className="text-xl font-bold">填寫登記資料</h2>
              <p className="mt-1 text-sm text-slate-600">姓名及至少一項聯絡方式必填。</p>
            </div>
            <div>
              <label htmlFor="member-name">姓名 *</label>
              <input id="member-name" required maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div>
              <label htmlFor="member-phone">電話（Email／電話至少填一項）</label>
              <input id="member-phone" type="tel" maxLength={40} autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
            </div>
            <div>
              <label htmlFor="member-email">電子郵件</label>
              <input id="member-email" type="email" maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
            </div>
            <div>
              <label htmlFor="member-note">備註（選填）</label>
              <textarea id="member-note" maxLength={500} rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
            </div>
            {error && <p role="alert" className="notice-error">{error}</p>}
            {message && <p role="status" className="notice">{message}</p>}
            <button type="submit" className="button-primary w-full" disabled={busy || !registrationOpen || cartDetails.length === 0}>
              {busy ? "送出中…" : registrationOpen ? `確認並送出 ${formatTwd(total)}` : "已截止，停止收單"}
            </button>
            <p className="text-xs leading-5 text-slate-500">訂單成功後會提供專屬管理連結，請自行保存且勿轉傳。系統不會收取線上付款。</p>
          </form>
        </section>
      </div>
    </main>
  );
}
