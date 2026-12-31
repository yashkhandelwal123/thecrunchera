import { Router } from "wouter";
import Footer from "../client/src/components/Footer";
import HomeHero from "../client/src/components/HomeHero";
import EdamameFeature from "../client/src/components/EdamameFeature";
import EdamameVideo from "../client/src/components/EdamameVideo";
import AboutPage from "../client/src/pages/AboutPage";
import ContactPage from "../client/src/pages/ContactPage";
import ShippingPage from "../client/src/pages/ShippingPage";
import PrivacyPolicyPage from "../client/src/pages/PrivacyPolicyPage";
import TermsOfServicePage from "../client/src/pages/TermsOfServicePage";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import BlogContent from "../shared/BlogContent";
import { articleForPath } from "../shared/blog";
import { shoppingFaqs } from "../shared/faqs";
import { edamame, edamameVariants } from "../shared/edamame";
import type { Express, Request, Response } from "express";
import { productDetails, productLabelNotice, productFaqs } from "../shared/catalog";
import { publicCatalogProduct } from "./catalogStock";
import { renderMerchantFeed } from "./merchantFeed";
import { edamamePriceRows, standardDeliveryText } from "../shared/commerceFacts";
import { money } from "../shared/pricing";
import { storage } from "./storage";
import type { Product } from "../shared/schema";
import { pageMetadata, productIdFromPath, productPath, productSchema, publicPages, SITE_URL, productForPath, variantPath, edamameSchema, supplementalSchema, isEdamame } from "../shared/seo";

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

