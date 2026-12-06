import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  formatReport,
  normalizePublicStoreDomain,
  parseShopifyCsv,
  scanCatalog,
} from "../src/index.mjs";

test("scanCatalog detects all 9 deterministic catalog rules", () => {
  const result = scanCatalog([
    {
      id: "1",
      title: "",
      handle: "shared-handle",
      description: "Too short.",
      imageCount: 0,
      altTextCount: 0,
      altTexts: [],
      price: 0,
    },
    {
      id: "2",
      title: "Blue Mug",
      handle: "shared-handle",
      description:
        "Hand-thrown stoneware coffee mug with a matte cobalt glaze, 12 oz capacity, dishwasher and microwave safe for daily use.",
      imageCount: 3,
      altTextCount: 2,
      altTexts: ["Blue Mug", "Blue Mug", ""],
      price: 28,
    },
  ]);

  const ruleIds = new Set(result.issues.map((issue) => issue.ruleId));
  assert.ok(ruleIds.has("missing-title"));
  assert.ok(ruleIds.has("short-title"));
  assert.ok(ruleIds.has("thin-description"));
  assert.ok(ruleIds.has("missing-imagery"));
  assert.ok(ruleIds.has("missing-alt-text"));
  assert.ok(ruleIds.has("repeated-alt-text"));
  assert.ok(ruleIds.has("generic-alt-text"));
  assert.ok(ruleIds.has("missing-price"));
  assert.ok(ruleIds.has("duplicate-handle"));
  assert.equal(result.summary.productsScanned, 2);
  assert.equal(result.summary.affectedProducts, 2);
});

test("parseShopifyCsv groups multi-row Shopify product exports by Handle", () => {
  const csv = [
    "Handle,Title,Body (HTML),Variant Price,Image Src,Image Alt Text",
    'linen-apron,Stonewashed Linen Apron,"<p>Lightweight washed linen apron with cross-back straps, two front pockets, and adjustable waist ties for kitchen or studio work.</p>",48,https://cdn.example.com/1.jpg,Front view of stonewashed linen apron',
    "linen-apron,,,,https://cdn.example.com/2.jpg,Back cross-strap detail of linen apron",
  ].join("\n");

  const products = parseShopifyCsv(csv);
  assert.equal(products.length, 1);
  assert.equal(products[0].imageCount, 2);
  assert.equal(products[0].altTextCount, 2);
  assert.equal(products[0].price, 48);

  const scan = scanCatalog(products);
  assert.equal(scan.issues.length, 0);
});

test("normalizePublicStoreDomain blocks private/local SSRF targets", () => {
  assert.equal(normalizePublicStoreDomain("https://Allbirds.com/products"), "allbirds.com");
  assert.equal(normalizePublicStoreDomain("localhost"), null);
  assert.equal(normalizePublicStoreDomain("127.0.0.1"), null);
  assert.equal(normalizePublicStoreDomain("192.168.1.10"), null);
  assert.equal(normalizePublicStoreDomain("internal.local"), null);
});

test("CLI runs against a CSV file and supports markdown, json, and --fail-on", () => {
  const dir = mkdtempSync(join(tmpdir(), "shopify-catalog-audit-"));
  try {
    const csvPath = join(dir, "sample.csv");
    writeFileSync(
      csvPath,
      [
        "Handle,Title,Body (HTML),Variant Price,Image Src,Image Alt Text",
        "bad-item,,Short copy,0,,",
      ].join("\n"),
      "utf8",
    );

    const cliPath = new URL("../bin/cli.mjs", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
    const md = execFileSync("node", [cliPath, "--csv", csvPath, "--format", "markdown"], {
      encoding: "utf8",
    });
    assert.match(md, /# Shopify Catalog Audit Report/);
    assert.match(md, /missing-title|Missing product title/);

    const json = execFileSync("node", [cliPath, "--csv", csvPath, "--format", "json"], {
      encoding: "utf8",
    });
    const parsed = JSON.parse(json);
    assert.equal(parsed.summary.bySeverity.critical, 3);

    assert.throws(() => {
      execFileSync("node", [cliPath, "--csv", csvPath, "--fail-on", "critical"], {
        encoding: "utf8",
      });
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("formatReport renders clean summary when zero issues exist", () => {
  const scan = scanCatalog([
    {
      id: "ok",
      title: "Stonewashed French Linen Kitchen Apron",
      handle: "stonewashed-linen-apron",
      description:
        "Breathable European flax linen apron with cross-back straps, deep utility pockets, and reinforced stitching. Machine washable for daily studio and kitchen use.",
      imageCount: 2,
      altTextCount: 2,
      altTexts: ["Front view of stonewashed linen apron", "Detail of linen apron pocket stitching"],
      price: 54,
    },
  ]);
  const output = formatReport({ ...scan, target: "demo.myshopify.com" }, "table");
  assert.match(output, /All scanned products passed deterministic checks/);
});
