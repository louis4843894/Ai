import { formatTwd, maxPrice, maxProductNameLength, maxVariantNameLength, type Product } from "@/lib/group-buy-domain";
import { ProductPhotoAssist } from "./product-photo-assist";
import { useEffect, useRef, type Dispatch, type FormEvent, type SetStateAction } from "react";

interface ProductListProps {
  products: Product[];
  isDraft: boolean;
  busy: boolean;
  beginEditProduct: (product: Product) => void;
  removeExistingProduct: (product: Product) => Promise<void>;
}

export function ProductList({ products, isDraft, busy, beginEditProduct, removeExistingProduct }: ProductListProps) {
  return (
    <section className="panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">商品與規格</h2>
          <p className="mt-1 text-sm text-slate-600">{isDraft ? "發布後商品名稱、規格與價格會鎖定。" : "商品與價格已鎖定。"}</p>
        </div>
        <span className="text-sm text-slate-600">{products.length} 項商品</span>
      </div>
      {products.length === 0 ? (
        <p className="empty mt-5">尚未新增商品。</p>
      ) : (
        <div className="mt-5 space-y-3">
          {products.map((product) => (
            <article key={product.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 p-4">
              {product.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.imageUrl} alt="" className="h-16 w-16 rounded-lg object-cover" />
              ) : (
                <div className="grid h-16 w-16 place-items-center rounded-lg bg-[var(--leaf)] text-2xl" aria-hidden="true">🧺</div>
              )}
              <div className="min-w-0 flex-1 basis-40">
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
  );
}

function ProductImagePreview({ file, url }: { file: File | null; url: string }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!file || !image.current) return;
    const fileUrl = URL.createObjectURL(file);
    image.current.src = fileUrl;
    return () => URL.revokeObjectURL(fileUrl);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={image} src={file ? undefined : url} alt="商品圖片預覽" className="h-20 w-20 rounded-xl border border-slate-200 object-cover" />;
}

export interface ProductFormVariant {
  id?: string;
  name: string;
  price: string;
}

interface ProductEditorProps {
  busy: boolean;
  productId: string;
  productName: string;
  productDescription: string;
  imageUrl: string;
  imageFile: File | null;
  variants: ProductFormVariant[];
  setProductName: (value: string) => void;
  setProductDescription: (value: string) => void;
  setImageFile: (file: File | null) => void;
  removeImage: () => void;
  setVariants: Dispatch<SetStateAction<ProductFormVariant[]>>;
  resetProductForm: () => void;
  saveProductForm: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}

export function ProductEditor({
  busy, productId, productName, productDescription, imageUrl, imageFile, variants, setProductName, setProductDescription, setImageFile, removeImage,
  setVariants, resetProductForm, saveProductForm,
}: ProductEditorProps) {
  const imageInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!imageFile && imageInput.current) imageInput.current.value = "";
  }, [imageFile]);

  return (
    <form className="panel space-y-4" onSubmit={saveProductForm}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{productId ? "編輯商品" : "新增商品"}</h2>
        {productId && <button type="button" className="button-quiet" onClick={resetProductForm}>取消編輯</button>}
      </div>
      <ProductPhotoAssist
        key={productId}
        disabled={busy}
        onApply={(suggestion, photo) => {
          if (!imageFile) setImageFile(photo);
          setProductName(suggestion.name);
          setProductDescription(suggestion.description);
          const { price } = suggestion;
          if (price !== null) setVariants((current) => current.map((item, index) => index === 0 ? { ...item, price: String(price) } : item));
        }}
      />
      <div>
        <label htmlFor="product-name">商品名稱 *</label>
        <input id="product-name" maxLength={maxProductNameLength} required value={productName} onChange={(event) => setProductName(event.target.value)} />
      </div>
      <div>
        <label htmlFor="product-description">商品說明</label>
        <textarea id="product-description" maxLength={1000} rows={2} value={productDescription} onChange={(event) => setProductDescription(event.target.value)} />
      </div>
      <div>
        <label htmlFor="product-image-file">上傳商品圖片（JPEG／PNG／WebP，5 MB 以內）</label>
        <input ref={imageInput} id="product-image-file" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => setImageFile(event.target.files?.[0] ?? null)} />
        {(imageFile || imageUrl) && (
          <div className="mt-3 flex items-center gap-3">
            <ProductImagePreview key={imageFile ? "file" : "saved"} file={imageFile} url={imageUrl} />
            <button type="button" className="button-quiet danger" disabled={busy} onClick={removeImage}>移除圖片</button>
          </div>
        )}
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">規格與價格 *</h3>
          <button type="button" className="button-quiet" onClick={() => setVariants((current) => [...current, { name: "", price: "0" }])}>
            ＋ 新增規格
          </button>
        </div>
        {variants.map((variant, index) => (
          <div key={variant.id ?? `variant-${index}`} className="grid gap-3 sm:grid-cols-[1fr_10rem_auto]">
            <div>
              <label htmlFor={`variant-name-${index}`}>規格名稱</label>
              <input id={`variant-name-${index}`} required maxLength={maxVariantNameLength} value={variant.name} onChange={(event) => setVariants((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, name: event.target.value } : item))} />
            </div>
            <div>
              <label htmlFor={`variant-price-${index}`}>售價（元）</label>
              <input id={`variant-price-${index}`} type="number" min={0} max={maxPrice} step={1} required value={variant.price} onChange={(event) => setVariants((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, price: event.target.value } : item))} />
            </div>
            <button type="button" disabled={variants.length === 1} className="button-quiet danger justify-self-start sm:self-end" aria-label={`刪除規格 ${index + 1}`} onClick={() => setVariants((current) => current.filter((_, currentIndex) => currentIndex !== index))}>
              移除
            </button>
          </div>
        ))}
      </div>
      <button type="submit" className="button-primary" disabled={busy}>儲存商品</button>
    </form>
  );
}
