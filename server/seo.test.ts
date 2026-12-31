import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import { once } from "node:events";
import { registerSeoRoutes, renderSeoHtml, sendSeoHtml } from "./seo";
import { storage } from "./storage";
import { productPath, SITE_URL, variantPath } from "../shared/seo";
import { edamameVariants } from "../shared/edamame";

const template = '<html><head><title>Old title</title><meta name="description" content="old"></head><body><div id="root"></div></body></html>';

test("HTML escapes catalog values and keeps JSON-LD valid", async () => {
  const original = (await storage.getAllProducts())[0];
  const product = { ...original, name: 'Ragi <Chips> & "More"', description: '</script><script>alert(1)</script>' };
  const html = renderSeoHtml(template, productPath(product), product);
  assert.equal((html.match(/<title>/g) || []).length, 1);
  assert.equal((html.match(/name="description"/g) || []).length, 1);
  assert.ok(html.includes("Ragi &lt;Chips&gt; &amp; &quot;More&quot;"));
  assert.ok(!html.includes(product.description));
  const json = html.match(/<script id="product-jsonld" type="application\/ld\+json">([\s\S]*?)<\/script>/)![1];
  assert.equal(JSON.parse(json).description, product.description);
  assert.equal(JSON.parse(json).offers.price, product.price);
});

