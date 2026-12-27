"use client";

import { createProductImage } from "@/lib/product-image";
import { userMessage } from "@/lib/user-message";
import { ChangeEvent, FormEvent, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { ErrorNotice } from "@/components/error-notice";
import { DraftPreview } from "./draft-preview";
import { GroupInformationForm } from "./group-information-form";
import { OrderList, OrderOverview, PurchaseSummaryTable } from "./order-panels";
import { ProductCsvPanel } from "./product-csv-panel";
import { ProductEditor, ProductList, type ProductFormVariant } from "./product-editor";
import {
  cancelMemberOrder,
  closeGroup,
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
  formatOrderTotal,
  formatTaiwanDate,
  getEffectiveGroupStatus,
  parseTaiwanDateTimeInput,
  summarizePurchases,
  toTaiwanDateTimeInput,
  type Group,
  type OrderStatus,
  type OrderWithItems,
  type Product,
} from "@/lib/group-buy-domain";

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

function fetchGroupManagementData(groupId: string, ownerUid: string) {
  return Promise.all([
    getOwnedGroup(groupId, ownerUid),
    listProducts(groupId),
    listOrdersWithItems(groupId),
  ]);
}

export default function GroupManagementPage() {
  const { user } = useAuth();
  return (
    <Suspense fallback={<main className="page-shell"><p className="notice">載入團購管理頁面…</p></main>}>
      <GroupManagementContent key={user?.uid ?? "signed-out"} />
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
  const [previewing, setPreviewing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const applyGroupData = useCallback(([currentGroup, currentProducts, currentOrders]: Awaited<ReturnType<typeof fetchGroupManagementData>>) => {
    setGroup(currentGroup);
    setProducts(currentProducts);
    setOrders(currentOrders);
  }, []);

  async function loadData() {
    if (user) applyGroupData(await fetchGroupManagementData(groupId, user.uid));
  }

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchGroupManagementData(groupId, user.uid).then((loaded) => {
      if (!active) return;
      applyGroupData(loaded);
      // Fill the forms only once. Later reloads must not replace text that is not saved yet.
      const [currentGroup] = loaded;
      setName(currentGroup.name);
      setDescription(currentGroup.description);
      setDeadline(toTaiwanDateTimeInput(currentGroup.deadline));
      setPickupInfo(currentGroup.pickupInfo);
      setContactInfo(currentGroup.contactInfo);
      setOrderEta(currentGroup.orderEta);
      setProgressMessage(currentGroup.progressMessage);
    }).catch((loadError: unknown) => {
      if (active) setError(userMessage(loadError, "讀取團購資料失敗。"));
    });
    return () => {
      active = false;
    };
  }, [applyGroupData, groupId, user]);

  const activeOrders = useMemo(
    () => orders.filter(({ order }) => order.status === "active"),
    [orders],
  );
  // Orders stored before the quantity limit can be too large to add up. Only the totals may fail, not the page.
  const { summary, groupTotal } = useMemo(() => {
    try {
      return {
        summary: summarizePurchases(orders),
        groupTotal: calculateOrderTotal(activeOrders.flatMap((entry) => entry.items)),
      };
    } catch {
      return { summary: [], groupTotal: null };
    }
  }, [activeOrders, orders]);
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
      setError(userMessage(actionError, "操作失敗，請稍後重試。"));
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
    // Products are locked after publishing, so anything not saved yet could never be added.
    const unsavedProduct = productId || productName.trim() || importPreview;
    if (unsavedProduct && !window.confirm("還有商品沒有儲存或確認匯入，發布後就不能再新增或修改商品。確定要發布嗎？")) return;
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
    // Browsers ignore choosing the same file twice, even after its content was corrected.
    event.target.value = "";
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
    if (!user || busy) return;
    let productSaved = false;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const imageUrl = imageFile ? await createProductImage(imageFile) : productImageUrl;
      await saveProduct(groupId, user.uid, {
        ...(productId ? { id: productId } : {}),
        name: productName,
        description: productDescription,
        imageUrl,
        variants: variants.map((variant) => ({
          ...(variant.id ? { id: variant.id } : {}),
          name: variant.name,
          price: Number(variant.price),
        })),
      });
      productSaved = true;
      await loadData();
      resetProductForm();
      setMessage("商品已儲存。");
    } catch (saveError) {
      setError(productSaved
        ? "商品已儲存，但重新載入失敗；請重新整理頁面確認。"
        : userMessage(saveError, "商品儲存失敗。"));
    } finally {
      setBusy(false);
    }
  }

  async function removeExistingProduct(product: Product) {
    if (!user || !window.confirm(`確定刪除「${product.name}」及其規格嗎？`)) return;
    const deleted = await runAction(
      () => deleteProduct(groupId, user.uid, product),
      "商品已刪除。",
    );
    if (deleted && product.id === productId) resetProductForm();
  }

  async function cancelOrder({ order, items }: OrderWithItems) {
    if (!window.confirm(`確定取消「${order.name}」的訂單（${formatOrderTotal(items)}）嗎？取消後不能恢復，也不列入採購彙整。團員會在自己的訂單頁看到已取消。`)) return;
    await runAction(() => cancelMemberOrder(groupId, order.id, order.version), "訂單已取消。");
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
    if (groupTotal === null) return;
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

  if (loading || !user || !group || group.ownerUid !== user.uid || group.id !== groupId) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        {error ? <p role="alert" className="notice-error">{error}</p> : <p>{!loading && !user ? "請先登入再管理團購。" : "載入團購資料中…"}</p>}
        {!loading && !user && <button className="button-primary mt-4" onClick={() => router.push("/")}>前往登入</button>}
      </main>
    );
  }

  const isDraft = group.status === "draft";
  const effectiveStatus = getEffectiveGroupStatus(group);

  return (
    <main className="pb-24">
      <header className="band band-lift">
        <div className="page-width pt-6">
          <Link className="text-sm font-semibold text-emerald-50 underline underline-offset-4" href="/">← 我的團購</Link>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="min-w-0 text-3xl font-bold sm:text-4xl">{group.name || "團購草稿"}</h1>
                <span className={`status status-${effectiveStatus}`}>{statusNames[effectiveStatus]}</span>
              </div>
              <p className="mt-2 text-emerald-50/85">截止時間：{formatTaiwanDate(group.deadline)}</p>
            </div>
            {isDraft ? (
              <button type="button" className="button-secondary" aria-expanded={previewing} onClick={() => setPreviewing(!previewing)}>{previewing ? "關閉預覽" : "預覽團購頁"}</button>
            ) : (
              <button type="button" className="button-accent" onClick={copyShareLink}>複製團購連結</button>
            )}
          </div>
          {isDraft && (
            <ol className="steps mt-6" aria-label="開團步驟">
              {([
                ["填好並儲存團購資訊", Boolean(group.name && group.description && group.pickupInfo && group.contactInfo)],
                ["至少加入一項商品", products.length > 0],
                ["發布並分享連結", false],
              ] as const).map(([label, done], index) => (
                <li key={label} data-done={done}><span aria-hidden="true">{done ? "✓" : index + 1}</span>{label}{done && <em className="sr-only">（完成）</em>}</li>
              ))}
            </ol>
          )}
        </div>
      </header>

      <div className="page-width lift">

        {error && <ErrorNotice message={error} />}
        {message && <p role="status" className="notice mb-4">{message}</p>}
        {shareLink && <input aria-label="團購分享連結" className="mb-5" readOnly value={shareLink} onFocus={(event) => event.target.select()} />}

        {isDraft && previewing && <DraftPreview fields={{ name, description, deadline, pickupInfo, contactInfo }} products={products} />}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.6fr)]">
          <section className="min-w-0 space-y-6">
            <GroupInformationForm
              isDraft={isDraft} busy={busy} fields={{ name, description, deadline, pickupInfo, contactInfo }}
              setName={setName} setDescription={setDescription} setDeadline={setDeadline}
              setPickupInfo={setPickupInfo} setContactInfo={setContactInfo} saveGroup={saveGroup} publish={publish}
            />
            <ProductList products={products} isDraft={isDraft} busy={busy} beginEditProduct={beginEditProduct} removeExistingProduct={removeExistingProduct} />
            {isDraft && (
              <>
                <ProductCsvPanel
                  busy={busy} importFileName={importFileName} importPreview={importPreview}
                  downloadImportTemplate={downloadImportTemplate} previewImport={previewImport} confirmImport={confirmImport}
                  cancelImport={() => {
                    setImportPreview(null);
                    setImportFileName("");
                  }}
                />
                <ProductEditor
                  busy={busy} productId={productId} productName={productName} productDescription={productDescription}
                  imageUrl={productImageUrl} imageFile={imageFile} variants={variants} setProductName={setProductName} setProductDescription={setProductDescription}
                  setImageFile={setImageFile} removeImage={() => { setImageFile(null); setProductImageUrl(""); }} setVariants={setVariants} resetProductForm={resetProductForm} saveProductForm={saveProductForm}
                />
              </>
            )}
          </section>

          <aside className="min-w-0 space-y-6">
            <OrderOverview
              activeOrderCount={activeOrders.length} orderCount={orders.length} groupTotal={groupTotal}
              effectiveStatus={effectiveStatus} summary={summary} busy={busy}
              exportPurchaseCsv={exportPurchaseCsv} exportOrderCsv={exportOrderCsv}
              onClose={() => {
                if (window.confirm("結單後訂單不能再新增、修改或取消，你也不能再取消團員的訂單。確定結單嗎？")) {
                  void runAction(() => closeGroup(groupId, user!.uid), "團購已結單。");
                }
              }}
            />
            <PurchaseSummaryTable summary={summary} groupTotal={groupTotal} />
            <OrderList
              visibleOrders={visibleOrders} orderSearch={orderSearch} orderFilter={orderFilter}
              setOrderSearch={setOrderSearch} setOrderFilter={setOrderFilter}
              canCancel={effectiveStatus === "open"} busy={busy} cancelOrder={cancelOrder}
            />

            {(effectiveStatus === "closed" || effectiveStatus === "ordered") && (
              <form className="panel space-y-4" onSubmit={(event) => {
                event.preventDefault();
                if (group.status !== "ordered" && !window.confirm("確認已向店家下單，並通知團員目前進度嗎？")) return;
                void runAction(
                  () => markGroupOrdered(groupId, user!.uid, orderEta, progressMessage),
                  "團購進度已更新。",
                );
              }}>
                <div>
                  <h2 className="text-xl font-bold">{group.status === "ordered" ? "更新到貨進度" : "標記已向店家下單"}</h2>
                  <p className="mt-1 text-sm text-slate-600">團員可以在公開頁查看最新進度。</p>
                  {group.orderedAt && <p className="mt-1 text-sm text-slate-600">下單時間：{formatTaiwanDate(group.orderedAt)}</p>}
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
      </div>
    </main>
  );
}
