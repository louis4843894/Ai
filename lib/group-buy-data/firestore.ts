import { Timestamp } from "firebase/firestore";
import { ascending, descending, execute } from "firebase/firestore/pipelines";
import { db } from "@/lib/firebase";
import type { Group, GroupStatus, Order, OrderItem, PriceList, Product, PublicGroup, Variant } from "@/lib/group-buy-domain";

export function requireDb() {
  if (!db) throw new Error("Firebase 尚未設定，無法連線資料庫。");
  return db;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function requiredString(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  if (typeof value !== "string") throw new Error(`資料欄位「${key}」格式不正確。`);
  return value;
}

export function timestampValue(data: Record<string, unknown>, key: string): Timestamp {
  const value = data[key];
  if (!(value instanceof Timestamp)) throw new Error(`資料欄位「${key}」格式不正確。`);
  return value;
}

export function parseGroup(id: string, input: unknown): Group {
  if (!isRecord(input)) throw new Error("團購資料格式不正確。");
  const status = requiredString(input, "status");
  if (!["draft", "open", "closed", "ordered"].includes(status)) {
    throw new Error("團購狀態不正確。");
  }
  return {
    id,
    ownerUid: requiredString(input, "ownerUid"),
    name: requiredString(input, "name"),
    description: requiredString(input, "description"),
    deadline: timestampValue(input, "deadline"),
    pickupInfo: requiredString(input, "pickupInfo"),
    contactInfo: requiredString(input, "contactInfo"),
    status: status as GroupStatus,
    orderEta: typeof input.orderEta === "string" ? input.orderEta : "",
    progressMessage: typeof input.progressMessage === "string" ? input.progressMessage : "",
    hidden: input.hidden === true,
    orderedAt: input.orderedAt instanceof Timestamp ? input.orderedAt : null,
    createdAt: timestampValue(input, "createdAt"),
    updatedAt: timestampValue(input, "updatedAt"),
  };
}

export function parsePublicGroup(id: string, input: unknown): PublicGroup {
  if (!isRecord(input)) throw new Error("公開團購資料格式不正確。");
  const status = requiredString(input, "status");
  if (!["open", "closed", "ordered"].includes(status)) {
    throw new Error("公開團購狀態不正確。");
  }
  return {
    id,
    name: requiredString(input, "name"),
    description: requiredString(input, "description"),
    deadline: timestampValue(input, "deadline"),
    pickupInfo: requiredString(input, "pickupInfo"),
    contactInfo: requiredString(input, "contactInfo"),
    status: status as PublicGroup["status"],
    orderEta: typeof input.orderEta === "string" ? input.orderEta : "",
    progressMessage: typeof input.progressMessage === "string" ? input.progressMessage : "",
    priceList: input.priceList === undefined ? null : parsePriceList(input.priceList),
    updatedAt: timestampValue(input, "updatedAt"),
  };
}

function parsePriceList(input: unknown): PriceList {
  if (!isRecord(input)) throw new Error("價目表資料格式不正確。");
  return Object.fromEntries(Object.entries(input).map(([productId, product]) => {
    if (!isRecord(product) || !isRecord(product.variants)) throw new Error("價目表資料格式不正確。");
    const variants = Object.entries(product.variants)
      .map(([variantId, variant]) => [variantId, parseVariant(variantId, variant)] as const);
    return [productId, { name: requiredString(product, "name"), variants: Object.fromEntries(variants) }];
  }));
}

export function parseProduct(id: string, input: unknown): Omit<Product, "variants"> {
  if (!isRecord(input)) throw new Error("商品資料格式不正確。");
  return {
    id,
    name: requiredString(input, "name"),
    description: requiredString(input, "description"),
    imageUrl: typeof input.imageUrl === "string" ? input.imageUrl : "",
  };
}

export function parseVariant(id: string, input: unknown): Variant {
  if (!isRecord(input) || typeof input.price !== "number" || !Number.isSafeInteger(input.price)) {
    throw new Error("商品規格資料格式不正確。");
  }
  return {
    id,
    name: requiredString(input, "name"),
    price: input.price,
    createdAt: input.createdAt instanceof Timestamp ? input.createdAt : undefined,
  };
}

export function parseOrder(id: string, input: unknown): Order {
  if (!isRecord(input)) throw new Error("訂單資料格式不正確。");
  const status = requiredString(input, "status");
  if (status !== "active" && status !== "cancelled") throw new Error("訂單狀態不正確。");
  const version = input.version;
  if (typeof version !== "number" || !Number.isSafeInteger(version)) {
    throw new Error("訂單版本資料不正確。");
  }
  return {
    id,
    groupId: requiredString(input, "groupId"),
    orderNumber: requiredString(input, "orderNumber"),
    name: requiredString(input, "name"),
    email: requiredString(input, "email"),
    phone: requiredString(input, "phone"),
    note: requiredString(input, "note"),
    searchName: requiredString(input, "searchName"),
    status,
    version,
    createdAt: timestampValue(input, "createdAt"),
    updatedAt: timestampValue(input, "updatedAt"),
  };
}

export function parseOrderItem(id: string, input: unknown): OrderItem {
  if (!isRecord(input)) throw new Error("訂單商品資料格式不正確。");
  const quantity = input.quantity;
  const unitPrice = input.unitPrice;
  const subtotal = input.subtotal;
  if (
    typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity <= 0 ||
    typeof unitPrice !== "number" || !Number.isSafeInteger(unitPrice) || unitPrice < 0 ||
    typeof subtotal !== "number" || !Number.isSafeInteger(subtotal) || subtotal !== unitPrice * quantity
  ) {
    throw new Error("訂單商品金額或數量資料不正確。");
  }
  return {
    id,
    productId: requiredString(input, "productId"),
    productName: requiredString(input, "productName"),
    variantId: requiredString(input, "variantId"),
    variantName: requiredString(input, "variantName"),
    unitPrice,
    quantity,
    subtotal,
  };
}

export async function pipelineDocuments<T>(
  path: string,
  parse: (id: string, data: unknown) => T,
  orderField?: string,
  direction: "ascending" | "descending" = "ascending",
) {
  const firestore = requireDb();
  let pipeline = firestore.pipeline().collection(path);
  if (orderField) {
    pipeline = pipeline.sort(
      direction === "ascending" ? ascending(orderField) : descending(orderField),
    );
  }
  const result = await execute(pipeline);
  return result.results.map((entry) => {
    if (!entry.id) throw new Error(`Firestore 查詢「${path}」包含非文件結果。`);
    return parse(entry.id, entry.data());
  });
}
