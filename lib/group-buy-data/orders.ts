import { collection, doc, getDoc, getDocs, runTransaction, serverTimestamp, type DocumentData } from "firebase/firestore";
import { calculateSubtotal, isRegistrationOpen, mergeCartItems, type CartItem, type Order, type OrderItem, type OrderWithItems } from "@/lib/group-buy-domain";
import { parseOrder, parseOrderItem, parsePublicGroup, pipelineDocuments, requireDb, requiredString } from "./firestore";

export interface MemberOrderInput {
  name: string;
  email: string;
  phone: string;
  note: string;
  items: CartItem[];
}

export async function listOrders(groupId: string): Promise<Order[]> {
  return pipelineDocuments(
    `groups/${groupId}/orders`,
    parseOrder,
    "createdAt",
    "descending",
  );
}

export async function listOrderItems(groupId: string, token: string): Promise<OrderItem[]> {
  return pipelineDocuments(
    `groups/${groupId}/orders/${token}/items`,
    parseOrderItem,
  );
}

export async function listOrdersWithItems(groupId: string): Promise<OrderWithItems[]> {
  const orders = await listOrders(groupId);
  return Promise.all(orders.map(async (order) => ({
    order,
    items: await listOrderItems(groupId, order.id),
  })));
}

function makeOrderNumber(): string {
  const suffix = crypto.randomUUID().replaceAll("-", "").toUpperCase();
  return `GB-${suffix}`;
}

function makeOrderItem(
  groupId: string,
  productId: string,
  product: DocumentData,
  variantId: string,
  variant: DocumentData,
  quantity: number,
) {
  const unitPrice = variant.price;
  if (typeof unitPrice !== "number") throw new Error("商品價格資料不正確。");
  return {
    groupId,
    productId,
    productName: requiredString(product, "name"),
    variantId,
    variantName: requiredString(variant, "name"),
    unitPrice,
    quantity,
    subtotal: calculateSubtotal(unitPrice, quantity),
    createdAt: serverTimestamp(),
  };
}

