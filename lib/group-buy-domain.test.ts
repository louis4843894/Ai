import { Timestamp } from "firebase/firestore";
import { describe, expect, it } from "vitest";
import {
  calculateOrderTotal,
  calculateSubtotal,
  createCsv,
  getEffectiveGroupStatus,
  isRegistrationOpen,
  mergeCartItems,
  summarizePurchases,
} from "./group-buy-domain";

describe("group-buy domain rules", () => {
  it("uses the deadline boundary as closed", () => {
    const group = { status: "open" as const, deadline: Timestamp.fromMillis(1000) };
    expect(isRegistrationOpen(group, 999)).toBe(true);
    expect(isRegistrationOpen(group, 1000)).toBe(false);
    expect(getEffectiveGroupStatus(group, 1000)).toBe("closed");
  });

  it("merges repeated variants and computes integer subtotals", () => {
    const items = mergeCartItems([
      { productId: "tea", variantId: "large", quantity: 2 },
      { productId: "tea", variantId: "large", quantity: 1 },
      { productId: "tea", variantId: "small", quantity: 1 },
    ]);
    expect(items).toHaveLength(2);
    expect(items[0].quantity).toBe(3);
    expect(calculateSubtotal(80, 3)).toBe(240);
  });

  it("rejects fractional and non-positive quantities", () => {
    expect(() => mergeCartItems([{ productId: "tea", variantId: "large", quantity: 0 }])).toThrow();
    expect(() => calculateSubtotal(80, 1.5)).toThrow();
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

  it("quotes CSV and neutralizes formula-leading user input", () => {
    expect(createCsv([["姓名", "=1+1"], ["甲,\"乙\"", "安全"]])).toBe(
      '\uFEFF"姓名","\'=1+1"\r\n"甲,""乙""","安全"',
    );
  });
});
