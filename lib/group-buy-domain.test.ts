import { describe, expect, it } from "vitest";
import {
  areProductVariantsValid,
  calculateOrderTotal,
  calculateSubtotal,
  createCsv,
  createPriceList,
  escapeCsvCell,
  formatOrderTotal,
  getEffectiveGroupStatus,
  isRegistrationOpen,
  isValidEmail,
  isValidPrice,
  isValidProductLabel,
  isValidQuantity,
  maxOrderQuantity,
  maxPrice,
  mergeCartItems,
  parseQuantityInput,
  parseTaiwanDateTimeInput,
  productLabelKey,
  summarizePurchases,
  toTaiwanDateTimeInput,
  type TimestampValue,
} from "./group-buy-domain";

function timestampValue(milliseconds: number): TimestampValue {
  return {
    toMillis: () => milliseconds,
    toDate: () => new Date(milliseconds),
  };
}

describe("group-buy domain rules", () => {
  it("uses the deadline boundary as closed", () => {
    const group = { status: "open" as const, deadline: timestampValue(1000) };
    expect(isRegistrationOpen(group, 999)).toBe(true);
    expect(isRegistrationOpen(group, 1000)).toBe(false);
    expect(getEffectiveGroupStatus(group, 1000)).toBe("closed");
  });

  it.each([
    ["2026-01-15T00:00", "2026-01-14T16:00:00.000Z"],
    ["2026-03-01T00:00", "2026-02-28T16:00:00.000Z"],
    ["2027-01-01T00:00", "2026-12-31T16:00:00.000Z"],
  ])("US-10 AC01: closes at the exact Taiwan deadline %s", (local, utc) => {
    const deadline = parseTaiwanDateTimeInput(local);
    expect(deadline.toISOString()).toBe(utc);
    const group = { status: "open" as const, deadline: timestampValue(deadline.getTime()) };
    for (const offset of [-1000, -1, 0, 1, 1000]) {
      const now = deadline.getTime() + offset;
      expect(isRegistrationOpen(group, now)).toBe(offset < 0);
      expect(getEffectiveGroupStatus(group, now)).toBe(offset < 0 ? "open" : "closed");
    }
  });

  it("round-trips Taiwan local deadlines and rejects normalized invalid dates", () => {
    const parsed = parseTaiwanDateTimeInput("2026-02-28T23:59");
    const timestamp = timestampValue(parsed.getTime());
    expect(toTaiwanDateTimeInput(timestamp)).toBe("2026-02-28T23:59");
    expect(parsed.toISOString()).toBe("2026-02-28T15:59:00.000Z");
    expect(() => parseTaiwanDateTimeInput("2026-02-31T12:00")).toThrow("有效的截止時間");
    expect(() => parseTaiwanDateTimeInput("2026-02-28")).toThrow("有效的截止時間");
  });

  it("merges repeated variants and computes integer subtotals", () => {
    const items = mergeCartItems([
      { productId: "tea", variantId: "large", quantity: 2 },
      { productId: "tea", variantId: "large", quantity: 1 },
      { productId: "tea", variantId: "small", quantity: 1 },
    ]);
    expect(items).toEqual([
      { productId: "tea", variantId: "large", quantity: 3 },
      { productId: "tea", variantId: "small", quantity: 1 },
    ]);
    expect(calculateSubtotal(80, 3)).toBe(240);
  });

  it("US-03 AC04: accepts whole prices from 0 to 9,999,999, so no order can become too large to add up", () => {
    expect(maxPrice).toBe(9_999_999);
    expect([0, 80, maxPrice].map(isValidPrice)).toEqual([true, true, true]);
    expect([-1, 1.5, maxPrice + 1, Number.MAX_SAFE_INTEGER, NaN, Infinity].map(isValidPrice)).not.toContain(true);
    expect(calculateSubtotal(maxPrice, maxOrderQuantity) * 10_000).toBeLessThan(Number.MAX_SAFE_INTEGER);
    // A group published before the limit keeps taking orders at its own price.
    expect(calculateSubtotal(maxPrice + 1, 2)).toBe(20_000_000);
  });

  it("US-03 AC03/AC04: validates trimmed product and variant names and integer prices", () => {
    expect(isValidProductLabel(" \t ")).toBe(false);
    expect(isValidProductLabel(" 紅茶 ")).toBe(true);
    expect(productLabelKey(" Large ")).toBe("large");
    expect(areProductVariantsValid([
      { name: "大杯", price: 0 }, { name: "Small", price: maxPrice },
    ])).toBe(true);
    expect(areProductVariantsValid([{ name: " ", price: 80 }])).toBe(false);
    expect(areProductVariantsValid([{ name: "Large", price: 80 }, { name: " large ", price: 50 }])).toBe(false);
    for (const price of [-1, 1.5, NaN, Infinity, maxPrice + 1]) {
      expect(areProductVariantsValid([{ name: "大杯", price }])).toBe(false);
    }
  });

  it("US-04 AC06: fixes names and prices at publishing and refuses a list too large for one document", () => {
    const product = (id: string, name: string) => ({
      id, name, description: "說明", imageUrl: "", variants: [{ id: "large", name: "大杯", price: 80, createdAt: timestampValue(1) }],
    });
    expect(createPriceList([product("tea", "紅茶")])).toEqual({ tea: { name: "紅茶", variants: { large: { name: "大杯", price: 80 } } } });
    const products = (count: number) => Array.from({ length: count }, (_, index) => product(String(index).padStart(64, "0"), "茶".repeat(100)));
    expect(Object.keys(createPriceList(products(2_000)))).toHaveLength(2_000);
    expect(() => createPriceList(products(2_500))).toThrow("請拆成兩個以上的團購");
  });

  it("US-07 AC01: accepts only the email addresses that Firestore Rules accept", () => {
    expect(["guest@example.com", "First.Last+tag@mail.example.com.tw"].map(isValidEmail)).toEqual([true, true]);
    expect(["", "guest", "guest@example", "guest@", "@example.com", "guest@example.c", "a b@example.com", "團員@example.com"].map(isValidEmail)).not.toContain(true);
  });

  it("rejects fractional and non-positive quantities", () => {
    expect(() => mergeCartItems([{ productId: "tea", variantId: "large", quantity: 0 }])).toThrow();
    expect(() => calculateSubtotal(80, 1.5)).toThrow();
    expect(() => calculateSubtotal(Number.MAX_SAFE_INTEGER, 2)).toThrow("可計算範圍");
  });

  it("US-06 AC02: limits one item to 9,999 when typed, merged or validated", () => {
    expect(maxOrderQuantity).toBe(9_999);
    expect([1, maxOrderQuantity].map(isValidQuantity)).toEqual([true, true]);
    expect([0, -1, 1.5, NaN, maxOrderQuantity + 1, Number.MAX_SAFE_INTEGER].map(isValidQuantity)).not.toContain(true);
    const line = (quantity: number) => ({ productId: "tea", variantId: "large", quantity });
    expect(mergeCartItems([line(maxOrderQuantity - 1), line(1)])).toEqual([line(maxOrderQuantity)]);
    expect(() => mergeCartItems([line(maxOrderQuantity), line(1)])).toThrow("1 到 9,999 的整數");
    expect(() => mergeCartItems([line(maxOrderQuantity + 1)])).toThrow("1 到 9,999 的整數");
    expect(["", "1", "9999", "10000", "99999999999999", "99999999999999999999"].map(parseQuantityInput)).toEqual([0, 1, 9_999, 9_999, 9_999, 9_999]);
    expect(["0", "-1", "1.5", "abc"].map(parseQuantityInput)).toEqual([null, null, null, null]);
  });

  it("rejects totals that exceed JavaScript safe integer precision", () => {
    const item = (id: string, quantity: number) => ({
      id,
      productId: "tea",
      productName: "紅茶",
      variantId: "large",
      variantName: "大瓶",
      unitPrice: 1,
      quantity,
      subtotal: quantity,
    });
    expect(() => calculateOrderTotal([
      item("large", Number.MAX_SAFE_INTEGER),
      item("small", 1),
    ])).toThrow("可計算範圍");
    expect(() => summarizePurchases([{
      order: { status: "active" as const },
      items: [item("one", Number.MAX_SAFE_INTEGER), item("two", 1)],
    }])).toThrow("可計算範圍");
    // Pages show stored orders, so displaying one must never throw.
    expect(formatOrderTotal([item("large", Number.MAX_SAFE_INTEGER), item("small", 1)])).toBe("金額過大，無法計算");
    expect(formatOrderTotal([item("small", 1)])).toBe("$1");
  });

  it("excludes cancelled orders from purchase summaries", () => {
    const active = {
      order: {
        id: "active",
        status: "active" as const,
      },
      items: [{
        id: "one",
        productId: "tea",
        productName: "紅茶",
        variantId: "large",
        variantName: "大瓶",
        unitPrice: 80,
        quantity: 2,
        subtotal: 160,
      }],
    };
    const cancelled = {
      order: { ...active.order, id: "cancelled", status: "cancelled" as const },
      items: active.items,
    };
    expect(summarizePurchases([active, cancelled])).toEqual([{
      productName: "紅茶",
      variantName: "大瓶",
      quantity: 2,
      unitPrice: 80,
      subtotal: 160,
    }]);
    expect(calculateOrderTotal(active.items)).toBe(160);
  });

  it("US-06 AC03 / US-11 AC01/AC02: matches the specified 360 to 280 dollar example", () => {
    const item = (productId: string, unitPrice: number, quantity: number) => ({
      id: productId, productId, productName: productId, variantId: "single", variantName: "單一規格",
      unitPrice, quantity, subtotal: calculateSubtotal(unitPrice, quantity),
    });
    const first = { order: { status: "active" as const }, items: [item("A", 80, 2), item("B", 120, 1)] };
    const second = { order: { status: "active" as "active" | "cancelled" }, items: [item("A", 80, 1)] };
    const summary = () => {
      const rows = summarizePurchases([first, second]);
      return { quantities: rows.map((row) => [row.productName, row.quantity]), total: rows.reduce((sum, row) => sum + row.subtotal, 0) };
    };
    expect([first, second].map((entry) => calculateOrderTotal(entry.items))).toEqual([280, 80]);
    expect(summary()).toEqual({ quantities: [["A", 3], ["B", 1]], total: 360 });
    second.order.status = "cancelled";
    expect(summary()).toEqual({ quantities: [["A", 2], ["B", 1]], total: 280 });
  });

  it("quotes CSV and neutralizes formula-leading user input", () => {
    expect(createCsv([["姓名", "=1+1"], ["甲,\"乙\"", "安全"]])).toBe(
      '\uFEFF"姓名","\'=1+1"\r\n"甲,""乙""","安全"',
    );
  });

  // Checked in Excel 16 for Traditional Chinese: it runs full-width formulas and rewrites number-like text.
  it("US-11 AC05/AC07: neutralizes full-width formulas and keeps phone numbers and names as typed in Excel", () => {
    for (const formula of ["＝1+1", "＋1", "－1", "＠SUM(1)", "\u3000＝1+1"]) expect(escapeCsvCell(formula)).toBe(`"'${formula}"`);
    for (const text of ["0912345678", "０９１２", "7-11", "１/２", "(123)", "2026/12/27"]) expect(escapeCsvCell(text)).toBe(`"\t${text}"`);
    for (const text of ["", "30入", "3/4杯", "GB-0123", "團員"]) expect(escapeCsvCell(text)).toBe(`"${text}"`);
    expect(escapeCsvCell(1280)).toBe('"1280"');
  });
});
