"use client";

import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import {
  ascending,
  descending,
  execute,
  field,
} from "firebase/firestore/pipelines";
import { db, storage } from "@/lib/firebase";
import {
  calculateSubtotal,
  isRegistrationOpen,
  mergeCartItems,
  type CartItem,
  type Group,
  type GroupStatus,
  type Order,
  type OrderItem,
  type OrderWithItems,
  type Product,
  type PublicGroup,
  type Variant,
} from "@/lib/group-buy-domain";
import type { CsvImportProduct } from "@/lib/csv-import";

export interface GroupInput {
  name: string;
  description: string;
  deadline: Date;
  pickupInfo: string;
  contactInfo: string;
}

export interface ProductInput {
  id?: string;
  name: string;
  description: string;
  imageUrl: string;
  variants: Array<{ id?: string; name: string; price: number }>;
}

export interface MemberOrderInput {
  name: string;
  email: string;
  phone: string;
  note: string;
  items: CartItem[];
}

function requireDb() {
  if (!db) throw new Error("Firebase 尚未設定，無法連線資料庫。");
  return db;
}

function requireStorage() {
  if (!storage) throw new Error("Firebase Storage 尚未設定。");
  return storage;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  if (typeof value !== "string") throw new Error(`資料欄位「${key}」格式不正確。`);
  return value;
}

export async function createProductDocumentId(name: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(name.trim().toLowerCase()),
  );
  return [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

function timestampValue(data: Record<string, unknown>, key: string): Timestamp {
  const value = data[key];
  if (!(value instanceof Timestamp)) throw new Error(`資料欄位「${key}」格式不正確。`);
  return value;
}

function parseGroup(id: string, input: unknown): Group {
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
    createdAt: timestampValue(input, "createdAt"),
    updatedAt: timestampValue(input, "updatedAt"),
  };
}

function parsePublicGroup(id: string, input: unknown): PublicGroup {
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
    updatedAt: timestampValue(input, "updatedAt"),
  };
}

function parseProduct(id: string, input: unknown): Omit<Product, "variants"> {
  if (!isRecord(input)) throw new Error("商品資料格式不正確。");
  return {
    id,
    name: requiredString(input, "name"),
    description: requiredString(input, "description"),
    imageUrl: typeof input.imageUrl === "string" ? input.imageUrl : "",
  };
}

