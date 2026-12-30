import { articles, articleForPath, blogPath } from "./blog";
import type { Product } from "./schema";
import { productDetails, productFaqs } from "./catalog";
import { edamame, edamameVariants } from "./edamame";
import { shoppingFaqs } from "./faqs";
import { FREE_SHIPPING_FROM_PAISE, SHIPPING_PAISE } from "./pricing";
import { standardDeliveryText } from "./commerceFacts";

export const SITE_URL = "https://thecrunchera.com";
export const BRAND = "The Crunch Era";
export const publicPages: Record<string, { title: string; description: string }> = {
  "/blog": { title: `Snack Guides & Ideas | ${BRAND} Journal`, description: "Explore ingredient guides, product nutrition and simple snack ideas from The Crunch Era. Start with our guide to roasted edamame beans." },
  ...Object.fromEntries(articles.map(a => [blogPath(a), { title: `${a.title} | ${BRAND}`, description: a.description }])),
  "/": { title: `Chips & Roasted Edamame Beans | ${BRAND}`, description: "Shop ragi, oats, moong dal and mix veg chips from The Crunch Era. Discover Classic Salt roasted edamame beans alongside your favourite chips." },
  "/products": { title: `Shop Chips & Roasted Edamame | ${BRAND}`, description: "Browse ragi, oats, moong dal and mix veg chips. Explore our Classic Salt roasted edamame beans, too." },
  "/edamame-beans": { title: `Buy Roasted Edamame Beans Online in India | ${BRAND}`, description: "Shop Classic Salt roasted and salted edamame beans in 150 g, 400 g, 800 g or 1 kg jars. 46.3 g protein per 100 g. Compare prices and delivery." },
  "/shipping": { title: `Shipping & Offers | ${BRAND}`, description: "View delivery charges, free shipping eligibility and CRUNCH10 terms before shopping The Crunch Era chips." },
  "/about": { title: `About Us | ${BRAND}`, description: "Discover The Crunch Era and the story behind our range of crunchy snacks." },
  "/contact": { title: `Contact Us | ${BRAND}`, description: "Contact The Crunch Era with product questions, order enquiries and feedback." },
  "/privacy-policy": { title: `Privacy Policy | ${BRAND}`, description: "Read how The Crunch Era handles your personal information." },
  "/terms-of-service": { title: `Terms of Service | ${BRAND}`, description: "Read the terms for shopping with The Crunch Era." },
};

const ORGANIZATION_ID = SITE_URL + "#organization";
const SHIPPING_SERVICE_ID = SITE_URL + "/shipping#standard-delivery";
export function merchantOrganizationSchema() {
  const destination = { "@type": "DefinedRegion", addressCountry: "IN" };
  const amount = (value: number) => ({ "@type": "MonetaryAmount", value, currency: "INR" });
  return { "@context": "https://schema.org", "@type": "Organization", "@id": ORGANIZATION_ID,
    name: BRAND, url: SITE_URL, logo: SITE_URL + "/brand-logo-olive.jpeg",
    sameAs: ["https://www.instagram.com/the_crunchera/"],
    hasShippingService: { "@type": "ShippingService", "@id": SHIPPING_SERVICE_ID,
      name: "Standard delivery in India", description: standardDeliveryText,
      fulfillmentType: "https://schema.org/FulfillmentTypeDelivery",
      shippingConditions: [
        { "@type": "ShippingConditions", shippingDestination: destination,
          orderValue: { "@type": "MonetaryAmount", minValue: 0, maxValue: (FREE_SHIPPING_FROM_PAISE - 1) / 100, currency: "INR" }, shippingRate: amount(SHIPPING_PAISE / 100) },
        { "@type": "ShippingConditions", shippingDestination: destination,
          orderValue: { "@type": "MonetaryAmount", minValue: FREE_SHIPPING_FROM_PAISE / 100, currency: "INR" }, shippingRate: amount(0) },
      ] },
    // The current policy has exceptions for damaged, defective or incorrect food items.
    // Link to the actual terms rather than state a misleading blanket no-return policy.
    hasMerchantReturnPolicy: { "@type": "MerchantReturnPolicy", merchantReturnLink: SITE_URL + "/terms-of-service" },
  };
}

export const EDAMAME_PATH = "/edamame-beans";
export const isEdamame = (product: Pick<Product, "name">) => /edamame/i.test(product.name);
export const productSlug = (product: Pick<Product, "name">) => product.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "snack";
export function productPath(product: Pick<Product, "id" | "name">) {
  return isEdamame(product) ? EDAMAME_PATH : `/products/${productSlug(product)}`;
}
export function variantPath(product: Pick<Product, "id" | "name">) {
  const variant = edamameVariants.find(v => v.id === product.id);
  return variant ? `${EDAMAME_PATH}?size=${variant.size.replace(/\s/g, '')}` : productPath(product);
}
export function productForPath(path: string, products: Product[]) {
  const id = productIdFromPath(path);
  if (id) return products.find(p => p.id === id);
  const match = /^\/products\/([^/]+)$/.exec(path);
  return match ? products.find(p => productSlug(p) === match[1]) : undefined;
}

export function productIdFromPath(path: string): string | undefined {
  const match = /^\/products\/[^/]+\/([^/]+)$/.exec(path);
  if (!match) return undefined;
  try { return decodeURIComponent(match[1]); } catch { return undefined; }
}

