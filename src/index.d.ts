export type IssueSeverity = "critical" | "warning" | "info";

export interface CatalogProduct {
  id: string;
  title: string;
  handle: string;
  description: string;
  imageCount: number;
  altTextCount: number;
  altTexts?: string[];
  price: number;
  inventory?: number;
  status?: "active" | "draft" | "archived";
}

export interface CatalogIssue {
  id: string;
  ruleId: string;
  productId: string;
  productTitle: string;
  handle: string;
  type: string;
  severity: IssueSeverity;
  detail: string;
  recommended: string;
}

export interface ScanSummary {
  productsScanned: number;
  affectedProducts: number;
  totalIssues: number;
  bySeverity: Record<IssueSeverity, number>;
}

export interface ScanResult {
  products: CatalogProduct[];
  issues: CatalogIssue[];
  summary: ScanSummary;
}

export function stripHtml(html: string | null | undefined): string;
export function scanCatalog(products: CatalogProduct[]): ScanResult;
export function parseShopifyCsv(text: string): CatalogProduct[];
export function normalizePublicStoreDomain(raw: string): string | null;
export function fetchPublicStoreProducts(
  rawDomain: string,
  options?: { limit?: number; timeoutMs?: number },
): Promise<{ domain: string; products: CatalogProduct[] }>;
export function formatReport(
  result: ScanResult & { target?: string },
  format?: "table" | "json" | "markdown",
): string;
