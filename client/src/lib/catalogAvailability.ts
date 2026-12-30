/** A pending or failed catalog lookup is not proof that a product is unavailable. */
export function getCatalogAvailability<T extends { id: string; price: string | number }>(
  products: readonly T[] | undefined,
  variantId: string,
  status: 'pending' | 'success' | 'error',
  isFetching: boolean,
): { kind: 'checking' | 'error' | 'unavailable' } | { kind: 'available'; product: T } {
  if (status === 'pending' || isFetching) return { kind: 'checking' };
  if (status === 'error' || !Array.isArray(products)) return { kind: 'error' };
  const product = products.find(item => item.id === variantId && Number.isFinite(Number(item.price)) && Number(item.price) > 0);
  return product ? { kind: 'available', product } : { kind: 'unavailable' };
}
