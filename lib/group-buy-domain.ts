export type GroupStatus = "draft" | "open" | "closed" | "ordered";
export type OrderStatus = "active" | "cancelled";

export interface TimestampValue {
  toMillis(): number;
  toDate(): Date;
}

export interface Group {
  id: string;
  ownerUid: string;
  name: string;
  description: string;
  deadline: TimestampValue;
  pickupInfo: string;
  contactInfo: string;
  status: GroupStatus;
  orderEta: string;
  progressMessage: string;
  hidden: boolean;
  orderedAt: TimestampValue | null;
  createdAt: TimestampValue;
  updatedAt: TimestampValue;
}

export interface PublicGroup {
  id: string;
  name: string;
  description: string;
  deadline: TimestampValue;
  pickupInfo: string;
  contactInfo: string;
  status: Exclude<GroupStatus, "draft">;
  orderEta: string;
  progressMessage: string;
  /** Null for groups published before price lists existed. */
  priceList: PriceList | null;
  updatedAt: TimestampValue;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  variants: Variant[];
}

export interface Variant {
  id: string;
  name: string;
  price: number;
  createdAt?: TimestampValue;
}

/** Names and prices fixed at publishing, by product ID and variant ID. Orders are checked against it. */
export type PriceList = Record<string, { name: string; variants: Record<string, Variant> }>;

