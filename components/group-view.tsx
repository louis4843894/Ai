import { useState } from "react";
import { MarketBasket } from "@/components/market-basket";
import { formatTwd, type CartItem, type Product, type PublicGroup } from "@/lib/group-buy-domain";

type GroupIntroProps = Pick<PublicGroup, "name" | "description" | "pickupInfo" | "contactInfo"> & {
  status: string;
  statusLabel: string;
  deadlineText: string;
  progress?: Pick<PublicGroup, "orderEta" | "progressMessage">;
  preview?: boolean;
};

/** Group details as members see them. The organizer's draft preview reuses it. */
export function GroupIntro({ name, description, pickupInfo, contactInfo, status, statusLabel, deadlineText, progress, preview = false }: GroupIntroProps) {
  const Title = preview ? "h3" : "h1";
  return (
    <header>
      <div className="band band-lift overflow-hidden">
        <div className="page-width grid items-end gap-6 pt-8 md:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="min-w-0 md:pb-8">
            <span className={`status status-${status}`}>{statusLabel}</span>
            <Title className="mt-4 text-3xl font-bold sm:text-5xl">{name}</Title>
            <p className="mt-4 max-w-2xl whitespace-pre-wrap break-words text-emerald-50/90 sm:text-lg">{description}</p>
          </div>
          <MarketBasket className="hidden w-full md:block" />
        </div>
      </div>
      <div className="page-width lift">
        <div className="panel">
          <div className="grid gap-5 sm:grid-cols-3">
            <div><p className="text-sm font-semibold text-[var(--green)]">收單截止</p><p className="mt-1 font-semibold">{deadlineText}</p></div>
            <div><p className="text-sm font-semibold text-[var(--green)]">取貨方式</p><p className="mt-1 whitespace-pre-wrap text-sm">{pickupInfo}</p></div>
            <div><p className="text-sm font-semibold text-[var(--green)]">團長聯絡</p><p className="mt-1 whitespace-pre-wrap text-sm">{contactInfo}</p></div>
          </div>
          {progress && (progress.orderEta || progress.progressMessage) && (
            <div className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-950">
              <p className="font-bold">團購進度</p>
              {progress.orderEta && <p className="mt-1">預計到貨：{progress.orderEta}</p>}
              {progress.progressMessage && <p className="mt-1 whitespace-pre-wrap">{progress.progressMessage}</p>}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

interface ProductCardsProps {
  products: Product[];
  disabled: boolean;
  cart?: CartItem[];
  onAdd?: (product: Product, variantId: string) => void;
}

export function ProductCards({ products, disabled, cart, onAdd }: ProductCardsProps) {
  if (products.length === 0) return <p className="panel text-slate-600">目前沒有可選購的商品。</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((product) => <ProductCard key={product.id} product={product} disabled={disabled} cart={cart} onAdd={onAdd} />)}
    </div>
  );
}

function ProductCard({ product, disabled, cart, onAdd }: Omit<ProductCardsProps, "products"> & { product: Product }) {
  const [variantId, setVariantId] = useState("");
  // Also covers a draft preview that stays open while the chosen variant is removed.
  const selected = product.variants.find((variant) => variant.id === variantId) ?? product.variants.at(0);
  const inCart = cart?.find((item) => item.productId === product.id && item.variantId === selected?.id);
  return (
    <article className="panel flex flex-col">
      {product.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.imageUrl} alt={product.name} className="-mx-[1.15rem] -mt-[1.15rem] mb-4 h-52 w-[calc(100%+2.3rem)] max-w-none rounded-t-[1.2rem] object-cover sm:-mx-[1.6rem] sm:-mt-[1.6rem] sm:w-[calc(100%+3.2rem)]" />
      ) : (
        <div className="-mx-[1.15rem] -mt-[1.15rem] mb-4 grid h-36 place-items-center rounded-t-[1.2rem] bg-[var(--leaf)] text-6xl sm:-mx-[1.6rem] sm:-mt-[1.6rem]" aria-hidden="true">🧺</div>
      )}
      <h3 className="text-xl font-bold">{product.name}</h3>
      {product.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{product.description}</p>}
      <div className="mt-4">
        <label htmlFor={`variant-${product.id}`}>選擇規格</label>
        <select id={`variant-${product.id}`} value={selected?.id ?? ""} onChange={(event) => setVariantId(event.target.value)}>
          {product.variants.map((variant) => (
            <option key={variant.id} value={variant.id}>{variant.name} — {formatTwd(variant.price)}</option>
          ))}
        </select>
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 pt-4">
        <div>
          <p className="text-xl font-bold tabular-nums">{selected ? formatTwd(selected.price) : "尚無規格"}</p>
          {/* On a phone the cart and its messages are off-screen, so the card itself shows that a tap worked. */}
          {inCart && <p className="text-sm font-semibold text-[var(--green)]">已選 {inCart.quantity} 份</p>}
        </div>
        <button type="button" className="button-primary" disabled={disabled || !selected} onClick={() => selected && onAdd?.(product, selected.id)}>
          加入清單
        </button>
      </div>
    </article>
  );
}
