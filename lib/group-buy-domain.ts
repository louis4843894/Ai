import { Timestamp } from "firebase/firestore";

export type GroupStatus = "draft" | "open" | "closed" | "ordered";
export type OrderStatus = "active" | "cancelled";

export interface Group {
  id: string;
  ownerUid: string;
  name: string;
  description: string;
  deadline: Timestamp;
  pickupInfo: string;
  contactInfo: string;
  status: GroupStatus;
  orderEta: string;
  progressMessage: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PublicGroup {
  id: string;
  name: string;
  description: string;
  deadline: Timestamp;
  pickupInfo: string;
  contactInfo: string;
  status: Exclude<GroupStatus, "draft">;
  orderEta: string;
  progressMessage: string;
  updatedAt: Timestamp;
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
  createdAt?: Timestamp;
}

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
  createdAt: Timestamp;
  updatedAt: Timestamp;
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

export function isValidPrice(price: number): boolean {
  return Number.isSafeInteger(price) && price >= 0;
}

export function isValidQuantity(quantity: number): boolean {
  return Number.isSafeInteger(quantity) && quantity > 0;
}

export function mergeCartItems(items: CartItem[]): CartItem[] {
  const merged = new Map<string, CartItem>();

  for (const item of items) {
    if (!isValidQuantity(item.quantity)) {
      throw new Error("數量必須是正整數。");
    }
    const key = `${item.productId}:${item.variantId}`;
    const existing = merged.get(key);
    const quantity = (existing?.quantity ?? 0) + item.quantity;
    if (!Number.isSafeInteger(quantity)) throw new Error("商品數量超出可計算範圍。");
    merged.set(key, { ...item, quantity });
  }

  return [...merged.values()];
}

export function calculateSubtotal(unitPrice: number, quantity: number): number {
  if (!isValidPrice(unitPrice) || !isValidQuantity(quantity)) {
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
        current.quantity += item.quantity;
        current.subtotal += item.subtotal;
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

export function formatTaiwanDate(value: Timestamp): string {
  return new Intl.DateTimeFormat("zh-TW", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Taipei",
  }).format(value.toDate());
}

export function toTaiwanDateTimeInput(value: Timestamp): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Taipei",
  }).formatToParts(value.toDate());
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function parseTaiwanDateTimeInput(value: string): Date {
  const parsed = new Date(`${value}:00+08:00`);
  if (Number.isNaN(parsed.getTime())) throw new Error("請輸入有效的截止時間。");
  return parsed;
}

export function escapeCsvCell(value: string | number): string {
  let text = String(value);
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function createCsv(rows: Array<Array<string | number>>): string {
  return `\uFEFF${rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n")}`;
}
