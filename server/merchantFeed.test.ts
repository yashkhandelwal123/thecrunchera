import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmedStock, verifiedStock, publicCatalogProduct } from './catalogStock';
import { renderMerchantFeed } from './merchantFeed';
import { edamameProducts } from './edamameSeeds';
import { edamamePriceRows } from '../shared/commerceFacts';
import { edamameSchema, merchantOrganizationSchema, pageMetadata, productSchema } from '../shared/seo';
import { quoteCart } from './pricing';

const bean = edamameProducts[0];
const group = edamameProducts.map(p => ({ ...p, availability: 'in_stock' as const }));
test('owner confirmed eight website identifiers; unknown or invalid override is never assumed in stock', () => {
  assert.equal(Object.keys(confirmedStock).length, 8);
  assert.equal(verifiedStock(bean.id, ''), 'in_stock');
  assert.equal(verifiedStock('unknown', ''), undefined);
  assert.equal(verifiedStock(bean.id, 'bad json'), undefined);
  assert.equal(verifiedStock(bean.id, '{}'), undefined);
  assert.equal(verifiedStock(bean.id, JSON.stringify({ [bean.id]: 'out_of_stock' })), 'out_of_stock');
  assert.equal(publicCatalogProduct(bean).availability, 'in_stock');
});
test('Google offers reflect actual catalog price, variant URL and explicit stock only', () => {
  assert.equal(productSchema(bean).offers.availability, undefined);
  assert.equal(productSchema({ ...bean, availability: 'out_of_stock' }).offers.availability, 'https://schema.org/OutOfStock');
  assert.equal(productSchema(group[0]).offers.availability, 'https://schema.org/InStock');
  const schema = edamameSchema(group)!;
  assert.equal(schema.hasVariant.length, 4);
  assert.ok(schema.hasVariant.every(v => v.url === v.offers.url));
  assert.ok(schema.hasVariant[0].url.endsWith('?size=150g'));
  assert.ok(pageMetadata('/edamame-beans').title.startsWith('Buy Roasted Edamame Beans Online in India'));
});
test('shipping policy matches cart rates at boundary; return policy links to actual terms', () => {
  const org = merchantOrganizationSchema();
  const [paid, free] = org.hasShippingService.shippingConditions;
  assert.equal(paid.orderValue.maxValue, 358.99);
  assert.equal(paid.shippingRate.value, 70);
  assert.equal(free.orderValue.minValue, 359);
  assert.equal(free.shippingRate.value, 0);
  assert.ok(org.hasMerchantReturnPolicy.merchantReturnLink.endsWith('/terms-of-service'));
});
test('price comparison matches website shipping and per-100-g economics, skips unavailable variants', () => {
  const rows = edamamePriceRows(group);
  assert.equal(rows[0].pricePaise, 17800);
  assert.equal(rows[0].per100gPaise, 11867);
  assert.equal(rows[0].totalPaise, 24800);
  assert.equal(rows[1].shippingPaise, 0);
  assert.equal(rows[1].totalPaise, 38800);
  assert.equal(edamamePriceRows([{ ...group[0], availability: 'out_of_stock' }]).length, 0);
});
test('merchant feed includes known offers, valid variant links and no invented identifiers', () => {
  const unknown = { ...bean, id: 'unknown', availability: undefined };
  const feed = renderMerchantFeed([...group, unknown]);
  assert.equal((feed.match(/<item>/g) || []).length, 4);
  assert.ok(feed.includes('<g:price>178.00 INR</g:price>'));
  assert.ok(feed.includes('<g:availability>in_stock</g:availability>'));
  assert.ok(feed.includes('<g:link>https://thecrunchera.com/edamame-beans?size=150g</g:link>'));
  assert.ok(feed.includes('<g:item_group_id>crunch-era-edamame</g:item_group_id>'));
  assert.ok(!feed.includes('<g:id>unknown</g:id>'));
  assert.ok(!feed.includes('<g:gtin>'));
  assert.ok(renderMerchantFeed([{ ...group[0], availability: 'out_of_stock' }]).includes('<g:availability>out_of_stock</g:availability>'));
});
test('out-of-stock override also prevents checkout, rather than being SEO-only', async () => {
  const old = process.env.CATALOG_AVAILABILITY_JSON;
  try {
    process.env.CATALOG_AVAILABILITY_JSON = JSON.stringify({ [bean.id]: 'out_of_stock' });
    await assert.rejects(() => quoteCart({ getProductById: async () => bean }, [{ productId: bean.id, quantity: 1 }]), /no longer available/);
  } finally {
    if (old === undefined) delete process.env.CATALOG_AVAILABILITY_JSON; else process.env.CATALOG_AVAILABILITY_JSON = old;
  }
});
