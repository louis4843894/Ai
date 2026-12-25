"use client";

import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getPublicGroup, listProducts, submitOrder } from "@/lib/group-buy-data";
import {
  calculateSubtotal,
  formatTaiwanDate,
  formatTwd,
  getEffectiveGroupStatus,
  isRegistrationOpen,
  mergeCartItems,
  type CartItem,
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
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [manageUrl, setManageUrl] = useState("");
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
        setSelectedVariants(Object.fromEntries(
          groupProducts.filter((product) => product.variants.length > 0)
            .map((product) => [product.id, product.variants[0].id]),
        ));
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "無法載入團購內容。");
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

  function addToCart(product: Product) {
    const variantId = selectedVariants[product.id];
    if (!variantId) return;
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
      setError(cartError instanceof Error ? cartError.message : "無法加入商品。");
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
      window.sessionStorage.removeItem(`group-buy-order-submission:${groupId}`);
      submissionToken.current = null;
      setOrderNumber(result.orderNumber);
      setManageUrl(`/orders/${groupId}/${token}`);
      setMessage("訂單已成功送出，請保存專屬管理連結。");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "訂單送出失敗，請保留資料後重試。");
    } finally {
      setBusy(false);
    }
  }

  if (error && !group) {
    return (
      <main className="mx-auto grid min-h-screen max-w-2xl place-items-center px-4 py-10">
        <section className="panel w-full text-center">
          <p className="text-4xl" aria-hidden="true">🔎</p>
          <h1 className="mt-4 text-2xl font-bold">目前無法查看這個團購</h1>
          <p role="alert" className="mt-3 text-slate-600">{error}</p>
          <Link className="button-secondary mt-6" href="/">回到首頁</Link>
        </section>
      </main>
    );
  }

  if (!group) return <main className="mx-auto max-w-4xl px-4 py-10">載入團購內容中…</main>;

  if (orderNumber && manageUrl) {
    return (
      <main className="mx-auto grid min-h-screen max-w-2xl place-items-center px-4 py-10">
        <section className="panel w-full">
          <p className="eyebrow">登記完成</p>
          <h1 className="mt-2 text-3xl font-bold">謝謝你一起團購！</h1>
          <p className="mt-3 text-slate-600">訂單編號：<strong>{orderNumber}</strong></p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            請保存下方專屬管理連結。持有連結即可查看、修改或取消這筆訂單，請勿轉傳給他人。
          </p>
          <Link className="button-primary mt-5 w-full break-all px-3 text-center" href={manageUrl}>開啟訂單管理頁</Link>
          <input className="mt-3" aria-label="專屬訂單管理連結" readOnly value={`${window.location.origin}${manageUrl}`} onFocus={(event) => event.target.select()} />
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
      <header className="panel mb-6 overflow-hidden bg-gradient-to-br from-white to-emerald-50">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="eyebrow">團購好朋友</p>
            <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{group.name}</h1>
            <p className="mt-4 whitespace-pre-wrap leading-7 text-slate-700">{group.description}</p>
          </div>
          <span className={`status status-${status}`}>{statusLabel}</span>
        </div>
        <div className="mt-6 grid gap-4 border-t border-emerald-100 pt-5 sm:grid-cols-3">
          <div><p className="text-xs font-semibold text-slate-500">收單截止</p><p className="mt-1 font-semibold">{formatTaiwanDate(group.deadline)}</p></div>
          <div><p className="text-xs font-semibold text-slate-500">取貨方式</p><p className="mt-1 whitespace-pre-wrap text-sm">{group.pickupInfo}</p></div>
          <div><p className="text-xs font-semibold text-slate-500">團長聯絡</p><p className="mt-1 whitespace-pre-wrap text-sm">{group.contactInfo}</p></div>
        </div>
        {group.status === "ordered" && (group.orderEta || group.progressMessage) && (
          <div className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-950">
            <p className="font-bold">團購進度</p>
            {group.orderEta && <p className="mt-1">預計到貨：{group.orderEta}</p>}
            {group.progressMessage && <p className="mt-1 whitespace-pre-wrap">{group.progressMessage}</p>}
          </div>
        )}
      </header>

      {error && <p role="alert" className="notice-error mb-4">{error}</p>}
      {message && <p role="status" className="notice mb-4">{message}</p>}

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">這次有哪些好物？</h2>
            <p className="mt-1 text-sm text-slate-600">選擇規格加入清單，價格以新臺幣計算。</p>
          </div>
          {registrationOpen && <span className="text-sm font-semibold text-emerald-800">剩餘時間以截止時間為準</span>}
        </div>
        {products.length === 0 ? (
          <p className="panel text-slate-600">目前沒有可選購的商品。</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {products.map((product) => {
              const selectedVariant = product.variants.find((variant) => variant.id === selectedVariants[product.id]);
              return (
                <article key={product.id} className="panel flex flex-col">
                  {product.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.imageUrl} alt={product.name} className="mb-4 h-48 w-full rounded-xl object-cover" />
                  ) : (
                    <div className="mb-4 grid h-36 place-items-center rounded-xl bg-emerald-50 text-5xl" aria-hidden="true">🧺</div>
                  )}
                  <h3 className="text-xl font-bold">{product.name}</h3>
                  {product.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{product.description}</p>}
                  <div className="mt-4">
                    <label htmlFor={`variant-${product.id}`}>選擇規格</label>
                    <select id={`variant-${product.id}`} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3" value={selectedVariants[product.id] ?? ""} onChange={(event) => setSelectedVariants((current) => ({ ...current, [product.id]: event.target.value }))}>
                      {product.variants.map((variant) => (
                        <option key={variant.id} value={variant.id}>{variant.name} — {formatTwd(variant.price)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className="font-semibold">{selectedVariant ? formatTwd(selectedVariant.price) : "尚無規格"}</span>
                    <button type="button" className="button-primary" disabled={!registrationOpen || !selectedVariant} onClick={() => addToCart(product)}>
                      加入清單
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_0.85fr]">
        <div className="panel">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">我的選購清單</h2>
              <p className="mt-1 text-sm text-slate-600">同商品、同規格會合併數量。</p>
            </div>
            <button type="button" className="text-sm font-semibold text-slate-600 underline" disabled={!cart.length} onClick={() => setCart([])}>清空</button>
          </div>
          {cartDetails.length === 0 ? (
            <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">尚未選擇商品。</p>
          ) : (
            <div className="mt-4 space-y-3">
              {cartDetails.map((item) => (
                <div key={`${item.productId}-${item.variantId}`} className="grid grid-cols-[1fr_5.5rem_auto] items-center gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <p className="font-semibold">{item.productName}</p>
                    <p className="text-xs text-slate-500">{item.variantName} · {formatTwd(item.unitPrice)}／份</p>
                    <p className="mt-1 text-sm font-semibold">{formatTwd(item.subtotal)}</p>
                  </div>
                  <div>
                    <label className="sr-only" htmlFor={`quantity-${item.productId}-${item.variantId}`}>數量</label>
                    <input id={`quantity-${item.productId}-${item.variantId}`} type="number" min={1} step={1} value={item.quantity || ""} onChange={(event) => updateQuantity(item.productId, item.variantId, event.target.value)} />
                  </div>
                  <button type="button" aria-label={`移除 ${item.productName}`} className="rounded-lg border px-3 py-2 text-sm" onClick={() => removeCartItem(item.productId, item.variantId)}>移除</button>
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
    </main>
  );
}