export function productSchema(product: Product) {
  const details = productDetails(product);
  const additionalProperty = [
    details.flavour ? { "@type": "PropertyValue", name: "Flavour", value: details.flavour } : null,
    details.packSize ? { "@type": "PropertyValue", name: "Pack size", value: details.packSize } : null,
    details.ingredients ? { "@type": "PropertyValue", name: "Ingredients", value: details.ingredients } : null,
    details.allergenAdvice ? { "@type": "PropertyValue", name: "Allergen advice", value: details.allergenAdvice } : null,
    details.shelfLife ? { "@type": "PropertyValue", name: "Shelf life", value: details.shelfLife } : null,
    details.preparationMethod ? { "@type": "PropertyValue", name: "Preparation method", value: details.preparationMethod } : null,
    details.manufacturer ? { "@type": "PropertyValue", name: "Manufacturer", value: details.manufacturer } : null,
    details.origin ? { "@type": "PropertyValue", name: "Country of origin", value: details.origin } : null,
    ...(details.nutrition || []).map((row: { name: string; value: string }) => ({
      "@type": "PropertyValue", name: `Nutrition per 100 g — ${row.name}`, value: row.value,
    })),
  ].filter(Boolean);

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: details.description,
    image: new URL(product.image, SITE_URL).href,
    url: SITE_URL + variantPath(product),
    sku: product.id,
    category: product.category,
    brand: { "@type": "Brand", name: BRAND },
    ...(additionalProperty.length ? { additionalProperty } : {}),
    offers: {
      "@type": "Offer",
      url: SITE_URL + variantPath(product),
      priceCurrency: "INR",
      price: product.price,
      itemCondition: "https://schema.org/NewCondition",
      ...(product.availability === 'in_stock' ? { availability: "https://schema.org/InStock" } : product.availability === 'out_of_stock' ? { availability: "https://schema.org/OutOfStock" } : {}),
      shippingDetails: { "@type": "OfferShippingDetails", hasShippingService: { "@id": SHIPPING_SERVICE_ID } },
      seller: { "@type": "Organization", "@id": ORGANIZATION_ID, name: BRAND, url: SITE_URL },
    },
  };
}

export function pageMetadata(path: string, product?: Product) {
  if (product) return { title: productSlug(product) === "mix-veg-chips" ? `Buy Mix Veg Chips – Beetroot, Palak & Carrot | ${BRAND}` : `Buy ${product.name} Online | ${BRAND}`, description: productDetails(product).metaDescription || product.description, path: productPath(product), noindex: false, image: new URL(product.image, SITE_URL).href };
  const article = articleForPath(path);
  if (article) return { title: `${article.title} | ${BRAND}`, description: article.description, path, noindex: false, image: SITE_URL + article.image };
  const page = publicPages[path];
  return { title: page?.title || `The Crunch Era`, description: page?.description || "Shop and manage your orders at The Crunch Era.", path, noindex: !page, image: SITE_URL + (path === "/edamame-beans" ? "/product-images/edamame-front.jpg" : "/product-images/ragi_chips.webp") };
}

export function edamameSchema(products: Product[]) {
  const variants = edamameVariants.flatMap(v => {
    const product = products.find(p => p.id === v.id && Number(p.price) > 0);
    return product ? [{ ...productSchema(product), "@context": undefined, size: v.size,
      offers: { ...productSchema(product).offers, url: SITE_URL + variantPath(product) } }] : [];
  });
  if (!variants.length) return undefined;
  return { "@context": "https://schema.org", "@type": "ProductGroup", "@id": SITE_URL + EDAMAME_PATH + "#product",
    name: edamame.name, description: edamame.description, url: SITE_URL + EDAMAME_PATH,
    image: edamame.images.map(i => SITE_URL + i.src), brand: { "@type": "Brand", name: BRAND },
    additionalProperty: [
      { "@type": "PropertyValue", name: "Flavour", value: edamame.flavour },
      { "@type": "PropertyValue", name: "Preparation method", value: edamame.preparationMethod },
      { "@type": "PropertyValue", name: "Ingredients", value: edamame.ingredients },
      { "@type": "PropertyValue", name: "Allergen information", value: edamame.allergenAdvice },
      { "@type": "PropertyValue", name: "Manufacturer", value: edamame.manufacturer },
      { "@type": "PropertyValue", name: "Country of origin", value: edamame.origin },
      ...edamame.nutrition.map(row => ({ "@type": "PropertyValue", name: `Nutrition per 100 g — ${row.name}`, value: row.value })),
    ],
    productGroupID: "crunch-era-edamame", variesBy: ["https://schema.org/size"], hasVariant: variants };
}
export function supplementalSchema(path: string, product?: Product) {
  const article = articleForPath(path);
  if (article) return [
    { "@context": "https://schema.org", "@type": "BlogPosting", "@id": SITE_URL + path + "#article", mainEntityOfPage: { "@type": "WebPage", "@id": SITE_URL + path }, headline: article.title, description: article.description, image: [SITE_URL + article.image], datePublished: article.published, dateModified: article.published, author: { "@type": "Organization", "@id": SITE_URL + "#organization", name: article.author, url: SITE_URL + "/about", logo: { "@type": "ImageObject", url: SITE_URL + "/brand-logo-olive.jpeg" } }, publisher: { "@type": "Organization", "@id": SITE_URL + "#organization", name: BRAND, url: SITE_URL, logo: { "@type": "ImageObject", url: SITE_URL + "/brand-logo-olive.jpeg" } }, inLanguage: "en-IN", articleSection: article.category },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" }, { "@type": "ListItem", position: 2, name: "Journal", item: SITE_URL + "/blog" }, { "@type": "ListItem", position: 3, name: article.title, item: SITE_URL + path }] }
  ];
  const faqs = product ? productFaqs(product) : path === EDAMAME_PATH ? productFaqs({ name: edamame.name, description: edamame.description }) : path === "/" ? shoppingFaqs : [];
  return [ ...(["/", "/shipping"].includes(path) || product || path === EDAMAME_PATH ? [merchantOrganizationSchema()] : []),
    ...(faqs.length ? [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map(f => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) }] : []) ];
}
