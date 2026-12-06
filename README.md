# shopify-catalog-audit

Zero-dependency CLI and Node.js library to audit Shopify product catalogs—either from a **live public Shopify storefront** (`/products.json`) or a **local Shopify CSV export**—for common SEO, accessibility, and merchandising gaps.

> **Prefer a browser tool with zero installation?** Run the exact same checks online for free at **[CatalogBeacon Free Shopify Catalog Audit](https://catalogbeacon.com/tools/shopify-catalog-audit)** ([Alt Text Checker](https://catalogbeacon.com/tools/shopify-alt-text-checker) · [Title & Description Checker](https://catalogbeacon.com/tools/shopify-product-description-checker)).

---

## Why audit your Shopify catalog?

Broken imports, missing image alt text, thin copy, and duplicate handles quietly hurt search clarity and shopper confidence. `shopify-catalog-audit` gives developers, agencies, and merchants a fast, deterministic read-only check you can run locally or in CI.

## Features

- **Zero dependencies** (pure Node.js `>=18` ESM)
- **Live storefront mode**: scan up to 250 public products on any non-password-protected Shopify store
- **Local CSV mode**: parse standard multi-row Shopify product CSV exports (grouping variants & image rows by handle)
- **Multiple outputs**: `table`, `json`, or `markdown`
- **CI-friendly**: `--fail-on critical|warning|info` exits with status `1` when threshold issues exist

## Quick Start

Run directly via `npx`:

```bash
# Audit a live Shopify storefront (read-only, up to 50 public products)
npx shopify-catalog-audit mystore.com

# Scan more products and output Markdown for a PR or client report
npx shopify-catalog-audit mystore.myshopify.com --limit 100 --format markdown

# Audit a local Shopify product CSV export in CI
npx shopify-catalog-audit --csv ./products_export.csv --fail-on critical
```

Or install globally:

```bash
npm install -g shopify-catalog-audit
shopify-catalog-audit --help
```

## Deterministic Rules Checked

| Rule ID | Severity | What it checks | Guide |
| --- | --- | --- | --- |
| `missing-title` | `critical` | Product title is blank or whitespace-only | [Missing Titles Guide](https://catalogbeacon.com/guides/shopify-products-missing-titles) |
| `short-title` | `info` | Title is shorter than 18 characters | [Short Titles Checklist](https://catalogbeacon.com/guides/shopify-product-title-too-short) |
| `thin-description` | `warning` | Stripped HTML description is under 120 characters | [Thin Descriptions Guide](https://catalogbeacon.com/guides/shopify-thin-product-descriptions) |
| `missing-imagery` | `critical` | Product has 0 attached images | [Missing Images Audit](https://catalogbeacon.com/guides/shopify-products-without-images) |
| `missing-alt-text` | `warning` | Fewer populated alt texts than product images | [Missing Alt Text Audit](https://catalogbeacon.com/guides/shopify-images-missing-alt-text) |
| `repeated-alt-text` | `info` | Gallery images share identical alt text | [Repeated Alt Text Guide](https://catalogbeacon.com/guides/shopify-repeated-image-alt-text) |
| `generic-alt-text` | `info` | Alt text is generic (`image`, `photo`, `product image`) or repeats only the product title | [Generic Alt Text Guide](https://catalogbeacon.com/guides/shopify-generic-image-alt-text) |
| `missing-price` | `critical` | Price is `0` or missing | [Missing Prices Audit](https://catalogbeacon.com/guides/shopify-products-missing-prices) |
| `duplicate-handle` | `warning` | Multiple distinct products share the same URL handle | [Duplicate Handles Guide](https://catalogbeacon.com/guides/shopify-duplicate-product-handles) |

## Programmatic Usage

```js
import {
  fetchPublicStoreProducts,
  parseShopifyCsv,
  scanCatalog,
} from "shopify-catalog-audit";

// 1. From a live public store
const { products } = await fetchPublicStoreProducts("mystore.com", { limit: 50 });
const result = scanCatalog(products);
console.log(result.summary);

// 2. Or from a CSV string
const csvProducts = parseShopifyCsv(csvString);
const csvResult = scanCatalog(csvProducts);
```

## Need AI-drafted fixes inside Shopify Admin?

This CLI is a read-only diagnostic tool. If you want full-store scans (thousands of SKUs), prioritized issue queues, editable AI drafts for titles/descriptions/alt text, and merchant-approved write-back directly inside Shopify Admin, check out **[CatalogBeacon](https://catalogbeacon.com/)** ([Shopify App Store](https://apps.shopify.com/catalogbeacon)).

## License

[MIT](./LICENSE) © 2026 [CatalogBeacon](https://catalogbeacon.com)
