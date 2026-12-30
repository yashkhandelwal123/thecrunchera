import type { Product } from '../shared/schema';
import { productDetails } from '../shared/catalog';
import { edamameVariants } from '../shared/edamame';
import { BRAND, SITE_URL, variantPath } from '../shared/seo';
import { toPaise } from '../shared/pricing';

function xml(value: string) {
  return value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[ch]!));
}
const tag = (name: string, value: string) => `<g:${name}>${xml(value)}</g:${name}>`;

/** Only publish real, verified offers. Unknown stock is excluded, not guessed. */
export function renderMerchantFeed(products: Product[]) {
  const items = products.flatMap(product => {
    if (product.availability !== 'in_stock' && product.availability !== 'out_of_stock') return [];
    let paise: number;
    try { paise = toPaise(product.price); } catch { return []; }
    const detail = productDetails(product);
    const variant = edamameVariants.find(v => v.id === product.id);
    const title = variant ? `${BRAND} Classic Salt Roasted Edamame Beans, ${variant.size}` : `${BRAND} ${product.name}${detail.packSize ? `, ${detail.packSize}` : ''}`;
    return [`<item>${[
      tag('id', product.id), tag('title', title), tag('description', detail.description),
      tag('link', SITE_URL + variantPath(product)), tag('image_link', new URL(product.image, SITE_URL).href),
      tag('availability', product.availability), tag('price', `${(paise / 100).toFixed(2)} INR`),
      tag('brand', BRAND), tag('condition', 'new'), tag('product_type', product.category),
      ...(variant ? [tag('item_group_id', 'crunch-era-edamame'), tag('size', variant.size)] : []),
    ].join('')}</item>`];
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${BRAND} product catalog</title><link>${SITE_URL}</link><description>Current website offers for The Crunch Era.</description>${items.join('\n')}</channel></rss>`;
}
