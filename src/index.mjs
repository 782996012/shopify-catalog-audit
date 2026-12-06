const GENERIC_ALT_TEXT = new Set([
  "image",
  "photo",
  "picture",
  "product",
  "product image",
  "shopify image",
]);

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd00:/i,
];

function normalizeAltText(value) {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function isGenericAltText(value, productTitle) {
  const normalized = normalizeAltText(value);
  const normalizedTitle = normalizeAltText(productTitle);
  return (
    normalized.length > 0 &&
    (normalized.length < 8 ||
      GENERIC_ALT_TEXT.has(normalized) ||
      Boolean(normalizedTitle && normalized === normalizedTitle))
  );
}

/**
 * Strip HTML tags from Shopify product body_html fields cleanly.
 * @param {string | null | undefined} html
 * @returns {string}
 */
export function stripHtml(html) {
  if (!html) return "";
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function makeIssue(product, index, data) {
  return {
    id: `${product.id}-${index}`,
    ruleId: data.ruleId,
    productId: product.id,
    productTitle: product.title || "Untitled product",
    handle: product.handle || "missing-handle",
    type: data.type,
    severity: data.severity,
    detail: data.detail,
    recommended: data.recommended,
  };
}

/**
 * Run deterministic catalog QA checks across normalized Shopify products.
 * @param {Array<{
 *   id: string;
 *   title: string;
 *   handle: string;
 *   description: string;
 *   imageCount: number;
 *   altTextCount: number;
 *   altTexts?: string[];
 *   price: number;
 *   inventory?: number;
 *   status?: "active" | "draft" | "archived";
 * }>} products
 */
export function scanCatalog(products) {
  const handles = new Map();
  for (const product of products) {
    if (!product.handle) continue;
    handles.set(product.handle, (handles.get(product.handle) ?? 0) + 1);
  }

  const issues = [];

  for (const product of products) {
    let index = 0;
    const title = String(product.title ?? "").trim();
    const description = String(product.description ?? "").trim();
    const altTexts = Array.isArray(product.altTexts) ? product.altTexts : [];
    const populatedAltTexts = altTexts.map((v) => String(v ?? "").trim()).filter(Boolean);
    const repeatedAltTexts =
      populatedAltTexts.length - new Set(populatedAltTexts.map(normalizeAltText)).size;
    const genericAltTexts = populatedAltTexts.filter((v) =>
      isGenericAltText(v, title),
    ).length;

    if (!title) {
      issues.push(
        makeIssue(product, index++, {
          ruleId: "missing-title",
          type: "Missing product title",
          severity: "critical",
          detail: "This product has no title, so it cannot create a clear search or collection result.",
          recommended: "Add a concise, descriptive product title with the primary product term first.",
        }),
      );
    } else if (title.length < 18) {
      issues.push(
        makeIssue(product, index++, {
          ruleId: "short-title",
          type: "Title needs detail",
          severity: "info",
          detail: `Title is only ${title.length} characters (<18 threshold), giving shoppers and search engines less context.`,
          recommended: "Add material, use case, or key product type details while keeping the title natural.",
        }),
      );
    }

    if (description.length < 120) {
      issues.push(
        makeIssue(product, index++, {
          ruleId: "thin-description",
          type: "Thin product description",
          severity: "warning",
          detail: `Description is ${description.length} characters (<120 threshold), which may skip important buying facts.`,
          recommended: "Add materials, dimensions, fit, care, or compatibility details in a scannable format.",
        }),
      );
    }

    if (product.imageCount === 0) {
      issues.push(
        makeIssue(product, index++, {
          ruleId: "missing-imagery",
          type: "No product imagery",
          severity: "critical",
          detail: "Products without images are difficult to evaluate and less likely to convert.",
          recommended: "Add at least one clear product image before promoting this listing.",
        }),
      );
    } else {
      if (product.altTextCount < product.imageCount) {
        issues.push(
          makeIssue(product, index++, {
            ruleId: "missing-alt-text",
            type: "Missing image alt text",
            severity: "warning",
            detail: `${product.imageCount - product.altTextCount} of ${product.imageCount} images have no alt text.`,
            recommended: "Add concise alt text describing the visible product, color, material, and view.",
          }),
        );
      }
      if (repeatedAltTexts > 0) {
        issues.push(
          makeIssue(product, index++, {
            ruleId: "repeated-alt-text",
            type: "Repeated image alt text",
            severity: "info",
            detail: "Multiple gallery images reuse identical alt text.",
            recommended: "Vary each image's alt text by angle, color, or visible detail.",
          }),
        );
      }
      if (genericAltTexts > 0) {
        issues.push(
          makeIssue(product, index++, {
            ruleId: "generic-alt-text",
            type: "Generic image alt text",
            severity: "info",
            detail: `${genericAltTexts} image alt text value${genericAltTexts === 1 ? " is" : "s are"} vague or repeat only the product title.`,
            recommended: "Replace placeholder labels with a natural description of what is visible in the image.",
          }),
        );
      }
    }

    if (Number(product.price) <= 0) {
      issues.push(
        makeIssue(product, index++, {
          ruleId: "missing-price",
          type: "Missing price",
          severity: "critical",
          detail: "A product without a valid price cannot be purchased normally.",
          recommended: "Set a valid product price and verify currency formatting.",
        }),
      );
    }

    if (product.handle && (handles.get(product.handle) ?? 0) > 1) {
      issues.push(
        makeIssue(product, index++, {
          ruleId: "duplicate-handle",
          type: "Duplicate product handle",
          severity: "warning",
          detail: `Handle "${product.handle}" appears on multiple products, creating URL and overwrite risk.`,
          recommended: "Give each distinct product a unique handle and redirect any retired URL.",
        }),
      );
    }
  }

  const summary = {
    productsScanned: products.length,
    affectedProducts: new Set(issues.map((issue) => issue.productId)).size,
    totalIssues: issues.length,
    bySeverity: {
      critical: issues.filter((i) => i.severity === "critical").length,
      warning: issues.filter((i) => i.severity === "warning").length,
      info: issues.filter((i) => i.severity === "info").length,
    },
  };

  return { products, issues, summary };
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && quoted && next === '"') {
      cell += '"';
      i += 1;
      continue;
    }
    if (char === '"') {
      quoted = !quoted;
      continue;
    }
    if (char === "," && !quoted) {
      row.push(cell);
      cell = "";
      continue;
    }
    if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += char;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function numberValue(value, fallback = 0) {
  const parsed = Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Parse a standard Shopify Products CSV export into normalized catalog items.
 * Multi-row variants and image rows are grouped by Handle.
 * @param {string} text
 */
export function parseShopifyCsv(text) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return [];
  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const find = (row, names) => {
    const idx = headers.findIndex((header) => names.includes(header));
    return idx >= 0 ? row[idx] ?? "" : "";
  };

  const products = new Map();
  rows.slice(1).forEach((row, index) => {
    const title = find(row, ["title", "product title"]);
    const handle = find(row, ["handle", "url handle"]) || `imported-product-${index + 1}`;
    const body = find(row, ["body (html)", "body", "description"]);
    const imageSrc = find(row, ["image src", "image url"]);
    const imageAlt = find(row, ["image alt text", "alt text"]);
    const description = stripHtml(body);
    const rowImageCount = imageSrc ? 1 : numberValue(find(row, ["image count"]));
    const rowAltCount = imageAlt ? 1 : numberValue(find(row, ["alt text count"]));
    const rowPrice = numberValue(find(row, ["variant price", "price"]));
    const rowInventory = numberValue(find(row, ["variant inventory qty", "inventory", "inventory qty"]));

    const existing = products.get(handle);
    if (!existing) {
      products.set(handle, {
        id: `csv-${products.size + 1}`,
        title,
        handle,
        description,
        imageCount: rowImageCount,
        altTextCount: rowAltCount,
        altTexts: imageAlt ? [imageAlt] : [],
        price: rowPrice,
        inventory: rowInventory,
        status: "active",
      });
      return;
    }

    if (!existing.title && title) existing.title = title;
    if (!existing.description && description) existing.description = description;
    existing.imageCount += rowImageCount;
    existing.altTextCount += rowAltCount;
    if (imageAlt) existing.altTexts.push(imageAlt);
    if (existing.price <= 0 && rowPrice > 0) existing.price = rowPrice;
    existing.inventory += rowInventory;
  });

  return [...products.values()].filter((product) => product.title || product.handle);
}

/**
 * Normalize and validate a public Shopify storefront domain.
 * @param {string} raw
 * @returns {string | null}
 */
export function normalizePublicStoreDomain(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "");
  if (!trimmed || trimmed.length > 253) return null;
  if (!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(trimmed)) return null;
  if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(trimmed))) return null;
  return trimmed;
}