export function registerSeoRoutes(app: Express) {
  app.get("/robots.txt", (_req, res) => {
    // Public agent catalogue endpoints are crawlable; other API routes remain excluded.
    res.type("text/plain").send(
      [
        "# Allow search and real-time AI answers; disallow model training.",
        "User-agent: *",
        "Content-Signal: search=yes,ai-input=yes,ai-train=no,use=reference",
        "Allow: /",
        "Allow: /api/agent/v1/catalog",
        "Allow: /api/agent/v1/products/",
        "Disallow: /api/",
        "",
        "User-agent: OAI-SearchBot",
        "Allow: /",
        "Allow: /api/agent/v1/catalog",
        "Allow: /api/agent/v1/products/",
        "Disallow: /api/",
        "",
        "User-agent: GPTBot",
        "Disallow: /",
        "",
        `Sitemap: ${SITE_URL}/sitemap.xml`,
        "",
      ].join("\n"),
    );
  });
  app.get("/merchant-products.xml", async (_req, res) => {
    try {
      const products = (await storage.getAllProducts()).map(publicCatalogProduct);
      res.set("Cache-Control", "no-cache, no-transform").type("application/xml").send(renderMerchantFeed(products));
    } catch (error) {
      console.error("Unable to generate merchant feed", error);
      res.status(503).set("Retry-After", "60").type("text/plain").send("Product feed temporarily unavailable");
    }
  });
  app.get("/sitemap.xml", async (_req, res) => {
    try {
      const products = await storage.getAllProducts();
      const candidatePaths = [...Object.keys(publicPages), ...products.map(productPath)];
      const paths = Array.from(new Set(
        candidatePaths
          .filter((path): path is string => typeof path === "string" && path.trim().startsWith("/") && path.trim().length > 0)
          .map(path => path.trim()),
      ));
      const urls = Array.from(new Set(
        paths
          .map(path => new URL(path, SITE_URL).toString())
          .filter(url => url.startsWith(`${SITE_URL}/`)),
      ));
      const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url => `<url><loc>${escapeHtml(url)}</loc></url>`).join("")}</urlset>`;
      res.type("application/xml").send(sitemapXml);
    } catch (error) {
      console.error("Unable to generate sitemap", error);
      res.status(503).set("Retry-After", "60").type("text/plain").send("Sitemap temporarily unavailable");
    }
  });
}

export function renderSeoHtml(template: string, path: string, product?: Product, products: Product[] = []) {
  const metadata = pageMetadata(path, product);
  const meta = (attribute: string, key: string, value: string) => `<meta ${attribute}="${key}" content="${escapeHtml(value)}" />`;
  // Replace existing tags so crawlers do not encounter duplicate or conflicting metadata.
  let html = template.replace(/<title>[\s\S]*?<\/title>/gi, "")
    .replace(/<meta\b[^>]*(?:name|property)=["'](?:description|robots|og:[^"']+|twitter:[^"']+)["'][^>]*>/gi, "")
    .replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi, "");
  const tags = [
    `<title>${escapeHtml(metadata.title)}</title>`,
    meta("name", "description", metadata.description),
    meta("name", "robots", metadata.noindex ? "noindex, follow" : "index, follow"),
    `<link rel="canonical" href="${escapeHtml(SITE_URL + metadata.path)}" />`,
    meta("property", "og:title", metadata.title), meta("property", "og:description", metadata.description),
    meta("property", "og:type", articleForPath(path) ? "article" : "website"), meta("property", "og:url", SITE_URL + metadata.path),
    meta("property", "og:image", metadata.image), meta("name", "twitter:card", "summary_large_image"),
    meta("name", "twitter:title", metadata.title), meta("name", "twitter:description", metadata.description), meta("name", "twitter:image", metadata.image),
  ];
  if (product) tags.push(`<script id="product-jsonld" type="application/ld+json">${JSON.stringify(productSchema(product)).replace(/</g, "\\u003c")}</script>`);
  if (path === "/edamame-beans") {
    const group = edamameSchema(products);
    if (group) tags.push(`<script id="product-jsonld" type="application/ld+json">${JSON.stringify(group).replace(/</g, "\\u003c")}</script>`);
  }
  const extra = supplementalSchema(path, product);
  if (extra.length) tags.push(`<script id="site-jsonld" type="application/ld+json">${JSON.stringify(extra).replace(/</g, "\\u003c")}</script>`);
  html = html.replace("</head>", tags.join("\n") + "\n</head>");
  // React's existing createRoot replaces this crawlable initial content on mount.
  // It uses the same catalog data as the browser, with no separate bot response.
  const faqHtml = (faqs: { question: string; answer: string }[]) => `<section><h2>Frequently asked questions</h2>${faqs.map(f => `<h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(f.answer)}</p>`).join("")}</section>`;
  // Reuse the actual page components so browser and initial HTML stay aligned.
  const informationPages: Record<string, typeof AboutPage> = {
    "/about": AboutPage, "/contact": ContactPage, "/shipping": ShippingPage,
    "/privacy-policy": PrivacyPolicyPage, "/terms-of-service": TermsOfServicePage,
  };
  const renderPage = (component: typeof AboutPage) => renderToStaticMarkup(
    createElement(Router, { ssrPath: path, children: createElement(component) })
  );
  let content = "";
  if (informationPages[path]) {
    content = renderPage(informationPages[path]);
  } else if (path === "/blog" || articleForPath(path)) {
    content = renderToStaticMarkup(createElement(BlogContent, { article: articleForPath(path) }));
  } else if (product) {
    const detail = productDetails(product);
    const facts = `<h2>Pack details</h2><p>${escapeHtml(detail.flavour)}${detail.packSize ? ` · ${escapeHtml(detail.packSize)}` : ""}</p>${detail.ingredients ? `<h2>Ingredients</h2><p>${escapeHtml(detail.ingredients)}</p>` : ""}${detail.shelfLife ? `<h2>Shelf life</h2><p>${escapeHtml(detail.shelfLife)}</p>` : ""}${detail.allergenAdvice ? `<h2>Allergen advice</h2><p>${escapeHtml(detail.allergenAdvice)}</p>` : ""}${detail.nutrition ? `<table><caption>Nutritional information · per 100 g</caption><thead><tr><th scope="col">Nutrient</th><th scope="col">Per 100 g</th></tr></thead><tbody>${detail.nutrition.map(row => `<tr><th scope="row">${escapeHtml(row.name)}</th><td>${escapeHtml(row.value)}</td></tr>`).join("")}</tbody></table>` : ""}<p>${escapeHtml(productLabelNotice)}</p>`;
    content = `<main><nav><a href="/">Home</a> / <a href="/products">Snacks</a></nav><h1>${escapeHtml(product.name)}</h1><img src="${escapeHtml(metadata.image)}" alt="${escapeHtml(product.name)}" width="480" height="480"><p>${escapeHtml(product.description)}</p><p>₹${escapeHtml(product.price)}</p>${product.availability === "in_stock" ? "<p>In stock · ready to order online.</p>" : product.availability === "out_of_stock" ? "<p>Out of stock.</p>" : ""}<h2>Delivery in India</h2><p>${escapeHtml(standardDeliveryText)}</p><a href="/shipping">Shipping &amp; offers</a> · <a href="/terms-of-service">Returns &amp; refund terms</a>${facts}${faqHtml(productFaqs(product))}${detail.packSize === "60 g" ? '<a href="/blog/ragi-oats-moong-dal-mix-veg-chips-guide">Compare the four chips varieties and ingredients</a>' : ""}<a href="/products">Browse all snacks</a></main>`;
  } else if (path === "/edamame-beans") {
    const rows = edamamePriceRows(products);
    const priceTable = rows.length ? `<section><h2>Roasted edamame price per 100 g</h2><p>Compare the current jar prices and estimated total for a single jar. Delivery for mixed baskets is calculated from their subtotal, before discounts.</p><table><caption>Classic Salt roasted edamame — current available sizes and prices</caption><thead><tr><th scope="col">Jar size</th><th scope="col">Price</th><th scope="col">Per 100 g</th><th scope="col">Delivery*</th><th scope="col">Total*</th></tr></thead><tbody>${rows.map(row => `<tr><th scope="row"><a href="${"/edamame-beans?size=" + encodeURIComponent(row.size.replace(/\s/g, ""))}">${escapeHtml(row.size)}</a></th><td>${escapeHtml(money(row.pricePaise))}</td><td>${escapeHtml(money(row.per100gPaise))}</td><td>${row.shippingPaise ? escapeHtml(money(row.shippingPaise)) : 'Free'}</td><td>${escapeHtml(money(row.totalPaise))}</td></tr>`).join("")}</tbody></table><p>*For one jar at a serviceable Indian address, before any promo. Check your bag for the final total.</p></section>` : "";
    content = `<main><h1>${escapeHtml(edamame.name)}</h1><img src="${edamame.images[0].src}" alt="${escapeHtml(edamame.name)}" width="568" height="568"><p>${escapeHtml(edamame.description)}</p><p>Jar size options: ${edamameVariants.map(v => escapeHtml(v.size)).join(", ")}</p><h2>Ingredients</h2><p>${escapeHtml(edamame.ingredients)}</p><p>${escapeHtml(edamame.allergenAdvice)}</p><h2>Nutrition per 100 g</h2><ul>${edamame.nutrition.map(row => `<li>${escapeHtml(row.name)}: ${escapeHtml(row.value)}</li>`).join("")}</ul><p>Manufacturer, packer and importer: ${escapeHtml(edamame.manufacturer)}. Country of origin: ${escapeHtml(edamame.origin)}.</p>${products.filter(isEdamame).map(p => `<p><a href="${variantPath(p)}">${escapeHtml(p.name)}</a> · ₹${escapeHtml(p.price)}${p.availability === "in_stock" ? " · In stock" : p.availability === "out_of_stock" ? " · Out of stock" : ""}</p>`).join("")}<h2>Delivery in India</h2><p>${escapeHtml(standardDeliveryText)}</p><a href="/shipping">Shipping &amp; offers</a> · <a href="/terms-of-service">Returns &amp; refund terms</a>${priceTable}<section class="shell section edamame-watch"><div><h2>Meet Classic Salt edamame.</h2><p>See the roasted beans and jar in our short product video.</p></div>${renderPage(EdamameVideo)}</section>${faqHtml(productFaqs({ name: edamame.name, description: edamame.description }))}<a href="/contact">Ask about ingredients or delivery</a><section><h2>New to roasted edamame?</h2><p>Get to know the ingredients, nutrition and a few simple ways to enjoy your jar.</p><a href="/blog/roasted-edamame-beans-guide">Read our roasted edamame guide</a></section></main>`;
  } else if (path === "/" || path === "/products") {
    // The first paint is visible to shoppers too, particularly on slower mobile
    // connections. Keep product photos and working links in the server HTML,
    // not only in the React bundle. Prices/descriptions remain from the catalog.
    const uniqueProducts = products.filter((item, i, all) => all.findIndex(p => productPath(p) === productPath(item)) === i);
    const previewCards = uniqueProducts.map(item => {
      const href = escapeHtml(productPath(item));
      const name = escapeHtml(item.name);
      return `<article class="product-card"><a class="product-image-link" href="${href}" aria-label="View ${name}"><img src="${escapeHtml(item.image)}" width="800" height="800" loading="lazy" decoding="async" alt="${name}"></a><div class="product-card-body"><h3><a href="${href}">${name}</a></h3><div class="product-card-bottom"><span class="product-price">₹${escapeHtml(item.price)}</span><a class="small-add" href="${href}">View product</a></div><p>${escapeHtml(item.description)}</p></div></article>`;
    }).join("");
    const initialHeader = '<div class="announcement"><a href="/shipping">Free delivery from ₹359 ↗</a></div><header class="store-header"><div class="shell header-inner"><a class="brand-logo" href="/" aria-label="The Crunch Era home"><img src="/brand-logo-olive.jpeg" width="76" height="76" alt="The Crunch Era"></a><a href="/products" class="text-link">Shop snacks ↗</a></div></header>';
    const heading = path === "/" ? renderPage(HomeHero) : '<section class="section shell collection-heading"><span class="eyebrow">THE SNACK SHOP</span><h1>Shop snacks online.</h1></section>';
    content = `${initialHeader}<main id="main-content" class="initial-storefront">${heading}<section class="section shell" id="shop"><div class="section-heading"><h2>Choose your crunch.</h2></div><div class="product-grid">${previewCards}</div><p>${escapeHtml(metadata.description)}</p></section>${renderPage(EdamameFeature)}${path === "/" ? `<section class="shell section">${faqHtml(shoppingFaqs)}</section>` : ""}<section class="shell section"><a href="/blog">Read our snack guides</a></section></main>`;
  }
  if (content) content += renderPage(Footer);
  return html.replace('<div id="root"></div>', `<div id="root">${content}</div>`);
}

export async function sendSeoHtml(req: Request, res: Response, template: string) {
  const path = req.path.replace(/\/$/, "") || "/";
  const id = productIdFromPath(path);
  let product: Product | undefined;
  let products: Product[] = [];
  try {
    if (id || path.startsWith("/products/") || ["/", "/products", "/edamame-beans"].includes(path)) {
      products = (await storage.getAllProducts()).map(publicCatalogProduct);
      if (id || path.startsWith("/products/")) product = productForPath(path, products);
    }
  } catch (error) {
    console.error("Unable to load SEO catalog", error);
    res.status(503).set("Retry-After", "60").type("text/plain").send("Store temporarily unavailable. Please try again shortly.");
    return;
  }
  if (product && path !== productPath(product)) {
    res.redirect(301, variantPath(product));
    return;
  }
  const privateRoute = /^\/(cart|checkout|orders(?:\/[^/]+)?|admin\/(?:orders|growth)|manufacturing-details)$/.test(path);
  const status = publicPages[path] || product || privateRoute ? 200 : 404;
  // Avoid caching catalog prices or accidental private-route responses at a CDN.
  res.status(status).set("Cache-Control", "no-cache, no-transform").type("html").send(renderSeoHtml(template, path, product, products));
}
