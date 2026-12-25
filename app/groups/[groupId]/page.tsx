"use client";

import { ChangeEvent, FormEvent, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import {
  closeGroup,
  createProductDocumentId,
  deleteProduct,
  getOwnedGroup,
  importDraftProducts,
  listOrdersWithItems,
  listProducts,
  markGroupOrdered,
  publishGroup,
  saveGroupInput,
  saveProduct,
  updatePublicDetails,
  uploadProductImage,
  removeProductImage,
  type GroupInput,
} from "@/lib/group-buy-data";
import {
  createProductCsvTemplate,
  parseProductCsv,
  type CsvImportPreview,
} from "@/lib/csv-import";
import {
  calculateOrderTotal,
  createCsv,
  formatTaiwanDate,
  formatTwd,
  getEffectiveGroupStatus,
  parseTaiwanDateTimeInput,
  summarizePurchases,
  toTaiwanDateTimeInput,
  type Group,
  type OrderStatus,
  type OrderWithItems,
  type Product,
} from "@/lib/group-buy-domain";

interface ProductFormVariant {
  id?: string;
  name: string;
  price: string;
}

const statusNames = {
  draft: "草稿",
  open: "開放登記",
  closed: "已截止",
  ordered: "已向店家下單",
} as const;

function downloadCsv(filename: string, rows: Array<Array<string | number>>) {
  const blob = new Blob([createCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function GroupManagementPage() {
  return (
    <Suspense fallback={<main className="page-shell"><p className="notice">載入團購管理頁面…</p></main>}>
      <GroupManagementContent />
    </Suspense>
  );
}

function GroupManagementContent() {
  const { groupId } = useParams<{ groupId: string }>();
  const router = useRouter();
  const { user, loading } = useAuth();
  const [group, setGroup] = useState<Group | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");
  const [pickupInfo, setPickupInfo] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [orderEta, setOrderEta] = useState("");
  const [progressMessage, setProgressMessage] = useState("");
  const [productId, setProductId] = useState("");
  const [productName, setProductName] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [productImageUrl, setProductImageUrl] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [variants, setVariants] = useState<ProductFormVariant[]>([{ name: "單一規格", price: "0" }]);
  const [importPreview, setImportPreview] = useState<CsvImportPreview | null>(null);
  const [importFileName, setImportFileName] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderFilter, setOrderFilter] = useState<"all" | OrderStatus>("all");
  const [shareLink, setShareLink] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    const [currentGroup, currentProducts, currentOrders] = await Promise.all([
      getOwnedGroup(groupId, user.uid),
      listProducts(groupId),
      listOrdersWithItems(groupId),
    ]);
    setGroup(currentGroup);
    setProducts(currentProducts);
    setOrders(currentOrders);
    setName(currentGroup.name);
    setDescription(currentGroup.description);
    setDeadline(toTaiwanDateTimeInput(currentGroup.deadline));
    setPickupInfo(currentGroup.pickupInfo);
    setContactInfo(currentGroup.contactInfo);
    setOrderEta(currentGroup.orderEta);
    setProgressMessage(currentGroup.progressMessage);
  }, [groupId, user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      getOwnedGroup(groupId, user.uid),
      listProducts(groupId),
      listOrdersWithItems(groupId),
    ]).then(([currentGroup, currentProducts, currentOrders]) => {
      if (!active) return;
      setGroup(currentGroup);
      setProducts(currentProducts);
      setOrders(currentOrders);
      setName(currentGroup.name);
      setDescription(currentGroup.description);
      setDeadline(toTaiwanDateTimeInput(currentGroup.deadline));
      setPickupInfo(currentGroup.pickupInfo);
      setContactInfo(currentGroup.contactInfo);
      setOrderEta(currentGroup.orderEta);
      setProgressMessage(currentGroup.progressMessage);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : "讀取團購資料失敗。");
    });
    return () => {
      active = false;
    };
  }, [groupId, user]);

  const summary = useMemo(() => summarizePurchases(orders), [orders]);
  const activeOrders = useMemo(
    () => orders.filter(({ order }) => order.status === "active"),
    [orders],
  );
  const groupTotal = calculateOrderTotal(activeOrders.flatMap((entry) => entry.items));
  const visibleOrders = orders.filter(({ order }) => {
    const matchesStatus = orderFilter === "all" || order.status === orderFilter;
    const term = orderSearch.trim().toLocaleLowerCase();
    const matchesSearch = !term ||
      order.name.toLocaleLowerCase().includes(term) ||
      order.orderNumber.toLocaleLowerCase().includes(term);
    return matchesStatus && matchesSearch;
  });

  async function runAction(action: () => Promise<void>, successMessage?: string): Promise<boolean> {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      try {
        await loadData();
      } catch {
        throw new Error("操作已完成，但重新載入團購資料失敗，請重新整理確認。");
      }
      if (successMessage) setMessage(successMessage);
      return true;
    } catch (actionError) {
      setMessage("");
      setError(actionError instanceof Error ? actionError.message : "操作失敗，請稍後重試。");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function groupInput(): GroupInput {
    return {
      name,
      description,
      deadline: parseTaiwanDateTimeInput(deadline),
      pickupInfo,
      contactInfo,
    };
  }

  async function saveGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    await runAction(async () => {
      const input = groupInput();
      if (group?.status === "draft") {
        await saveGroupInput(groupId, user.uid, input);
      } else {
        await updatePublicDetails(groupId, user.uid, input);
      }
    }, "團購資料已儲存。");
  }

  async function publish() {
    if (!user) return;
    await runAction(async () => {
      const input = groupInput();
      await saveGroupInput(groupId, user.uid, input);
      await publishGroup(groupId, user.uid);
    }, "團購已發布，分享連結可以開始收單。");
  }

  function beginEditProduct(product: Product) {
    setProductId(product.id);
    setProductName(product.name);
    setProductDescription(product.description);
    setProductImageUrl(product.imageUrl);
    setVariants(product.variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      price: String(variant.price),
    })));
    setImageFile(null);
  }

  function resetProductForm() {
    setProductId("");
    setProductName("");
    setProductDescription("");
    setProductImageUrl("");
    setImageFile(null);
    setVariants([{ name: "單一規格", price: "0" }]);
  }

  function downloadImportTemplate() {
    const blob = new Blob([createProductCsvTemplate()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "團購商品匯入範本.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function previewImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setImportPreview(null);
    setImportFileName(file?.name ?? "");
    setError("");
    setMessage("");
    if (!file) return;
    if (!file.name.toLocaleLowerCase().endsWith(".csv")) {
      setError("請上傳 .csv 檔案。");
      return;
    }
    try {
      const bytes = await file.arrayBuffer();
      const csv = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      setImportPreview(parseProductCsv(csv));
    } catch {
      setError("CSV 無法解析或不是有效的 UTF-8 檔案，請重新上傳。");
    }
  }

  async function confirmImport() {
    if (!user || !importPreview || importPreview.errors.length > 0 || importPreview.products.length === 0) return;
    let importedMessage = "";
    const succeeded = await runAction(async () => {
      const result = await importDraftProducts(groupId, user.uid, importPreview.products);
      importedMessage = `已匯入 ${result.productCount} 項商品及 ${result.variantCount} 個規格。`;
    });
    if (succeeded || importedMessage) {
      setImportPreview(null);
      setImportFileName("");
    }
    if (importedMessage && !succeeded) setMessage(`${importedMessage}請重新整理頁面確認清單。`);
    else if (importedMessage) setMessage(importedMessage);
  }

  async function saveProductForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const id = productId || await createProductDocumentId(productName);
    let uploadedImageUrl = "";
    let productSaved = false;
    let cleanupWarning = "";
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (imageFile) uploadedImageUrl = await uploadProductImage(groupId, id, imageFile);
      const nextImageUrl = uploadedImageUrl || productImageUrl;
      await saveProduct(groupId, user.uid, {
        ...(productId ? { id: productId } : {}),
        name: productName,
        description: productDescription,
        imageUrl: nextImageUrl,
        variants: variants.map((variant) => ({
          ...(variant.id ? { id: variant.id } : {}),
          name: variant.name,
          price: Number(variant.price),
        })),
      });
      productSaved = true;
      if (uploadedImageUrl && productImageUrl && productImageUrl !== uploadedImageUrl) {
        try {
          await removeProductImage(productImageUrl);
        } catch {
          cleanupWarning = "商品已儲存，但舊圖片未能刪除；請稍後檢查 Storage。";
        }
      }
      await loadData();
      resetProductForm();
      setMessage(cleanupWarning || "商品已儲存。");
    } catch (saveError) {
      if (uploadedImageUrl && !productSaved) {
        try {
          await removeProductImage(uploadedImageUrl);
        } catch {
          setError("商品儲存失敗，且新圖片清理失敗；請稍後檢查 Storage。");
          setBusy(false);
          return;
        }
      }
      setError(productSaved
        ? "商品已儲存，但重新載入失敗；請重新整理頁面確認。"
        : saveError instanceof Error ? saveError.message : "商品儲存失敗。");
    } finally {
      setBusy(false);
    }
  }

  async function removeExistingProduct(product: Product) {
    if (!user || !window.confirm(`確定刪除「${product.name}」及其規格嗎？`)) return;
    await runAction(
      () => deleteProduct(groupId, user.uid, product),
      "商品已刪除。",
    );
  }

  async function copyShareLink() {
    const link = `${window.location.origin}/g/${groupId}`;
    setShareLink(link);
    try {
      await navigator.clipboard.writeText(link);
      setMessage("分享連結已複製。");
    } catch {
      setMessage("無法自動複製，請手動選取下方連結。");
    }
  }

  function exportPurchaseCsv() {
    const rows: Array<Array<string | number>> = [
      ["商品", "規格", "數量", "單價（元）", "小計（元）"],
      ...summary.map((row) => [row.productName, row.variantName, row.quantity, row.unitPrice, row.subtotal]),
      ["合計", "", summary.reduce((sum, row) => sum + row.quantity, 0), "", groupTotal],
    ];
    downloadCsv(`團購採購彙整-${groupId}.csv`, rows);
  }

  function exportOrderCsv() {
    const rows: Array<Array<string | number>> = [
      ["訂單編號", "姓名", "電子郵件", "電話", "商品", "規格", "數量", "單價（元）", "小計（元）", "訂單狀態", "備註"],
    ];
    for (const { order, items } of orders) {
      for (const item of items) {
        rows.push([
          order.orderNumber,
          order.name,
          order.email,
          order.phone,
          item.productName,
          item.variantName,
          item.quantity,
          item.unitPrice,
          item.subtotal,
          order.status === "active" ? "有效" : "已取消",
          order.note,
        ]);
      }
    }
    downloadCsv(`團購訂單明細-${groupId}.csv`, rows);
  }

  if (loading || !group) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        {error ? <p role="alert" className="notice-error">{error}</p> : <p>載入團購資料中…</p>}
        {!loading && !user && <button className="button-primary mt-4" onClick={() => router.push("/")}>前往登入</button>}
      </main>
    );
  }

  const isDraft = group.status === "draft";
  const effectiveStatus = getEffectiveGroupStatus(group);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      <Link className="text-sm font-semibold text-emerald-800 underline" href="/">← 我的團購</Link>
      <header className="mb-8 mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold">{group.name || "團購草稿"}</h1>
            <span className={`status status-${effectiveStatus}`}>{statusNames[effectiveStatus]}</span>
          </div>
          <p className="mt-2 text-sm text-slate-600">截止時間：{formatTaiwanDate(group.deadline)}</p>
        </div>
        {group.status !== "draft" && (
          <button type="button" className="button-secondary" onClick={copyShareLink}>複製團購連結</button>
        )}
      </header>

      {error && <p role="alert" className="notice-error mb-4">{error}</p>}
      {message && <p role="status" className="notice mb-4">{message}</p>}
      {shareLink && <input aria-label="團購分享連結" className="mb-5" readOnly value={shareLink} onFocus={(event) => event.target.select()} />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.65fr)]">
        <section className="space-y-6">
          <form className="panel space-y-4" onSubmit={saveGroup}>
            <div>
              <h2 className="text-xl font-bold">團購資訊</h2>
              <p className="mt-1 text-sm text-slate-600">
                {isDraft ? "先儲存草稿，檢查商品後再發布。" : "發布後只可調整說明、聯絡與取貨資訊。"}
              </p>
            </div>
            <div>
              <label htmlFor="group-name">團購名稱 *</label>
              <input id="group-name" maxLength={100} required disabled={!isDraft} value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div>
              <label htmlFor="group-description">團購說明 *</label>
              <textarea id="group-description" maxLength={2000} required rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
            </div>
            <div>
              <label htmlFor="group-deadline">截止時間（台灣時間）*</label>
              <input id="group-deadline" type="datetime-local" required disabled={!isDraft} value={deadline} onChange={(event) => setDeadline(event.target.value)} />
            </div>
            <div>
              <label htmlFor="pickup-info">取貨方式 *</label>
              <textarea id="pickup-info" maxLength={1000} required rows={2} value={pickupInfo} onChange={(event) => setPickupInfo(event.target.value)} />
            </div>
            <div>
              <label htmlFor="contact-info">團長聯絡資訊 *</label>
              <textarea id="contact-info" maxLength={500} required rows={2} value={contactInfo} onChange={(event) => setContactInfo(event.target.value)} />
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="button-secondary" disabled={busy}>儲存資料</button>
              {isDraft && (
                <button type="button" className="button-primary" disabled={busy} onClick={() => void publish()}>
                  發布團購
                </button>
              )}
            </div>
          </form>

          <section className="panel">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">商品與規格</h2>
                <p className="mt-1 text-sm text-slate-600">{isDraft ? "發布後商品名稱、規格與價格會鎖定。" : "商品與價格已鎖定。"}</p>
              </div>
              <span className="text-sm text-slate-600">{products.length} 項商品</span>
            </div>
            {products.length === 0 ? (
              <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">尚未新增商品。</p>
            ) : (
              <div className="mt-5 space-y-3">
                {products.map((product) => (
                  <article key={product.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 p-4">
                    {product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={product.imageUrl} alt="" className="h-16 w-16 rounded-lg object-cover" />
                    ) : (
                      <div className="grid h-16 w-16 place-items-center rounded-lg bg-emerald-50 text-2xl" aria-hidden="true">🧺</div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold">{product.name}</h3>
                      <p className="text-sm text-slate-600">{product.description || "無商品說明"}</p>
                      <p className="mt-1 text-sm">
                        {product.variants.map((variant) => `${variant.name} ${formatTwd(variant.price)}`).join(" · ")}
                      </p>
                    </div>
                    {isDraft && (
                      <div className="flex gap-2">
                        <button className="button-secondary" type="button" onClick={() => beginEditProduct(product)}>編輯</button>
                        <button className="button-secondary" type="button" disabled={busy} onClick={() => void removeExistingProduct(product)}>刪除</button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          {isDraft && (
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
                    <button type="button" className="button-secondary" disabled={busy} onClick={() => {
                      setImportPreview(null);
                      setImportFileName("");
                    }}>
                      取消
                    </button>
                  </div>
                </div>
              ) : null}
            </section>
          )}

          {isDraft && (
            <form className="panel space-y-4" onSubmit={saveProductForm}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xl font-bold">{productId ? "編輯商品" : "新增商品"}</h2>
                {productId && <button type="button" className="text-sm underline" onClick={resetProductForm}>取消編輯</button>}
              </div>
              <div>
                <label htmlFor="product-name">商品名稱 *</label>
                <input id="product-name" maxLength={100} required value={productName} onChange={(event) => setProductName(event.target.value)} />
              </div>
              <div>
                <label htmlFor="product-description">商品說明</label>
                <textarea id="product-description" maxLength={1000} rows={2} value={productDescription} onChange={(event) => setProductDescription(event.target.value)} />
              </div>
              <div>
                <label htmlFor="product-image-file">或上傳圖片（JPEG／PNG／WebP，5 MB 以內）</label>
                <input id="product-image-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event: ChangeEvent<HTMLInputElement>) => setImageFile(event.target.files?.[0] ?? null)} />
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-semibold">規格與價格 *</h3>
                  <button type="button" className="text-sm font-semibold text-emerald-800 underline" onClick={() => setVariants((current) => [...current, { name: "", price: "0" }])}>
                    ＋ 新增規格
                  </button>
                </div>
                {variants.map((variant, index) => (
                  <div key={variant.id ?? `variant-${index}`} className="grid gap-3 sm:grid-cols-[1fr_10rem_auto]">
                    <div>
                      <label htmlFor={`variant-name-${index}`}>規格名稱</label>
                      <input id={`variant-name-${index}`} required maxLength={50} value={variant.name} onChange={(event) => setVariants((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, name: event.target.value } : item))} />
                    </div>
                    <div>
                      <label htmlFor={`variant-price-${index}`}>售價（元）</label>
                      <input id={`variant-price-${index}`} type="number" min={0} step={1} required value={variant.price} onChange={(event) => setVariants((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, price: event.target.value } : item))} />
                    </div>
                    <button type="button" disabled={variants.length === 1} className="self-end rounded-lg border px-3 py-2 text-sm disabled:opacity-40" aria-label={`刪除規格 ${index + 1}`} onClick={() => setVariants((current) => current.filter((_, currentIndex) => currentIndex !== index))}>
                      移除
                    </button>
                  </div>
                ))}
              </div>
              <button type="submit" className="button-primary" disabled={busy}>儲存商品</button>
            </form>
          )}
        </section>

        <aside className="space-y-6">
          <section className="panel">
            <h2 className="text-xl font-bold">訂單概況</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-emerald-50 p-4">
                <p className="text-sm text-slate-600">有效訂單</p>
                <p className="mt-1 text-2xl font-bold">{activeOrders.length}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-4">
                <p className="text-sm text-slate-600">有效總額</p>
                <p className="mt-1 text-xl font-bold">{formatTwd(groupTotal)}</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">{effectiveStatus === "open" ? "暫定統計" : "最終統計"}；已取消訂單不計入。</p>
            <div className="mt-5 space-y-2">
              <button type="button" className="button-secondary w-full" disabled={summary.length === 0} onClick={exportPurchaseCsv}>匯出採購彙整 CSV</button>
              <button type="button" className="button-secondary w-full" disabled={orders.length === 0} onClick={exportOrderCsv}>匯出訂單明細 CSV</button>
            </div>
            {group.status === "open" && (
              <button type="button" className="button-primary mt-5 w-full" disabled={busy} onClick={() => {
                if (window.confirm("結單後團員將無法新增、修改或取消訂單，確定結單嗎？")) {
                  void runAction(() => closeGroup(groupId, user!.uid), "團購已結單。");
                }
              }}>
                提前結單
              </button>
            )}
          </section>

          <section className="panel">
            <h2 className="text-xl font-bold">採購彙整</h2>
            {summary.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600">目前沒有有效訂單。</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[22rem] text-left text-sm">
                  <thead><tr className="border-b text-slate-500"><th className="py-2">商品／規格</th><th className="py-2 text-right">數量</th><th className="py-2 text-right">小計</th></tr></thead>
                  <tbody>
                    {summary.map((row) => (
                      <tr key={`${row.productName}-${row.variantName}-${row.unitPrice}`} className="border-b border-slate-100">
                        <td className="py-3"><span className="font-medium">{row.productName}</span><span className="block text-xs text-slate-500">{row.variantName} · {formatTwd(row.unitPrice)}／份</span></td>
                        <td className="py-3 text-right">{row.quantity}</td>
                        <td className="py-3 text-right">{formatTwd(row.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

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
                <select id="order-filter" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3" value={orderFilter} onChange={(event) => setOrderFilter(event.target.value as "all" | OrderStatus)}>
                  <option value="all">全部</option>
                  <option value="active">有效</option>
                  <option value="cancelled">已取消</option>
                </select>
              </div>
            </div>
            {visibleOrders.length === 0 ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">目前沒有符合條件的訂單。</p>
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
                    <p className="mt-3 text-sm font-semibold">{formatTwd(calculateOrderTotal(items))}</p>
                    <p className="mt-1 text-xs text-slate-500">更新：{formatTaiwanDate(order.updatedAt)}</p>
                    <details className="mt-3 text-sm">
                      <summary className="cursor-pointer font-semibold text-emerald-800">查看聯絡資料與明細</summary>
                      <p className="mt-2 text-slate-700">Email：{order.email || "未提供"}　電話：{order.phone || "未提供"}</p>
                      {order.note && <p className="mt-1 whitespace-pre-wrap text-slate-700">備註：{order.note}</p>}
                      <ul className="mt-2 space-y-1 text-slate-600">
                        {items.map((item) => <li key={item.id}>{item.productName}／{item.variantName} × {item.quantity} = {formatTwd(item.subtotal)}</li>)}
                      </ul>
                    </details>
                  </article>
                ))}
              </div>
            )}
          </section>

          {(group.status === "closed" || group.status === "ordered") && (
            <form className="panel space-y-4" onSubmit={(event) => {
              event.preventDefault();
              if (group.status === "closed" && !window.confirm("確認已向店家下單，並通知團員目前進度嗎？")) return;
              void runAction(
                () => markGroupOrdered(groupId, user!.uid, orderEta, progressMessage),
                "團購進度已更新。",
              );
            }}>
              <div>
                <h2 className="text-xl font-bold">{group.status === "ordered" ? "更新到貨進度" : "標記已向店家下單"}</h2>
                <p className="mt-1 text-sm text-slate-600">團員可以在公開頁查看最新進度。</p>
              </div>
              <div>
                <label htmlFor="order-eta">預計到貨時間</label>
                <input id="order-eta" maxLength={120} value={orderEta} onChange={(event) => setOrderEta(event.target.value)} placeholder="例如：下週三" />
              </div>
              <div>
                <label htmlFor="progress-message">到貨及取貨說明</label>
                <textarea id="progress-message" maxLength={1000} rows={3} value={progressMessage} onChange={(event) => setProgressMessage(event.target.value)} />
              </div>
              <button type="submit" className="button-primary w-full" disabled={busy}>
                {group.status === "ordered" ? "儲存進度" : "確認已向店家下單"}
              </button>
            </form>
          )}
        </aside>
      </div>
    </main>
  );
}
