import type { Product } from './schema';
import { edamameVariants } from './edamame';
import { calculatePricing, FREE_SHIPPING_FROM_PAISE, SHIPPING_PAISE, toPaise } from './pricing';

export const standardDeliveryText = `Delivery is ₹${SHIPPING_PAISE / 100} below ₹${FREE_SHIPPING_FROM_PAISE / 100} and free from ₹${FREE_SHIPPING_FROM_PAISE / 100}, based on the product subtotal before discounts. Delivery estimates depend on your location.`;

// Read prices from the actual catalog; never use a stale marketing price in the comparison.
export function edamamePriceRows(products: readonly Pick<Product, 'id' | 'price' | 'availability'>[]) {
  return edamameVariants.flatMap(variant => {
    const product = products.find(p => p.id === variant.id);
    if (!product || product.availability === 'out_of_stock') return [];
    const grams = variant.size === '1 kg' ? 1000 : Number.parseInt(variant.size, 10);
    try {
      const pricePaise = toPaise(product.price);
      const quote = calculatePricing(pricePaise);
      return [{ id: variant.id, size: variant.size, pricePaise, per100gPaise: Math.round(pricePaise * 100 / grams), shippingPaise: quote.shippingPaise, totalPaise: quote.totalPaise }];
    } catch { return []; }
  });
}