function parseVariant(id: string, input: unknown): Variant {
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

function parseOrder(id: string, input: unknown): Order {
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

function parseOrderItem(id: string, input: unknown): OrderItem {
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

async function pipelineDocuments<T>(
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

export async function createDraftGroup(ownerUid: string): Promise<string> {
  const firestore = requireDb();
  const groupRef = doc(collection(firestore, "groups"));
  const deadline = Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await setDoc(groupRef, {
    ownerUid,
    name: "",
    description: "",
    deadline,
    pickupInfo: "",
    contactInfo: "",
    status: "draft",
    orderEta: "",
    progressMessage: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return groupRef.id;
}

export async function listOwnedGroups(ownerUid: string): Promise<Group[]> {
  const firestore = requireDb();
  const pipeline = firestore.pipeline()
    .collection("groups")
    .where(field("ownerUid").equal(ownerUid))
    .sort(descending("updatedAt"));
  const result = await execute(pipeline);
  return result.results.map((entry) => {
    if (!entry.id) throw new Error("Firestore 團購查詢回傳無效資料。");
    return parseGroup(entry.id, entry.data());
  });
}

export async function getOwnedGroup(groupId: string, ownerUid: string): Promise<Group> {
  const snapshot = await getDoc(doc(requireDb(), "groups", groupId));
  if (!snapshot.exists()) throw new Error("找不到這個團購。");
  const group = parseGroup(snapshot.id, snapshot.data());
  if (group.ownerUid !== ownerUid) throw new Error("你沒有管理這個團購的權限。");
  return group;
}

export async function getPublicGroup(groupId: string): Promise<PublicGroup> {
  const snapshot = await getDoc(doc(requireDb(), "publicGroups", groupId));
  if (!snapshot.exists()) throw new Error("找不到已發布的團購。");
  return parsePublicGroup(snapshot.id, snapshot.data());
}

export async function saveGroupInput(
  groupId: string,
  ownerUid: string,
  input: GroupInput,
): Promise<void> {
  const firestore = requireDb();
  if (!Number.isFinite(input.deadline.getTime())) throw new Error("請輸入有效的截止時間。");
  const group = await getOwnedGroup(groupId, ownerUid);
  if (group.status === "draft" && input.deadline.getTime() <= Date.now()) {
    throw new Error("截止時間必須晚於現在。");
  }
  const values = {
    name: input.name.trim(),
    description: input.description.trim(),
    deadline: Timestamp.fromDate(input.deadline),
    pickupInfo: input.pickupInfo.trim(),
    contactInfo: input.contactInfo.trim(),
    updatedAt: serverTimestamp(),
  };
  if (group.status === "draft") {
    await setDoc(doc(firestore, "groups", groupId), values, { merge: true });
    return;
  }
  if (group.status === "open" || group.status === "closed" || group.status === "ordered") {
    if (values.name !== group.name || values.deadline.toMillis() !== group.deadline.toMillis()) {
      throw new Error("發布後不能修改團購名稱或截止時間。");
    }
    const batch = writeBatch(firestore);
    batch.update(doc(firestore, "groups", groupId), {
      description: values.description,
      pickupInfo: values.pickupInfo,
      contactInfo: values.contactInfo,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(firestore, "publicGroups", groupId), {
      description: values.description,
      pickupInfo: values.pickupInfo,
      contactInfo: values.contactInfo,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  }
}

export async function uploadProductImage(
  groupId: string,
  productId: string,
  file: File,
): Promise<string> {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!allowedTypes.includes(file.type)) throw new Error("圖片僅支援 JPEG、PNG 或 WebP。");
  if (file.size > 5 * 1024 * 1024) throw new Error("圖片大小不可超過 5 MB。");
  const objectRef = ref(
    requireStorage(),
    `group-images/${groupId}/${productId}/${crypto.randomUUID()}`,
  );
  await uploadBytes(objectRef, file, { contentType: file.type });
  return getDownloadURL(objectRef);
}

export async function removeProductImage(imageUrl: string): Promise<void> {
  if (!imageUrl) return;
  await deleteObject(ref(requireStorage(), imageUrl));
}

export async function saveProduct(
  groupId: string,
  ownerUid: string,
  input: ProductInput,
): Promise<string> {
  const firestore = requireDb();
  const name = input.name.trim();
  if (!name) throw new Error("請填寫商品名稱。");
  if (input.variants.length === 0) throw new Error("每項商品至少需要一個規格。");
  const normalizedNames = input.variants.map((variant) => variant.name.trim().toLowerCase());
  if (
    input.variants.some((variant) => !variant.name.trim() || !Number.isSafeInteger(variant.price) || variant.price < 0) ||
    new Set(normalizedNames).size !== normalizedNames.length
  ) {
    throw new Error("規格名稱不可空白或重複，價格須為大於或等於零的整數。");
  }

  const groupRef = doc(firestore, "groups", groupId);
  const productCollection = collection(firestore, "groups", groupId, "products");
  const productRef = input.id
    ? doc(productCollection, input.id)
    : doc(productCollection, await createProductDocumentId(name));
  const existingProducts = await getDocs(productCollection);
  const duplicate = existingProducts.docs.find((snapshot) =>
    snapshot.id !== productRef.id &&
    requiredString(snapshot.data(), "name").trim().toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) throw new Error("商品名稱已存在，請使用其他名稱。");

  const existingVariantSnapshots = await getDocs(collection(productRef, "variants"));
  const currentVariantIds = existingVariantSnapshots.docs.map((snapshot) => snapshot.id);
  const existingProductRefs = existingProducts.docs
    .filter((snapshot) => snapshot.id !== productRef.id)
    .map((snapshot) => snapshot.ref);
  const nextVariantIds = new Set<string>();
  const variantEntries = input.variants.map((variant) => {
    const variantId = variant.id ?? doc(collection(productRef, "variants")).id;
    nextVariantIds.add(variantId);
    return { variant, variantRef: doc(productRef, "variants", variantId) };
  });

  await runTransaction(firestore, async (transaction) => {
    const [groupSnapshot, productSnapshot, ...readSnapshots] = await Promise.all([
      transaction.get(groupRef),
      transaction.get(productRef),
      ...existingProductRefs.map((existingProductRef) => transaction.get(existingProductRef)),
      ...currentVariantIds.map((variantId) =>
        transaction.get(doc(productRef, "variants", variantId)),
      ),
    ]);
    if (!groupSnapshot.exists() || groupSnapshot.data().ownerUid !== ownerUid) {
      throw new Error("你沒有管理這個團購的權限。");
    }
    if (groupSnapshot.data().status !== "draft") {
      throw new Error("團購發布後，商品與價格將鎖定。");
    }
    if (!input.id && productSnapshot.exists()) {
      throw new Error("商品名稱已存在，請使用其他名稱。");
    }
    const existingProductSnapshots = readSnapshots
      .slice(0, existingProductRefs.length)
      .filter((snapshot) => snapshot.exists());
    if (existingProductSnapshots.some((snapshot) =>
      requiredString(snapshot.data(), "name").trim().toLowerCase() === name.toLowerCase(),
    )) {
      throw new Error("商品名稱已存在，請使用其他名稱。");
    }
    const variantSnapshots = readSnapshots.slice(existingProductRefs.length);
    const existingVariantMap = new Map(variantSnapshots.map((snapshot) => [snapshot.id, snapshot]));
    transaction.set(productRef, {
      name,
      description: input.description.trim(),
      imageUrl: input.imageUrl,
      createdAt: productSnapshot.exists()
        ? productSnapshot.data().createdAt
        : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const { variant, variantRef } of variantEntries) {
      const existingVariant = existingVariantMap.get(variantRef.id);
      transaction.set(variantRef, {
        name: variant.name.trim(),
        price: variant.price,
        createdAt: existingVariant?.exists()
          ? existingVariant.data().createdAt
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const variantId of currentVariantIds) {
      if (!nextVariantIds.has(variantId)) {
        transaction.delete(doc(productRef, "variants", variantId));
      }
    }
    transaction.update(groupRef, { updatedAt: serverTimestamp() });
  });
  return productRef.id;
}

export async function importDraftProducts(
  groupId: string,
  ownerUid: string,
  products: CsvImportProduct[],
): Promise<{ productCount: number; variantCount: number }> {
  const firestore = requireDb();
  const groupRef = doc(firestore, "groups", groupId);
  const productCollection = collection(firestore, "groups", groupId, "products");

  if (products.length === 0) throw new Error("匯入資料至少需要一項商品。");
  const productNames = new Set<string>();
  let variantCount = 0;
  const importEntries = await Promise.all(products.map(async (product) => {
    const name = product.name.trim();
    const normalizedName = name.toLowerCase();
    if (!name || productNames.has(normalizedName)) throw new Error("匯入商品名稱不可空白或重複。");
    productNames.add(normalizedName);
    if (product.variants.length === 0) throw new Error("每項匯入商品至少需要一個規格。");
    const variantNames = new Set<string>();
    for (const variant of product.variants) {
      const variantName = variant.name.trim();
      const normalizedName = variantName.toLowerCase();
      if (
        !variantName ||
        variantNames.has(normalizedName) ||
        !Number.isSafeInteger(variant.price) ||
        variant.price < 0
      ) {
        throw new Error("匯入規格名稱不可空白或重複，價格須為大於或等於零的整數。");
      }
      variantNames.add(normalizedName);
      variantCount += 1;
    }
    return { product, productRef: doc(productCollection, await createProductDocumentId(name)) };
  }));

  const existingProducts = await getDocs(productCollection);
  const existingNames = new Set(
    existingProducts.docs.map((snapshot) =>
      requiredString(snapshot.data(), "name").trim().toLowerCase(),
    ),
  );
  const conflicts = importEntries.filter(({ product }) =>
    existingNames.has(product.name.trim().toLowerCase()),
  );
  if (conflicts.length > 0) {
    throw new Error(`商品名稱已存在：${conflicts.map(({ product }) => product.name).join("、")}。`);
  }
  if (products.length + variantCount > 499) {
    throw new Error("單次匯入最多建立 499 個商品與規格文件，請拆分檔案後分次匯入。");
  }

  const existingProductRefs = existingProducts.docs.map((snapshot) => snapshot.ref);
  await runTransaction(firestore, async (transaction) => {
    const [groupSnapshot, ...productSnapshots] = await Promise.all([
      transaction.get(groupRef),
      ...existingProductRefs.map((productRef) => transaction.get(productRef)),
      ...importEntries.map(({ productRef }) => transaction.get(productRef)),
    ]);
    if (!groupSnapshot.exists() || groupSnapshot.data().ownerUid !== ownerUid) {
      throw new Error("你沒有管理這個團購的權限。");
    }
    if (groupSnapshot.data().status !== "draft") {
      throw new Error("只有草稿團購可以匯入商品。");
    }
    const existingProductSnapshots = productSnapshots
      .slice(0, existingProductRefs.length)
      .filter((snapshot) => snapshot.exists());
    const existingNamesInTransaction = new Set(
      existingProductSnapshots.map((snapshot) =>
        requiredString(snapshot.data(), "name").trim().toLowerCase(),
      ),
    );
    const currentConflicts = importEntries.filter(({ product }) =>
      existingNamesInTransaction.has(product.name.trim().toLowerCase()),
    );
    if (currentConflicts.length > 0) {
      throw new Error(`商品名稱已存在：${currentConflicts.map(({ product }) => product.name).join("、")}。`);
    }
    const candidateSnapshots = productSnapshots.slice(existingProductRefs.length);
    if (candidateSnapshots.some((snapshot) => snapshot.exists())) {
      throw new Error("匯入商品名稱已存在，請重新整理後再試。");
    }

    for (const { product, productRef } of importEntries) {
      transaction.set(productRef, {
        name: product.name.trim(),
        description: "",
        imageUrl: "",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      for (const variant of product.variants) {
        const variantRef = doc(collection(productRef, "variants"));
        transaction.set(variantRef, {
          name: variant.name.trim(),
          price: variant.price,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    transaction.update(groupRef, { updatedAt: serverTimestamp() });
  });

  return { productCount: products.length, variantCount };
}

export async function deleteProduct(
  groupId: string,
  ownerUid: string,
  product: Product,
): Promise<void> {
  const firestore = requireDb();
  const groupRef = doc(firestore, "groups", groupId);
  const productRef = doc(firestore, "groups", groupId, "products", product.id);
  let imageUrlToDelete = product.imageUrl;
  let deleted = false;

  for (let attempt = 0; attempt < 3 && !deleted; attempt += 1) {
    const [groupSnapshot, variantSnapshots] = await Promise.all([
      getDoc(groupRef),
      getDocs(collection(productRef, "variants")),
    ]);
    if (!groupSnapshot.exists() || groupSnapshot.data().ownerUid !== ownerUid) {
      throw new Error("你沒有管理這個團購的權限。");
    }
    if (groupSnapshot.data().status !== "draft") {
      throw new Error("團購發布後不能刪除商品。");
    }
    const observedUpdatedAt = timestampValue(groupSnapshot.data(), "updatedAt").toMillis();
    const variantRefs = variantSnapshots.docs.map((snapshot) => snapshot.ref);
    deleted = await runTransaction(firestore, async (transaction) => {
      const [currentGroup, currentProduct, ...currentVariants] = await Promise.all([
        transaction.get(groupRef),
        transaction.get(productRef),
        ...variantRefs.map((variantRef) => transaction.get(variantRef)),
      ]);
      if (!currentGroup.exists() || currentGroup.data().ownerUid !== ownerUid) {
        throw new Error("你沒有管理這個團購的權限。");
      }
      if (currentGroup.data().status !== "draft") {
        throw new Error("團購發布後不能刪除商品。");
      }
      if (timestampValue(currentGroup.data(), "updatedAt").toMillis() !== observedUpdatedAt) {
        return false;
      }
      if (!currentProduct.exists()) return true;

      imageUrlToDelete = typeof currentProduct.data().imageUrl === "string"
        ? currentProduct.data().imageUrl
        : "";
      for (let index = 0; index < variantRefs.length; index += 1) {
        if (currentVariants[index].exists()) transaction.delete(variantRefs[index]);
      }
      transaction.delete(productRef);
      transaction.update(groupRef, { updatedAt: serverTimestamp() });
      return true;
    });
  }
  if (!deleted) throw new Error("團購資料正在更新，請重新載入後再刪除商品。");
  if (imageUrlToDelete) await removeProductImage(imageUrlToDelete);
}

export async function listProducts(groupId: string): Promise<Product[]> {
  const products = await pipelineDocuments(
    `groups/${groupId}/products`,
    parseProduct,
    "name",
  );
  return Promise.all(products.map(async (product) => ({
    ...product,
    variants: await pipelineDocuments(
      `groups/${groupId}/products/${product.id}/variants`,
      parseVariant,
      "name",
    ),
  })));
}

export async function publishGroup(groupId: string, ownerUid: string): Promise<void> {
  const firestore = requireDb();
  const privateRef = doc(firestore, "groups", groupId);
  const publicRef = doc(firestore, "publicGroups", groupId);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const group = await getOwnedGroup(groupId, ownerUid);
    const products = await listProducts(groupId);
    const confirmedGroup = await getOwnedGroup(groupId, ownerUid);
    if (group.updatedAt.toMillis() !== confirmedGroup.updatedAt.toMillis()) continue;
    if (confirmedGroup.status !== "draft") {
      if (confirmedGroup.status === "open") return;
      throw new Error("此團購已結單，不能重新開放。");
    }
    if (
      !confirmedGroup.name.trim() ||
      !confirmedGroup.description.trim() ||
      !confirmedGroup.pickupInfo.trim() ||
      !confirmedGroup.contactInfo.trim()
    ) {
      throw new Error("發布前請填寫團購名稱、說明、取貨方式及聯絡資訊。");
    }
    if (confirmedGroup.deadline.toMillis() <= Date.now()) {
      throw new Error("截止時間必須晚於現在。");
    }
    if (!products.length || products.some((product) => product.variants.length === 0)) {
      throw new Error("至少需要一項商品，且每項商品都要有規格。");
    }

    const published = await runTransaction(firestore, async (transaction) => {
      const current = await transaction.get(privateRef);
      if (!current.exists() || current.data().ownerUid !== ownerUid) {
        throw new Error("你沒有管理這個團購的權限。");
      }
      if (current.data().status === "open") return true;
      if (current.data().status !== "draft") throw new Error("此團購狀態已變更，請重新載入。");
      if (
        timestampValue(current.data(), "updatedAt").toMillis() !==
        confirmedGroup.updatedAt.toMillis()
      ) {
        return false;
      }
      if (timestampValue(current.data(), "deadline").toMillis() <= Date.now()) {
        throw new Error("截止時間必須晚於現在。");
      }
      transaction.update(privateRef, { status: "open", updatedAt: serverTimestamp() });
      transaction.set(publicRef, {
        name: confirmedGroup.name,
        description: confirmedGroup.description,
        deadline: confirmedGroup.deadline,
        pickupInfo: confirmedGroup.pickupInfo,
        contactInfo: confirmedGroup.contactInfo,
        status: "open",
        orderEta: "",
        progressMessage: "",
        updatedAt: serverTimestamp(),
      });
      return true;
    });
    if (published) return;
  }
  throw new Error("團購內容正在更新，請重新載入後再發布。");
}

export async function updatePublicDetails(
  groupId: string,
  ownerUid: string,
  input: Pick<GroupInput, "description" | "pickupInfo" | "contactInfo">,
): Promise<void> {
  const firestore = requireDb();
  const group = await getOwnedGroup(groupId, ownerUid);
  if (group.status === "draft") throw new Error("草稿請使用完整團購表單儲存。");
  const details = {
    description: input.description.trim(),
    pickupInfo: input.pickupInfo.trim(),
    contactInfo: input.contactInfo.trim(),
  };
  const batch = writeBatch(firestore);
  batch.update(doc(firestore, "groups", groupId), {
    ...details,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(firestore, "publicGroups", groupId), {
    ...details,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function closeGroup(groupId: string, ownerUid: string): Promise<void> {
  const firestore = requireDb();
  const privateRef = doc(firestore, "groups", groupId);
  const publicRef = doc(firestore, "publicGroups", groupId);
  await runTransaction(firestore, async (transaction) => {
    const [privateSnapshot, publicSnapshot] = await Promise.all([
      transaction.get(privateRef),
      transaction.get(publicRef),
    ]);
    if (!privateSnapshot.exists() || privateSnapshot.data().ownerUid !== ownerUid) {
      throw new Error("你沒有管理這個團購的權限。");
    }
    if (!publicSnapshot.exists()) throw new Error("找不到公開團購資料。");
    if (privateSnapshot.data().status === "closed" || privateSnapshot.data().status === "ordered") return;
    if (privateSnapshot.data().status !== "open") throw new Error("只有已發布團購可以結單。");
    transaction.update(privateRef, { status: "closed", updatedAt: serverTimestamp() });
    transaction.update(publicRef, { status: "closed", updatedAt: serverTimestamp() });
  });
}

export async function markGroupOrdered(
  groupId: string,
  ownerUid: string,
  orderEta: string,
  progressMessage: string,
): Promise<void> {
  const firestore = requireDb();
  const privateRef = doc(firestore, "groups", groupId);
  const publicRef = doc(firestore, "publicGroups", groupId);
  await runTransaction(firestore, async (transaction) => {
    const [privateSnapshot, publicSnapshot] = await Promise.all([
      transaction.get(privateRef),
      transaction.get(publicRef),
    ]);
    if (!privateSnapshot.exists() || privateSnapshot.data().ownerUid !== ownerUid) {
      throw new Error("你沒有管理這個團購的權限。");
    }
    if (!publicSnapshot.exists()) throw new Error("找不到公開團購資料。");
    if (privateSnapshot.data().status === "ordered") {
      transaction.update(privateRef, {
        orderEta: orderEta.trim(),
        progressMessage: progressMessage.trim(),
        updatedAt: serverTimestamp(),
      });
      transaction.update(publicRef, {
        orderEta: orderEta.trim(),
        progressMessage: progressMessage.trim(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    if (privateSnapshot.data().status !== "closed") throw new Error("請先結單，再標記已向店家下單。");
    transaction.update(privateRef, {
      status: "ordered",
      orderEta: orderEta.trim(),
      progressMessage: progressMessage.trim(),
      orderedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    transaction.update(publicRef, {
      status: "ordered",
      orderEta: orderEta.trim(),
      progressMessage: progressMessage.trim(),
      updatedAt: serverTimestamp(),
    });
  });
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

  const groupRef = doc(firestore, "groups", groupId);
  const publicRef = doc(firestore, "publicGroups", groupId);
  const orderRef = doc(firestore, "groups", groupId, "orders", token);
  const orderNumber = makeOrderNumber();
  const reservationRef = doc(firestore, "orderNumberReservations", orderNumber);

  await runTransaction(firestore, async (transaction) => {
    const existing = await transaction.get(orderRef);
    if (existing.exists()) return;

    const [groupSnapshot, publicSnapshot] = await Promise.all([
      transaction.get(groupRef),
      transaction.get(publicRef),
    ]);
    if (!groupSnapshot.exists() || !publicSnapshot.exists()) throw new Error("找不到這個團購。");
    const group = parseGroup(groupId, groupSnapshot.data());
    if (!isRegistrationOpen(group)) throw new Error("團購已截止，無法送出訂單。");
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

  const groupRef = doc(firestore, "groups", groupId);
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
    const group = parseGroup(groupId, groupSnapshot.data());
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

    for (const oldItem of oldItemsSnapshot.docs) transaction.delete(oldItem.ref);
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
  const groupRef = doc(firestore, "groups", groupId);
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
    if (!isRegistrationOpen(parseGroup(groupId, group.data()))) {
      throw new Error("團購已截止，無法取消訂單。");
    }
    transaction.update(orderRef, {
      status: "cancelled",
      version: order.version + 1,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function deleteProductIfPresent(imageUrl: string): Promise<void> {
  if (imageUrl) await removeProductImage(imageUrl);
}

export async function removeDraftGroup(groupId: string, ownerUid: string): Promise<void> {
  const firestore = requireDb();
  const group = await getOwnedGroup(groupId, ownerUid);
  if (group.status !== "draft") throw new Error("已發布的團購不能刪除。");
  const products = await listProducts(groupId);
  const batch = writeBatch(firestore);
  for (const product of products) {
    for (const variant of product.variants) {
      batch.delete(doc(firestore, "groups", groupId, "products", product.id, "variants", variant.id));
    }
    batch.delete(doc(firestore, "groups", groupId, "products", product.id));
  }
  batch.delete(doc(firestore, "groups", groupId));
  await batch.commit();
  await Promise.all(products.map((product) => deleteProductIfPresent(product.imageUrl)));
}