export interface Order {
  id: string;
  groupId: string;
  orderNumber: string;
  name: string;
  email: string;
  phone: string;
  note: string;
  searchName: string;
  status: OrderStatus;
  version: number;
  createdAt: TimestampValue;
  updatedAt: TimestampValue;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  variantId: string;
  variantName: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface OrderWithItems {
  order: Order;
  items: OrderItem[];
}

export interface PurchaseSummaryRow {
  productName: string;
  variantName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

// Firestore Rules enforce the same limits.
export const maxProductNameLength = 100;
export const maxVariantNameLength = 50;
export const maxOrderQuantity = 9_999;
export const maxPrice = 9_999_999;
export const priceRange = `0 到 ${maxPrice.toLocaleString("en-US")} 的整數`;

export function isValidEmail(email: string): boolean {
  return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email);
}

export function isValidPrice(price: number): boolean {
  return Number.isSafeInteger(price) && price >= 0 && price <= maxPrice;
}

export function isValidProductLabel(value: string): boolean {
  return value.trim().length > 0;
}

export function productLabelKey(value: string): string {
  return value.trim().toLowerCase();
}

// Callers handle missing variants separately so their existing error messages stay specific.
export function areProductVariantsValid(variants: ReadonlyArray<{ name: string; price: number }>): boolean {
  const names = new Set<string>();
  for (const variant of variants) {
    const key = productLabelKey(variant.name);
    if (!isValidProductLabel(variant.name) || !isValidPrice(variant.price) || names.has(key)) {
      return false;
    }
    names.add(key);
  }
  return true;
}

// The price list is stored inside the public group document, which Firestore limits to 1 MiB.
const maxPriceListBytes = 900_000;

export function createPriceList(products: Product[]) {
  const priceList = Object.fromEntries(products.map((product) => [product.id, {
    name: product.name,
    variants: Object.fromEntries(product.variants.map(({ id, name, price }) => [id, { name, price }])),
  }]));
  if (new TextEncoder().encode(JSON.stringify(priceList)).length > maxPriceListBytes) {
    throw new Error("商品與規格太多，一個團購放不下。請拆成兩個以上的團購再發布。");
  }
  return priceList;
}

export function isValidQuantity(quantity: number): boolean {
  return Number.isSafeInteger(quantity) && quantity > 0 && quantity <= maxOrderQuantity;
}

/** Reads a quantity field. Blank is 0, too large becomes the limit, and other invalid text is null. */
export function parseQuantityInput(rawValue: string): number | null {
  if (!rawValue) return 0;
  const quantity = Math.min(Number(rawValue), maxOrderQuantity);
  return isValidQuantity(quantity) ? quantity : null;
}

export function mergeCartItems(items: CartItem[]): CartItem[] {
  const merged = new Map<string, CartItem>();

  for (const item of items) {
    const key = `${item.productId}:${item.variantId}`;
    const quantity = (merged.get(key)?.quantity ?? 0) + item.quantity;
    if (!isValidQuantity(item.quantity) || !isValidQuantity(quantity)) {
      throw new Error(`每項商品的數量必須是 1 到 ${maxOrderQuantity.toLocaleString("en-US")} 的整數。`);
    }
    merged.set(key, { ...item, quantity });
  }

  return [...merged.values()];
}

export function calculateSubtotal(unitPrice: number, quantity: number): number {
  // Groups published before the price limit can hold higher prices, and members may still order.
  if (!Number.isSafeInteger(unitPrice) || unitPrice < 0 || !isValidQuantity(quantity)) {
    throw new Error("單價或數量不正確。");
  }
  const subtotal = unitPrice * quantity;
  if (!Number.isSafeInteger(subtotal)) throw new Error("金額超出可計算範圍。");
  return subtotal;
}

export function calculateOrderTotal(items: OrderItem[]): number {
  const total = items.reduce((sum, item) => sum + item.subtotal, 0);
  if (!Number.isSafeInteger(total)) throw new Error("總金額超出可計算範圍。");
  return total;
}

/** For display: a stored order too large to add up must not stop the whole page from rendering. */
export function formatOrderTotal(items: OrderItem[]): string {
  try {
    return formatTwd(calculateOrderTotal(items));
  } catch {
    return "金額過大，無法計算";
  }
}

export function isRegistrationOpen(group: Pick<Group | PublicGroup, "status" | "deadline">, now = Date.now()): boolean {
  return group.status === "open" && now < group.deadline.toMillis();
}

export function getEffectiveGroupStatus(
  group: Pick<Group | PublicGroup, "status" | "deadline">,
  now = Date.now(),
): GroupStatus {
  if (group.status === "open" && now >= group.deadline.toMillis()) return "closed";
  return group.status;
}

export function summarizePurchases(
  orders: Array<{ order: Pick<Order, "status">; items: OrderItem[] }>,
): PurchaseSummaryRow[] {
  const rows = new Map<string, PurchaseSummaryRow>();

  for (const { order, items } of orders) {
    if (order.status !== "active") continue;
    for (const item of items) {
      const key = `${item.productName}\u0000${item.variantName}\u0000${item.unitPrice}`;
      const current = rows.get(key);
      if (current) {
        const quantity = current.quantity + item.quantity;
        const subtotal = current.subtotal + item.subtotal;
        if (!Number.isSafeInteger(quantity) || !Number.isSafeInteger(subtotal)) {
          throw new Error("彙整數量或金額超出可計算範圍。");
        }
        current.quantity = quantity;
        current.subtotal = subtotal;
      } else {
        rows.set(key, {
          productName: item.productName,
          variantName: item.variantName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          subtotal: item.subtotal,
        });
      }
    }
  }

  return [...rows.values()].sort((left, right) =>
    `${left.productName}\u0000${left.variantName}`.localeCompare(
      `${right.productName}\u0000${right.variantName}`,
      "zh-Hant",
    ),
  );
}

export function formatTwd(value: number): string {
  return new Intl.NumberFormat("zh-TW", {
    style: "currency",
    currency: "TWD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatTaiwanDate(value: TimestampValue): string {
  return new Intl.DateTimeFormat("zh-TW", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Taipei",
  }).format(value.toDate());
}

function formatTaiwanDateTimeInput(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Taipei",
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function toTaiwanDateTimeInput(value: TimestampValue): string {
  return formatTaiwanDateTimeInput(value.toDate());
}

export function parseTaiwanDateTimeInput(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new Error("請輸入有效的截止時間。");
  }
  const parsed = new Date(`${value}:00+08:00`);
  if (
    Number.isNaN(parsed.getTime()) ||
    formatTaiwanDateTimeInput(parsed) !== value
  ) {
    throw new Error("請輸入有效的截止時間。");
  }
  return parsed;
}

export function escapeCsvCell(value: string | number): string {
  let text = String(value);
  // Chinese Excel also runs formulas that start with a full-width sign.
  if (/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(text)) text = `'${text}`;
  // Excel turns text such as 0912345678 or 7-11 into a number or a date. A tab keeps it as typed and is not visible.
  else if (typeof value === "string" && /^[\d\s.,:/()-]+$/.test(text.normalize("NFKC"))) text = `\t${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function createCsv(rows: Array<Array<string | number>>): string {
  return `\uFEFF${rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n")}`;
}
