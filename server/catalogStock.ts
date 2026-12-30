import type { Product, ProductAvailability } from '../shared/schema';
import { publicProduct } from '../shared/catalog';

// The store owner confirmed all eight website SKUs were in stock on 2026-12-30.
// This is a manually maintained availability registry, not a quantity counter.
// Update these statuses as stock changes, or set CATALOG_AVAILABILITY_JSON to
// the complete authoritative product-ID/status map on the server.
export const confirmedStock: Readonly<Record<string, ProductAvailability>> = {
  '09ca7667-e24c-4459-931f-ce6d7d979815': 'in_stock', // Moong Dal Chips
  '54545eda-88c4-4fc3-8cae-c1c3c3fa9bb8': 'in_stock', // Oats Chips
  '26d1f74e-4de5-4da5-947d-3ba1d8514097': 'in_stock', // Ragi Chips
  '293729f9-e46d-4f7d-809a-270b612599f2': 'in_stock', // Mix Veg Chips
  '83d65a8f-56fb-4618-9cc2-97976aa0cfca': 'in_stock', // Edamame 150 g
  '5ecf8dcc-70af-492f-8af4-defce4676226': 'in_stock', // Edamame 400 g
  '1d23dfc6-e3dc-4a48-b922-13ccaa4962a1': 'in_stock', // Edamame 800 g
  '0ac48ae6-f85f-46cd-8cdb-2e0b1015f334': 'in_stock', // Edamame 1 kg
};
export function verifiedStock(id: string, override = process.env.CATALOG_AVAILABILITY_JSON): ProductAvailability | undefined {
  if (override === undefined || override === '') return confirmedStock[id];
  try {
    const parsed: unknown = JSON.parse(override);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
    const status = (parsed as Record<string, unknown>)[id];
    return status === 'in_stock' || status === 'out_of_stock' ? status : undefined;
  } catch { return undefined; }
}
export function publicCatalogProduct(product: Product): Product {
  const availability = verifiedStock(product.id);
  return { ...publicProduct(product), availability };
}
