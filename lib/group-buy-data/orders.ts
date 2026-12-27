import { collection, doc, getDoc, getDocs, runTransaction, serverTimestamp, type DocumentReference, type Transaction } from "firebase/firestore";
import { calculateSubtotal, isRegistrationOpen, isValidEmail, mergeCartItems, type CartItem, type Order, type OrderItem, type OrderWithItems, type PriceList } from "@/lib/group-buy-domain";
import { parseOrder, parseOrderItem, parsePublicGroup, parseVariant, pipelineDocuments, requireDb, requiredString } from "./firestore";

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

/** Trims and checks the fields that new and edited orders share. */
function contactFields(input: Omit<MemberOrderInput, "items">) {
  const name = input.name.trim();
  const email = input.email.trim();
  const phone = input.phone.trim();
  if (!name) throw new Error("請填寫姓名。");
  if (!email && !phone) throw new Error("請至少填寫電子郵件或電話其中一項聯絡方式。");
  if (email && !isValidEmail(email)) throw new Error("電子郵件格式不正確，請檢查是否打錯，例如 name@example.com。");
  return { name, email, phone, note: input.note.trim(), searchName: name.toLocaleLowerCase() };
}

// Groups published before price lists existed cost one Rules lookup per product and per
// variant. Firestore allows 20 per write, and editing an order already needs six.
const maxProductLookups = 14;

async function readPriceList(transaction: Transaction, groupId: string, items: CartItem[]): Promise<PriceList> {
  const productIds = [...new Set(items.map((item) => item.productId))];
  if (productIds.length + items.length > maxProductLookups) {
    throw new Error("這個團購是較早發布的，一張訂單放不下這麼多種商品。請減少種類，其餘商品再另外送一張訂單。");
  }
  const products = collection(requireDb(), "groups", groupId, "products");
  const [productSnapshots, variantSnapshots] = await Promise.all([
    Promise.all(productIds.map((productId) => transaction.get(doc(products, productId)))),
    Promise.all(items.map((item) => transaction.get(doc(products, item.productId, "variants", item.variantId)))),
  ]);
  const priceList: PriceList = {};
  for (const snapshot of productSnapshots) {
    if (snapshot.exists()) priceList[snapshot.id] = { name: requiredString(snapshot.data(), "name"), variants: {} };
  }
  items.forEach(({ productId, variantId }, index) => {
    const snapshot = variantSnapshots[index];
    if (snapshot.exists() && priceList[productId]) {
      priceList[productId].variants[variantId] = parseVariant(variantId, snapshot.data());
    }
  });
  return priceList;
}

/** Saves names and prices as they were published, never as the page shows them. */
function setOrderItems(
  transaction: Transaction,
  orderRef: DocumentReference,
  groupId: string,
  priceList: PriceList,
  items: CartItem[],
) {
  for (const { productId, variantId, quantity } of items) {
    const product = priceList[productId];
    const variant = product?.variants[variantId];
    if (!variant) throw new Error("有商品已下架或規格已更新，請重新整理選購內容。");
    transaction.set(doc(orderRef, "items", `${productId}_${variantId}`), {
      groupId,
      productId,
      productName: product.name,
      variantId,
      variantName: variant.name,
      unitPrice: variant.price,
      quantity,
      subtotal: calculateSubtotal(variant.price, quantity),
      createdAt: serverTimestamp(),
    });
  }
}

export async function submitOrder(
  groupId: string,
  token: string,
  input: MemberOrderInput,
): Promise<{ orderNumber: string }> {
  const firestore = requireDb();
  if (!/^[0-9a-f]{32}$/.test(token)) throw new Error("訂單管理連結無效。");
  const contact = contactFields(input);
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
    const group = parsePublicGroup(groupId, publicSnapshot.data());
    if (!isRegistrationOpen(group)) throw new Error("團購已截止，無法送出訂單。");
    const priceList = group.priceList ?? await readPriceList(transaction, groupId, items);

    transaction.set(reservationRef, {
      groupId,
      orderToken: token,
      createdAt: serverTimestamp(),
    });
    transaction.set(orderRef, {
      groupId,
      orderNumber,
      ...contact,
      status: "active",
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setOrderItems(transaction, orderRef, groupId, priceList, items);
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
  const contact = contactFields(input);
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
    const priceList = group.priceList ?? await readPriceList(transaction, groupId, items);

    const nextItemIds = new Set(items.map((item) => `${item.productId}_${item.variantId}`));
    for (const oldItem of oldItemsSnapshot.docs) {
      if (!nextItemIds.has(oldItem.id)) transaction.delete(oldItem.ref);
    }
    transaction.update(orderRef, {
      ...contact,
      version: order.version + 1,
      updatedAt: serverTimestamp(),
    });
    setOrderItems(transaction, orderRef, groupId, priceList, items);
  });
}

/** Used by members and by the organizer, whose order list already holds the tokens. Rules stop both once registration ends. */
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
