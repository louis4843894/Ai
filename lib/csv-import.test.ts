import { describe, expect, it } from "vitest";
import { createProductCsvTemplate, parseProductCsv } from "./csv-import";

describe("CSV product import", () => {
  it("groups repeated product names and preserves quoted values", () => {
    const result = parseProductCsv(
      '\uFEFF商品名稱,規格名稱,價格\r\n"紅茶,特調","大""杯",80\r\n紅茶,小杯,60',
    );

    expect(result.errors).toEqual([]);
    expect(result.products).toEqual([
      {
        name: "紅茶,特調",
        variants: [
          { name: '大"杯', price: 80 },
        ],
      },
      {
        name: "紅茶",
        variants: [
          { name: "小杯", price: 60 },
        ],
      },
    ]);
    expect(result.variantCount).toBe(2);
  });

  it("reports row, field, and reason for invalid data", () => {
    const result = parseProductCsv(
      "商品名稱,規格名稱,價格\n紅茶,,80\n,大杯,10\n綠茶,大杯,-1\n綠茶,小杯,50\n綠茶,小杯,60",
    );

    expect(result.errors).toEqual([
      { row: 2, field: "規格名稱", reason: "規格名稱不可空白。" },
      { row: 3, field: "商品名稱", reason: "商品名稱不可空白。" },
      { row: 4, field: "價格", reason: "價格必須是 0 到 9,999,999 的整數。" },
      { row: 6, field: "規格名稱", reason: "商品「綠茶」已有重複規格。" },
    ]);
  });

  it("rejects missing headers, empty files, and malformed quotes", () => {
    expect(parseProductCsv("商品名稱,規格名稱\n紅茶,大杯").errors[0].field).toBe("欄位");
    expect(parseProductCsv("").errors[0].reason).toBe("CSV 沒有資料列。");
    expect(parseProductCsv("商品名稱,規格名稱,價格").errors[0].reason)
      .toBe("CSV 必須至少包含一筆商品資料。");
    expect(parseProductCsv('商品名稱,規格名稱,價格\n"紅茶,大杯,80').errors[0].reason)
      .toBe("CSV 引號未正確結束。");
    expect(parseProductCsv('商品名稱,規格名稱,價格\n紅"茶,大杯,80').errors[0].reason)
      .toBe("欄位中的引號格式不正確。");
  });

  it("accepts integer prices with leading zeros", () => {
    const result = parseProductCsv("商品名稱,規格名稱,價格\n紅茶,大杯,0080");

    expect(result.errors).toEqual([]);
    expect(result.products[0].variants[0].price).toBe(80);
  });

  it("accepts zero and safe integer prices but rejects invalid price boundaries", () => {
    const zero = parseProductCsv("商品名稱,規格名稱,價格\n紅茶,大杯,0");
    expect(zero.errors).toEqual([]);
    expect(zero.products[0].variants[0].price).toBe(0);

    const maximum = parseProductCsv(
      "商品名稱,規格名稱,價格\n紅茶,大杯,9999999",
    );
    expect(maximum.errors).toEqual([]);
    expect(maximum.products[0].variants[0].price).toBe(9_999_999);

    for (const invalidPrice of ["-1", "1.5", "10000000", "9007199254740992", ""]) {
      const result = parseProductCsv(
        `商品名稱,規格名稱,價格\n紅茶,大杯,${invalidPrice}`,
      );
      expect(result.errors[0]).toMatchObject({
        row: 2,
        field: "價格",
        reason: "價格必須是 0 到 9,999,999 的整數。",
      });
      expect(result.products).toEqual([]);
    }
  });

  it("US-13 AC04: accepts names at the length limit and reports longer ones by row and field", () => {
    const csv = (product: string, variant: string) => parseProductCsv(`商品名稱,規格名稱,價格\n${product},${variant},10`);
    expect(csv("茶".repeat(100), "杯".repeat(50)).errors).toEqual([]);
    expect(csv("茶".repeat(101), "杯".repeat(51)).errors).toEqual([
      { row: 2, field: "商品名稱", reason: "商品名稱不可超過 100 字。" },
      { row: 2, field: "規格名稱", reason: "規格名稱不可超過 50 字。" },
    ]);
  });

  it("US-13 AC04: skips blank rows but reports the row number shown in Excel", () => {
    const preview = parseProductCsv("商品名稱,規格名稱,價格\n紅茶,大杯,80\n,,\n\n綠茶,大杯,-1");
    expect(preview.products).toEqual([{ name: "紅茶", variants: [{ name: "大杯", price: 80 }] }]);
    expect(preview.errors).toEqual([{ row: 5, field: "價格", reason: "價格必須是 0 到 9,999,999 的整數。" }]);
  });

  it("creates a UTF-8 template with the expected headers", () => {
    expect(createProductCsvTemplate()).toBe(
      "\uFEFF商品名稱,規格名稱,價格\r\n紅茶,大杯,80\r\n紅茶,小杯,60",
    );
  });

  it.each(["-1", "1.5", "NaN", "Infinity", "1e2", "0x10", "9007199254740992", " "])(
    "US-13: rejects invalid CSV price %j while retaining only valid preview rows",
    (price) => {
      const preview = parseProductCsv(`商品名稱,規格名稱,價格\n紅茶,大杯,80\n綠茶,小杯,${price}`);
      expect(preview.products).toEqual([{ name: "紅茶", variants: [{ name: "大杯", price: 80 }] }]);
      expect(preview.variantCount).toBe(1);
      expect(preview.errors).toEqual([{ row: 3, field: "價格", reason: "價格必須是 0 到 9,999,999 的整數。" }]);
    },
  );

  it("US-13: normalizes surrounding whitespace, merges names that differ in case and rejects duplicate variants", () => {
    const preview = parseProductCsv("商品名稱,規格名稱,價格\n Tea , Large , 0 \nTea,large,80\n ,Small,10\nTea, ,10\ntea,Small,20");
    expect(preview.products).toEqual([{ name: "Tea", variants: [{ name: "Large", price: 0 }, { name: "Small", price: 20 }] }]);
    expect(preview.variantCount).toBe(2);
    expect(preview.errors).toEqual([
      { row: 3, field: "規格名稱", reason: "商品「Tea」已有重複規格。" },
      { row: 4, field: "商品名稱", reason: "商品名稱不可空白。" },
      { row: 5, field: "規格名稱", reason: "規格名稱不可空白。" },
    ]);
  });
});
