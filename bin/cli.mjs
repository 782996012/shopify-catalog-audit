#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  fetchPublicStoreProducts,
  formatReport,
  parseShopifyCsv,
  scanCatalog,
} from "../src/index.mjs";

function printHelp() {
  console.log(`shopify-catalog-audit — Free read-only Shopify product catalog & SEO checker

Usage:
  shopify-catalog-audit <store-domain> [options]
  shopify-catalog-audit --csv <path/to/products.csv> [options]

Options:
  --csv <file>       Audit a local Shopify product CSV export instead of a live store
  --limit <1-250>    Number of public storefront products to inspect (default: 50)
  --format <type>    Output format: table | json | markdown (default: table)
  --fail-on <level>  Exit with code 1 if issues at or above level exist: critical | warning | info
  -h, --help         Show this help message
  -v, --version      Show CLI version

Examples:
  shopify-catalog-audit allbirds.com
  shopify-catalog-audit mystore.myshopify.com --limit 100 --format markdown
  shopify-catalog-audit --csv ./products_export.csv --fail-on critical

Online tool (zero install): https://catalogbeacon.com/tools/shopify-catalog-audit`);
}

function parseArgs(argv) {
  const args = {
    domain: "",
    csv: "",
    limit: 50,
    format: "table",
    failOn: "",
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "-h" || token === "--help") {
      args.help = true;
    } else if (token === "-v" || token === "--version") {
      args.version = true;
    } else if (token === "--csv") {
      args.csv = argv[++i] ?? "";
    } else if (token === "--limit") {
      args.limit = Number(argv[++i] ?? 50);
    } else if (token === "--format") {
      args.format = argv[++i] ?? "table";
    } else if (token === "--fail-on") {
      args.failOn = argv[++i] ?? "";
    } else if (!token.startsWith("-") && !args.domain) {
      args.domain = token;
    } else {
      throw new Error(`Unknown or unexpected argument: ${token}`);
    }
  }

  return args;
}

function shouldFail(summary, failOn) {
  if (!failOn) return false;
  if (failOn === "critical") return summary.bySeverity.critical > 0;
  if (failOn === "warning") return summary.bySeverity.critical + summary.bySeverity.warning > 0;
  if (failOn === "info") return summary.totalIssues > 0;
  return false;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    return;
  }

  if (args.version) {
    const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
    console.log(pkg.version);
    return;
  }

  if (!["table", "json", "markdown"].includes(args.format)) {
    throw new Error(`Unsupported format "${args.format}". Use table, json, or markdown.`);
  }

  if (args.failOn && !["critical", "warning", "info"].includes(args.failOn)) {
    throw new Error(`Unsupported --fail-on level "${args.failOn}". Use critical, warning, or info.`);
  }

  let products = [];
  let target = "";

  if (args.csv) {
    const csvPath = resolve(process.cwd(), args.csv);
    const content = await readFile(csvPath, "utf8");
    products = parseShopifyCsv(content);
    if (products.length === 0) {
      throw new Error(`No Shopify products found in CSV: ${csvPath}`);
    }
    target = args.csv;
  } else if (args.domain) {
    const fetched = await fetchPublicStoreProducts(args.domain, { limit: args.limit });
    products = fetched.products;
    target = fetched.domain;
  } else {
    printHelp();
    process.exitCode = 1;
    return;
  }

  const scan = scanCatalog(products);
  console.log(formatReport({ ...scan, target }, args.format));

  if (shouldFail(scan.summary, args.failOn)) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