test("HTTP sitemap, initial product HTML, redirects, 404s and noindex", async () => {
  const app = express();
  registerSeoRoutes(app);
  app.get("*", async (req, res) => { await sendSeoHtml(req, res, template); });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  try {
    const products = await storage.getAllProducts();
    const product = products[0];
    const sitemap = await fetch(base + "/sitemap.xml");
    assert.equal(sitemap.status, 200);
    const xml = await sitemap.text();
    assert.ok(xml.includes(SITE_URL + productPath(product)));
    assert.ok(!xml.includes("/faq"));
    assert.ok(!xml.includes("<lastmod>"));
    assert.ok(!xml.includes("/checkout"));
    assert.equal((xml.match(/<loc>https:\/\/thecrunchera.com\/edamame-beans<\/loc>/g) || []).length, 1);
    for (const item of products) assert.ok(!xml.includes(item.id));
    for (const item of products) {
      const legacy = await fetch(base + `/products/old-slug/${item.id}`, { redirect: "manual" });
      assert.equal(legacy.status, 301);
      assert.equal(legacy.headers.get("location"), variantPath(item));
      const target = await fetch(base + variantPath(item));
      assert.equal(target.status, 200);
      const targetHtml = await target.text();
      assert.ok(targetHtml.includes(`rel="canonical" href="${SITE_URL + productPath(item)}"`));
    }
    const beansHtml = await (await fetch(base + "/edamame-beans?size=800g")).text();
    const group = JSON.parse(beansHtml.match(/<script id="product-jsonld" type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
    assert.equal(group['@type'], 'ProductGroup');
    assert.equal(group.hasVariant.length, 4);
    assert.deepEqual(group.hasVariant.map((v: any) => v.offers.price), edamameVariants.map(v => v.price));
    assert.ok(group.hasVariant[2].offers.url.endsWith('?size=800g'));
    assert.ok(beansHtml.includes('href="/blog/roasted-edamame-beans-guide"'));
    assert.ok(!beansHtml.includes('aggregateRating'));
    assert.ok(group.hasVariant.every((v: any) => v.offers.availability === 'https://schema.org/InStock'));
    assert.ok(beansHtml.includes('Roasted edamame price per 100 g'));
    assert.ok(beansHtml.includes('Buy Roasted Edamame Beans Online in India'));
    assert.ok(beansHtml.includes('hasShippingService'));
    assert.ok(beansHtml.includes('merchantReturnLink'));
    const feed = await fetch(base + '/merchant-products.xml');
    assert.equal(feed.status, 200);
    const merchantXml = await feed.text();
    assert.ok(merchantXml.includes('<g:availability>in_stock</g:availability>'));
    for (const variant of edamameVariants) assert.ok(merchantXml.includes(`<g:id>${variant.id}</g:id>`));

    assert.ok((await (await fetch(base + "/robots.txt")).text()).includes(SITE_URL + "/sitemap.xml"));
    for (const path of ["/", "/products", productPath(product)]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-cache, no-transform");
      const html = await response.text();
      assert.ok(html.includes(product.name));
      assert.ok(html.includes('content="index, follow"'));
    }
    const redirect = await fetch(base + `/products/old-name/${product.id}`, { redirect: "manual" });
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get("location"), productPath(product));
    for (const path of ["/unknown", "/products/missing/invalid", "/products/not-a-real-product"]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 404);
      assert.ok((await response.text()).includes('content="noindex, follow"'));
    }
    for (const path of ["/cart", "/checkout", "/orders", "/orders/example", "/admin/orders", "/manufacturing-details"]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200);
      assert.ok((await response.text()).includes('content="noindex, follow"'));
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("blog is crawlable with article schema, canonical, linked sources and correct missing-page status", async () => {
  const path = "/blog/roasted-edamame-beans-guide";
  const html = renderSeoHtml(template, path);
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
  assert.ok(html.includes('href="https://thecrunchera.com' + path + '"'));
  assert.ok(html.includes('content="article"'));
  assert.ok(html.includes("46.3 g"));
  assert.ok(html.includes("Contains soy"));
  assert.ok(html.includes('href="/product-images/edamame-nutrition.jpg"'));
  const data = JSON.parse(html.match(/<script id="site-jsonld" type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
  assert.equal(data[0]["@type"], "BlogPosting");
  assert.equal(data[0].author.name, "The Crunch Era");
  assert.equal(data[0].author.logo.url, SITE_URL + "/brand-logo-olive.jpeg");
  assert.equal(data[0].author["@id"], data[0].publisher["@id"]);
  assert.equal(data[1]["@type"], "BreadcrumbList");
  const app = express(); registerSeoRoutes(app);
  app.get("*", async (req,res) => { await sendSeoHtml(req,res,template); });
  const server = app.listen(0,"127.0.0.1"); await once(server,"listening");
  const base = `http://127.0.0.1:${(server.address() as {port:number}).port}`;
  try {
    assert.equal((await fetch(base+path)).status,200);
    assert.equal((await fetch(base+"/blog")).status,200);
    const missing = await fetch(base+"/blog/not-a-real-article");
    assert.equal(missing.status,404); assert.ok((await missing.text()).includes("noindex, follow"));
    const sitemap = await (await fetch(base+"/sitemap.xml")).text();
    assert.ok(sitemap.includes(SITE_URL+path));
    assert.ok(sitemap.includes(SITE_URL+"/blog</loc>"));
    assert.ok(renderSeoHtml(template,"/blog").includes('href="'+path+'"'));
  } finally { server.close(); }
});

test("chips guide publishes all four varieties without edamame nutrition leakage", () => {
  const path = "/blog/ragi-oats-moong-dal-mix-veg-chips-guide";
  const html = renderSeoHtml(template, path);
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
  for (const slug of ["ragi", "oats", "moong-dal", "mix-veg"]) assert.ok(html.includes(`href="/products/${slug}-chips"`));
  assert.ok(html.includes("11.2 g"));
  assert.ok(html.includes("595 mg"));
  assert.ok(html.includes("facility that handles soybeans"));
  assert.ok(!html.includes("46.3 g"));
  assert.ok(!html.includes("edamame-nutrition.jpg"));
  assert.ok(html.includes('href="https://thecrunchera.com' + path + '"'));
  const data = JSON.parse(html.match(/<script id="site-jsonld" type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
  assert.equal(data[0]["@type"], "BlogPosting");
  assert.ok(data[0].headline.includes("moong dal"));
  assert.ok(renderSeoHtml(template, "/blog").includes(path));
});


test("information pages expose real headings, content and policy links before JavaScript", () => {
  for (const path of ["/about", "/contact", "/shipping", "/privacy-policy", "/terms-of-service"]) {
    const html = renderSeoHtml(template, path);
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, path);
    for (const link of ["/shipping", "/privacy-policy", "/terms-of-service"])
      assert.ok(html.includes(`href="${link}"`), `${path} links to ${link}`);
    assert.ok(html.includes('href="https://www.instagram.com/the_crunchera/"'));
    assert.ok(html.includes(`rel="canonical" href="${SITE_URL + path}"`));
  }
  const contact = renderSeoHtml(template, "/contact");
  assert.ok(contact.includes('name="message"'));
  assert.ok(contact.includes('mailto:'));
  assert.ok(renderSeoHtml(template, "/about").includes("a snack brand with a simple focus"));
  const home = renderSeoHtml(template, "/");
  assert.ok(home.includes('href="/shipping"'));
  assert.ok(!renderSeoHtml(template, "/checkout").includes('store-footer'));
  assert.ok(renderSeoHtml(template, "/blog").includes("Snack Guides, Ingredients &amp; Ideas"));
});

test("initial storefront prioritizes real product photos and uses a muted, looping autoplay edamame reel", async () => {
  const products = await storage.getAllProducts();
  const home = renderSeoHtml(template, "/", undefined, products);
  assert.equal((home.match(/<h1[ >]/g) || []).length, 1);
  assert.ok(home.includes("product-first-hero"));
  for (const slug of ["moong-dal", "oats", "ragi", "mix-veg"]) {
    assert.ok(home.includes(`href="/products/${slug}-chips"`));
  }
  for (const name of ["moong_dal_chips.webp", "oats_chips.webp", "ragi_chips.webp", "mix_veg_chips.webp", "edamame-front.jpg"]) {
    assert.ok(home.includes(`src="/product-images/${name}"`));
  }
  assert.ok(home.indexOf("hero-range-card") < home.indexOf("From flavour-packed chips"));
  const collection = renderSeoHtml(template, "/products", undefined, products);
  assert.ok(collection.includes("product-image-link"));
  for (const html of [home, collection, renderSeoHtml(template, "/edamame-beans", undefined, products)]) {
    const video = html.match(/<video[\s\S]*?<\/video>/)?.[0];
    assert.ok(video, "initial HTML has the video");
    assert.ok(video.includes('preload="metadata"'));
    assert.ok(video.includes('controls=""'));
    assert.ok(video.includes('playsinline=""'));
    assert.ok(video.includes('src="/product-videos/edamame-reel.mp4"'));
    assert.ok(/\sautoplay=""/i.test(video));
    assert.ok(video.includes('muted=""'));
    assert.ok(video.includes('loop=""'));
    assert.ok(!html.includes("15-second product video · AI-generated promotional content"));
  }
});
