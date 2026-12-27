import { collection, doc, getDoc, getDocs, runTransaction, serverTimestamp } from "firebase/firestore";
import { areProductVariantsValid, isValidProductLabel, priceRange, productLabelKey, type PriceList, type Product } from "@/lib/group-buy-domain";
import type { CsvImportProduct } from "@/lib/csv-import";
import { parseProduct, parseVariant, pipelineDocuments, requireDb, requiredString, timestampValue } from "./firestore";

export interface ProductInput {
  id?: string;
  name: string;
  description: string;
  imageUrl: string;
  variants: Array<{ id?: string; name: string; price: number }>;
}

export async function createProductDocumentId(name: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(name.trim().toLowerCase()),
  );
  return [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

/**
 * A renamed product keeps its ID, so the ID for a new name can already be taken.
 * The next ID is still predictable: two tabs adding the same name must collide.
 */
async function createFreeProductId(name: string, takenIds: ReadonlySet<string>): Promise<string> {
  let id = await createProductDocumentId(name);
  while (takenIds.has(id)) id = await createProductDocumentId(id);
  return id;
}

export async function saveProduct(
  groupId: string,
  ownerUid: string,
  input: ProductInput,
): Promise<string> {
  const firestore = requireDb();
  const name = input.name.trim();
  if (!isValidProductLabel(name)) throw new Error("請填寫商品名稱。");
  if (input.variants.length === 0) throw new Error("每項商品至少需要一個規格。");
  if (!areProductVariantsValid(input.variants)) {
    throw new Error(`規格名稱不可空白或重複，價格須為 ${priceRange}。`);
  }

  const groupRef = doc(firestore, "groups", groupId);
  const productCollection = collection(firestore, "groups", groupId, "products");
  const existingProducts = await getDocs(productCollection);
  const duplicate = existingProducts.docs.find((snapshot) =>
    snapshot.id !== input.id &&
    requiredString(snapshot.data(), "name").trim().toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) throw new Error("商品名稱已存在，請使用其他名稱。");
  const takenIds = new Set(existingProducts.docs.map((snapshot) => snapshot.id));
  const productRef = doc(productCollection, input.id ?? await createFreeProductId(name, takenIds));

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
    if (input.id && !productSnapshot.exists()) {
      throw new Error("這項商品已被刪除，請取消編輯後重新新增。");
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
  for (const product of products) {
    const name = product.name.trim();
    const normalizedName = productLabelKey(name);
    if (!isValidProductLabel(name) || productNames.has(normalizedName)) throw new Error("匯入商品名稱不可空白或重複。");
    productNames.add(normalizedName);
    if (product.variants.length === 0) throw new Error("每項匯入商品至少需要一個規格。");
    if (!areProductVariantsValid(product.variants)) {
      throw new Error(`匯入規格名稱不可空白或重複，價格須為 ${priceRange}。`);
    }
    variantCount += product.variants.length;
  }

  const existingProducts = await getDocs(productCollection);
  const existingNames = new Set(
    existingProducts.docs.map((snapshot) =>
      requiredString(snapshot.data(), "name").trim().toLowerCase(),
    ),
  );
  const conflicts = products.filter((product) =>
    existingNames.has(product.name.trim().toLowerCase()),
  );
  if (conflicts.length > 0) {
    throw new Error(`商品名稱已存在：${conflicts.map((product) => product.name).join("、")}。`);
  }
  if (products.length + variantCount > 499) {
    throw new Error("單次匯入最多建立 499 個商品與規格文件，請拆分檔案後分次匯入。");
  }

  const takenIds = new Set(existingProducts.docs.map((snapshot) => snapshot.id));
  const importEntries = await Promise.all(products.map(async (product) => ({
    product,
    productRef: doc(productCollection, await createFreeProductId(product.name, takenIds)),
  })));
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

      for (let index = 0; index < variantRefs.length; index += 1) {
        if (currentVariants[index].exists()) transaction.delete(variantRefs[index]);
      }
      transaction.delete(productRef);
      transaction.update(groupRef, { updatedAt: serverTimestamp() });
      return true;
    });
  }
  if (!deleted) throw new Error("團購資料正在更新，請重新載入後再刪除商品。");
}

/** With a price list, names and variants come from the list that orders are checked against. */
export async function listProducts(groupId: string, priceList: PriceList | null = null): Promise<Product[]> {
  const products = await pipelineDocuments(
    `groups/${groupId}/products`,
    parseProduct,
    "name",
  );
  if (priceList) {
    return products.filter(({ id }) => priceList[id]).map((product) => ({
      ...product,
      name: priceList[product.id].name,
      variants: Object.values(priceList[product.id].variants).sort((left, right) => left.name < right.name ? -1 : 1),
    }));
  }
  return Promise.all(products.map(async (product) => ({
    ...product,
    variants: await pipelineDocuments(
      `groups/${groupId}/products/${product.id}/variants`,
      parseVariant,
      "name",
    ),
  })));
}
