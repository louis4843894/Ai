import { isValidPrice, isValidProductLabel, maxProductNameLength, maxVariantNameLength, priceRange, productLabelKey } from "./group-buy-domain";

export interface CsvImportError {
  row: number;
  field: string;
  reason: string;
}

export interface CsvImportVariant {
  name: string;
  price: number;
}

export interface CsvImportProduct {
  name: string;
  variants: CsvImportVariant[];
}

export interface CsvImportPreview {
  products: CsvImportProduct[];
  variantCount: number;
  errors: CsvImportError[];
}

const expectedHeaders = ["商品名稱", "規格名稱", "價格"] as const;

function parseRows(csv: string): { rows: string[][]; error?: CsvImportError } {
  const source = csv.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let afterQuote = false;
  let line = 1;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];

    if (quoted) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
          afterQuote = true;
        }
      } else {
        field += character;
        if (character === "\n") line += 1;
      }
      continue;
    }

    if (character === '"' && field.length === 0 && !afterQuote) {
      quoted = true;
      continue;
    }

    if (character === '"') {
      return {
        rows,
        error: { row: line, field: "CSV", reason: "欄位中的引號格式不正確。" },
      };
    }

    if (character === ",") {
      row.push(field);
      field = "";
      afterQuote = false;
      continue;
    }

    if (character === "\n" || character === "\r") {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      afterQuote = false;
      line += 1;
      continue;
    }

    if (afterQuote) {
      return {
        rows,
        error: { row: line, field: "CSV", reason: "引號後只能接逗號或換行。" },
      };
    }

    field += character;
  }

  if (quoted) {
    return {
      rows,
      error: { row: line, field: "CSV", reason: "CSV 引號未正確結束。" },
    };
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return { rows };
}

function isBlankRow(row: string[]): boolean {
  return row.every((value) => value.trim() === "");
}

export function parseProductCsv(csv: string): CsvImportPreview {
  const parsed = parseRows(csv);
  if (parsed.error) return { products: [], variantCount: 0, errors: [parsed.error] };

  // Blank rows are skipped but still counted, so error messages point at the row shown in Excel.
  const rows = parsed.rows
    .map((values, index) => ({ values, rowNumber: index + 1 }))
    .filter(({ values }) => !isBlankRow(values));
  if (rows.length === 0) {
    return {
      products: [],
      variantCount: 0,
      errors: [{ row: 1, field: "CSV", reason: "CSV 沒有資料列。" }],
    };
  }

  const headers = rows[0].values.map((value) => value.trim());
  if (
    headers.length !== expectedHeaders.length ||
    expectedHeaders.some((header, index) => headers[index] !== header)
  ) {
    return {
      products: [],
      variantCount: 0,
      errors: [{
        row: 1,
        field: "欄位",
        reason: `欄位必須依序為「${expectedHeaders.join("、")}」。`,
      }],
    };
  }

  if (rows.length === 1) {
    return {
      products: [],
      variantCount: 0,
      errors: [{ row: 2, field: "資料列", reason: "CSV 必須至少包含一筆商品資料。" }],
    };
  }

  const errors: CsvImportError[] = [];
  const productMap = new Map<string, CsvImportProduct>();
  const variantNames = new Map<string, Set<string>>();

  rows.slice(1).forEach(({ values, rowNumber }) => {
    if (values.length !== expectedHeaders.length) {
      errors.push({
        row: rowNumber,
        field: "欄位",
        reason: `每列必須有 ${expectedHeaders.length} 個欄位。`,
      });
      return;
    }

    const [rawProductName, rawVariantName, rawPrice] = values;
    const productName = rawProductName.trim();
    const variantName = rawVariantName.trim();
    const priceText = rawPrice.trim();

    if (!isValidProductLabel(productName)) {
      errors.push({ row: rowNumber, field: "商品名稱", reason: "商品名稱不可空白。" });
    }
    if (!isValidProductLabel(variantName)) {
      errors.push({ row: rowNumber, field: "規格名稱", reason: "規格名稱不可空白。" });
    }

    for (const [field, value, limit] of [["商品名稱", productName, maxProductNameLength], ["規格名稱", variantName, maxVariantNameLength]] as const) {
      if (value.length > limit) errors.push({ row: rowNumber, field, reason: `${field}不可超過 ${limit} 字。` });
    }

    const price = Number(priceText);
    if (!/^\d+$/.test(priceText) || !isValidPrice(price)) {
      errors.push({ row: rowNumber, field: "價格", reason: `價格必須是 ${priceRange}。` });
      return;
    }

    if (!isValidProductLabel(productName) || !isValidProductLabel(variantName)) return;

    // Saving ignores letter case, so the preview has to group names the same way.
    const productKey = productLabelKey(productName);
    const normalizedVariantName = productLabelKey(variantName);
    const namesForProduct = variantNames.get(productKey) ?? new Set<string>();
    if (namesForProduct.has(normalizedVariantName)) {
      errors.push({
        row: rowNumber,
        field: "規格名稱",
        reason: `商品「${productName}」已有重複規格。`,
      });
      return;
    }
    namesForProduct.add(normalizedVariantName);
    variantNames.set(productKey, namesForProduct);

    const product = productMap.get(productKey) ?? { name: productName, variants: [] };
    product.variants.push({ name: variantName, price });
    productMap.set(productKey, product);
  });

  const products = [...productMap.values()];
  return {
    products,
    variantCount: products.reduce((count, product) => count + product.variants.length, 0),
    errors,
  };
}

export function createProductCsvTemplate(): string {
  return `\uFEFF商品名稱,規格名稱,價格\r\n紅茶,大杯,80\r\n紅茶,小杯,60`;
}