/**
 * Fetch up to 250 public products from a live Shopify storefront via `/products.json`.
 * @param {string} rawDomain
 * @param {{ limit?: number; timeoutMs?: number }} [options]
 */
export async function fetchPublicStoreProducts(rawDomain, options = {}) {
  const domain = normalizePublicStoreDomain(rawDomain);
  if (!domain) {
    throw new Error(
      "Invalid Shopify domain. Provide a public domain like mystore.com or mystore.myshopify.com.",
    );
  }

  const limit = Math.min(Math.max(Number(options.limit ?? 50) || 50, 1), 250);
  const timeoutMs = Number(options.timeoutMs ?? 10000) || 10000;
  const url = `https://${domain}/products.json?limit=${limit}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "User-Agent": "shopify-catalog-audit-cli/1.0 (+https://catalogbeacon.com)",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (response.url) {
    const finalHost = new URL(response.url).hostname.toLowerCase();
    if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(finalHost))) {
      throw new Error("Resolved redirect host is not publicly accessible.");
    }
  }

  if (!response.ok) {
    throw new Error(
      `Failed to fetch ${url} (HTTP ${response.status}). Ensure the storefront is public and not password-protected, or use --csv.`,
    );
  }

  const data = await response.json();
  if (!Array.isArray(data?.products)) {
    throw new Error(`No Shopify products array returned from ${url}.`);
  }

  const products = data.products.map((item, idx) => {
    const images = Array.isArray(item.images) ? item.images : [];
    const altTexts = images.map((img) => (typeof img?.alt === "string" ? img.alt.trim() : ""));
    const variants = Array.isArray(item.variants) ? item.variants : [];
    const firstPrice = Number(variants[0]?.price ?? 0);
    const anyAvailable = variants.some((v) => v?.available !== false);

    return {
      id: String(item.id ?? `live-${idx + 1}`),
      title: typeof item.title === "string" ? item.title : "",
      handle: typeof item.handle === "string" ? item.handle : `product-${idx + 1}`,
      description: stripHtml(item.body_html),
      imageCount: images.length,
      altTextCount: altTexts.filter(Boolean).length,
      altTexts,
      price: Number.isFinite(firstPrice) ? firstPrice : 0,
      inventory: anyAvailable ? 1 : 0,
      status: "active",
    };
  });

  return { domain, products };
}

/**
 * Format an audit result as table text, JSON, or Markdown.
 * @param {ReturnType<typeof scanCatalog> & { target?: string }} result
 * @param {"table" | "json" | "markdown"} [format]
 */
export function formatReport(result, format = "table") {
  if (format === "json") {
    return JSON.stringify(result, null, 2);
  }

  const { summary, issues } = result;
  const headerLabel = result.target ? `Target: ${result.target}` : "Catalog Audit";

  if (format === "markdown") {
    const lines = [
      `# Shopify Catalog Audit Report`,
      ``,
      `- **${headerLabel}**`,
      `- **Products scanned:** ${summary.productsScanned}`,
      `- **Products with issues:** ${summary.affectedProducts}`,
      `- **Total issues:** ${summary.totalIssues} (Critical: ${summary.bySeverity.critical}, Warning: ${summary.bySeverity.warning}, Info: ${summary.bySeverity.info})`,
      ``,
    ];

    if (issues.length === 0) {
      lines.push("No catalog issues detected.");
    } else {
      lines.push("| Severity | Handle | Rule | Detail |");
      lines.push("| --- | --- | --- | --- |");
      for (const issue of issues) {
        lines.push(
          `| ${issue.severity} | \`/products/${issue.handle}\` | ${issue.type} | ${issue.detail.replace(/\|/g, "\\|")} |`,
        );
      }
    }

    lines.push(
      "",
      "---",
      "Run online without installing: https://catalogbeacon.com/tools/shopify-catalog-audit",
    );
    return lines.join("\n");
  }

  const lines = [
    `Shopify Catalog Audit (${headerLabel})`,
    `Products scanned: ${summary.productsScanned} | Affected: ${summary.affectedProducts} | Issues: ${summary.totalIssues}`,
    `Severity breakdown -> Critical: ${summary.bySeverity.critical} | Warning: ${summary.bySeverity.warning} | Opportunity: ${summary.bySeverity.info}`,
    "",
  ];

  if (issues.length === 0) {
    lines.push("All scanned products passed deterministic checks.");
  } else {
    for (const issue of issues.slice(0, 50)) {
      lines.push(
        `[${issue.severity.toUpperCase()}] /products/${issue.handle} — ${issue.type}`,
      );
      lines.push(`  ${issue.detail}`);
      lines.push(`  Next step: ${issue.recommended}`);
    }
    if (issues.length > 50) {
      lines.push(`...and ${issues.length - 50} more issues (use --format json or --format markdown to view all).`);
    }
  }

  lines.push("");
  lines.push("Web scanner (no install): https://catalogbeacon.com/tools/shopify-catalog-audit");
  return lines.join("\n");
}