export async function submitOrder(
  groupId: string,
  token: string,
  input: MemberOrderInput,
): Promise<{ orderNumber: string }> {
  const firestore = requireDb();
  if (!/^[0-9a-f]{32}$/.test(token)) throw new Error("訂單管理連結無效。");
  const name = input.name.trim();
  const email = input.email.trim();
  const phone = input.phone.trim();
  if (!name) throw new Error("請填寫姓名。");
  if (!email && !phone) throw new Error("請至少填寫電子郵件或電話其中一項聯絡方式。");
  const items = mergeCartItems(input.items);
  if (!items.length) throw new Error("請先選擇至少一項商品。");

  const publicRef = doc(firestore, "publicGroups", groupId);
  const orderRef = doc(firestore, "groups", groupId, "orders", token);
  const orderNumber = makeOrderNumber();
  const reservationRef = doc(firestore, "orderNumberReservations", orderNumber);

  await runTransaction(firestore, async (transaction) => {
    const existing = await transaction.get(orderRef);
    if (existing.exists()) return;

    const publicSnapshot = await transaction.get(publicRef);
    if (!publicSnapshot.exists()) throw new Error("找不到這個團購。");
    // The mirrored public fields are sufficient for a guest; Rules enforce both group states and server time.
    if (!isRegistrationOpen(parsePublicGroup(groupId, publicSnapshot.data()))) {
      throw new Error("團購已截止，無法送出訂單。");
    }

    const productIds = [...new Set(items.map((item) => item.productId))];
    const productSnapshots = new Map<string, DocumentData>();
    for (const productId of productIds) {
      const productSnapshot = await transaction.get(
        doc(firestore, "groups", groupId, "products", productId),
      );
      if (!productSnapshot.exists()) throw new Error("有商品已下架，請重新整理選購內容。");
      productSnapshots.set(productId, productSnapshot.data());
    }
    const variantSnapshots = new Map<string, DocumentData>();
    for (const item of items) {
      const variantSnapshot = await transaction.get(
        doc(firestore, "groups", groupId, "products", item.productId, "variants", item.variantId),
      );
      if (!variantSnapshot.exists()) throw new Error("有商品規格已更新，請重新整理選購內容。");
      variantSnapshots.set(`${item.productId}:${item.variantId}`, variantSnapshot.data());
    }

    transaction.set(reservationRef, {
      groupId,
      orderToken: token,
      createdAt: serverTimestamp(),
    });
    transaction.set(orderRef, {
      groupId,
      orderNumber,
      name,
      email,
      phone,
      note: input.note.trim(),
      searchName: name.toLocaleLowerCase(),
      status: "active",
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const item of items) {
      const product = productSnapshots.get(item.productId);
      const variant = variantSnapshots.get(`${item.productId}:${item.variantId}`);
      if (!product || !variant) throw new Error("商品資料不完整，請重新整理後再試。");
      const itemId = `${item.productId}_${item.variantId}`;
      transaction.set(
        doc(firestore, "groups", groupId, "orders", token, "items", itemId),
        makeOrderItem(groupId, item.productId, product, item.variantId, variant, item.quantity),
      );
    }
  });

  const savedOrder = await getDoc(orderRef);
  if (!savedOrder.exists()) throw new Error("訂單儲存後無法讀取，請保留資料並重試。");
  return { orderNumber: requiredString(savedOrder.data(), "orderNumber") };
}

export async function getMemberOrder(groupId: string, token: string): Promise<OrderWithItems> {
  if (!/^[0-9a-f]{32}$/.test(token)) throw new Error("訂單管理連結無效。");
  const firestore = requireDb();
  const snapshot = await getDoc(doc(firestore, "groups", groupId, "orders", token));
  if (!snapshot.exists()) throw new Error("找不到這筆訂單，請確認管理連結是否正確。");
  const order = parseOrder(snapshot.id, snapshot.data());
  if (order.groupId !== groupId) throw new Error("訂單管理連結無效。");
  return { order, items: await listOrderItems(order.groupId, token) };
}

export async function updateMemberOrder(
  groupId: string,
  token: string,
  expectedVersion: number,
  input: Omit<MemberOrderInput, "items">,
  cartItems: CartItem[],
): Promise<void> {
  const firestore = requireDb();
  const items = mergeCartItems(cartItems);
  const name = input.name.trim();
  const email = input.email.trim();
  const phone = input.phone.trim();
  if (!name) throw new Error("請填寫姓名。");
  if (!email && !phone) throw new Error("請至少填寫電子郵件或電話其中一項聯絡方式。");
  if (!items.length) throw new Error("訂單至少需要一項商品。");

  const groupRef = doc(firestore, "publicGroups", groupId);
  const orderRef = doc(firestore, "groups", groupId, "orders", token);
  const itemCollection = collection(orderRef, "items");
  const oldItemsSnapshot = await getDocs(itemCollection);
  await runTransaction(firestore, async (transaction) => {
    const [orderSnapshot, groupSnapshot] = await Promise.all([
      transaction.get(orderRef),
      transaction.get(groupRef),
    ]);
    if (!orderSnapshot.exists() || !groupSnapshot.exists()) throw new Error("找不到這筆訂單。");
    const order = parseOrder(orderSnapshot.id, orderSnapshot.data());
    const group = parsePublicGroup(groupId, groupSnapshot.data());
    if (order.status !== "active") throw new Error("已取消的訂單不能修改。");
    if (order.version !== expectedVersion) throw new Error("訂單已在其他頁面更新，請重新載入後再修改。");
    if (!isRegistrationOpen(group)) throw new Error("團購已截止，無法修改訂單。");

    const productIds = [...new Set(items.map((item) => item.productId))];
    const productSnapshots = new Map<string, DocumentData>();
    for (const productId of productIds) {
      const snapshot = await transaction.get(doc(firestore, "groups", groupId, "products", productId));
      if (!snapshot.exists()) throw new Error("有商品已下架，請重新整理選購內容。");
      productSnapshots.set(productId, snapshot.data());
    }
    const variantSnapshots = new Map<string, DocumentData>();
    for (const item of items) {
      const snapshot = await transaction.get(
        doc(firestore, "groups", groupId, "products", item.productId, "variants", item.variantId),
      );
      if (!snapshot.exists()) throw new Error("有商品規格已更新，請重新整理選購內容。");
      variantSnapshots.set(`${item.productId}:${item.variantId}`, snapshot.data());
    }

    const nextItemIds = new Set(items.map((item) => `${item.productId}_${item.variantId}`));
    for (const oldItem of oldItemsSnapshot.docs) {
      if (!nextItemIds.has(oldItem.id)) transaction.delete(oldItem.ref);
    }
    transaction.update(orderRef, {
      name,
      email,
      phone,
      note: input.note.trim(),
      searchName: name.toLocaleLowerCase(),
      version: order.version + 1,
      updatedAt: serverTimestamp(),
    });
    for (const item of items) {
      const product = productSnapshots.get(item.productId);
      const variant = variantSnapshots.get(`${item.productId}:${item.variantId}`);
      if (!product || !variant) throw new Error("商品資料不完整，請重新整理後再試。");
      const itemId = `${item.productId}_${item.variantId}`;
      transaction.set(
        doc(firestore, "groups", groupId, "orders", token, "items", itemId),
        makeOrderItem(groupId, item.productId, product, item.variantId, variant, item.quantity),
      );
    }
  });
}

export async function cancelMemberOrder(
  groupId: string,
  token: string,
  expectedVersion: number,
): Promise<void> {
  const firestore = requireDb();
  const groupRef = doc(firestore, "publicGroups", groupId);
  const orderRef = doc(firestore, "groups", groupId, "orders", token);
  await runTransaction(firestore, async (transaction) => {
    const [currentOrder, group] = await Promise.all([
      transaction.get(orderRef),
      transaction.get(groupRef),
    ]);
    if (!currentOrder.exists() || !group.exists()) throw new Error("找不到這筆訂單。");
    const order = parseOrder(currentOrder.id, currentOrder.data());
    if (order.status !== "active") throw new Error("這筆訂單已取消。");
    if (order.version !== expectedVersion) throw new Error("訂單已在其他頁面更新，請重新載入。");
    if (!isRegistrationOpen(parsePublicGroup(groupId, group.data()))) {
      throw new Error("團購已截止，無法取消訂單。");
    }
    transaction.update(orderRef, {
      status: "cancelled",
      version: order.version + 1,
      updatedAt: serverTimestamp(),
    });
  });
}
