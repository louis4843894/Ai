import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import ts from "typescript";

if (process.env.GCLOUD_PROJECT !== "demo-group-buy" || process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080") {
  throw new Error("Run the historical comparison through npm run verify:r3-history.");
}

const require = createRequire(import.meta.url);
const { initializeApp, deleteApp } = require("firebase/app");
const { connectFirestoreEmulator, getFirestore } = require("firebase/firestore");
const owner = `r3-history-${randomUUID()}`;

function loadHistoricalModules(revision, bindings) {
  const sources = new Map([
    ["@/lib/group-buy-domain", "lib/group-buy-domain.ts"],
    ["@/lib/csv-import", "lib/csv-import.ts"],
    ["@/lib/group-buy-data", "lib/group-buy-data.ts"],
  ]);
  const modules = new Map([["@/lib/firebase", bindings]]);
  function load(specifier) {
    const id = specifier.startsWith("./") ? `@/lib/${specifier.slice(2)}` : specifier;
    if (modules.has(id)) return modules.get(id);
    const file = sources.get(id);
    if (!file) return require(id);
    const source = execFileSync("git", ["show", `${revision}:${file}`], { encoding: "utf8" });
    const { outputText } = ts.transpileModule(source, {
      fileName: file,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const imported = { exports: {} };
    new Function("require", "module", "exports", outputText)(load, imported, imported.exports);
    modules.set(id, imported.exports);
    return imported.exports;
  }
  return { data: load("@/lib/group-buy-data"), csv: load("@/lib/csv-import") };
}

async function exercise(revision) {
  const app = initializeApp({ projectId: "demo-group-buy" }, `r3-history-${revision}`);
  const db = getFirestore(app, "group-buy");
  connectFirestoreEmulator(db, "127.0.0.1", 8080, { mockUserToken: { sub: owner } });
  try {
    const { data, csv } = loadHistoricalModules(revision, { db, storage: null });
    const draft = await data.createDraftGroup(owner);
    const manual = { name: " 紅茶 ", description: "現沖", imageUrl: "", variants: [{ name: " 大杯 ", price: 90 }] };
    const csvHeader = "商品名稱,規格名稱,價格\n";
    const valid = csv.parseProductCsv(csvHeader + "綠茶,原味,0\n綠茶,微糖,50");
    assert.equal(valid.errors.length, 0);
    const csvErrors = ["", "-1", "1.5", "9007199254740992"].map((price) => {
      const snapshot = csv.parseProductCsv(csvHeader + `紅茶,大杯,${price}`);
      assert.equal(snapshot.products.length, 0);
      assert.equal(snapshot.errors.length, 1);
      return snapshot.errors;
    });

    await assert.rejects(data.saveProduct(draft, owner, { ...manual, name: " " }));
    await assert.rejects(data.saveProduct(draft, owner, { ...manual, variants: [{ name: "大杯", price: -1 }] }));
    await assert.rejects(data.importDraftProducts(draft, owner, [
      ...valid.products,
      { name: "錯誤測試", variants: [{ name: "原味", price: 1.5 }] },
    ]));
    assert.deepEqual(await data.listProducts(draft), []);

    await data.saveProduct(draft, owner, manual);
    await data.importDraftProducts(draft, owner, valid.products);
    const saved = (await data.listProducts(draft)).map(({ name, description, variants }) => ({
      name, description, variants: variants.map(({ name, price }) => ({ name, price })).sort((a, b) => a.price - b.price),
    }));
    assert.equal(saved.length, 2);
    assert.equal(saved.find((item) => item.name === "紅茶")?.variants[0].price, 90);
    assert.deepEqual(saved.find((item) => item.name === "綠茶")?.variants.map(({ price }) => price), [0, 50]);
    return { csvErrors, saved };
  } finally {
    await deleteApp(app);
  }
}

const before = await exercise("488a50c");
const after = await exercise("2892f88");
assert.deepEqual(after, before);
console.log("R3 488a50c and 2892f88: CSV preview, manual writes and atomic imports match using the current Firestore Emulator Rules.");
