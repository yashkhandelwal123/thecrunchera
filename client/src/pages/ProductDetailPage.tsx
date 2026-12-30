import { useProductView } from "@/hooks/useCommerceView";
import Money from "@/components/Money";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { useEffect, useState } from "react";
import { ArrowUpRight, Truck } from "lucide-react";
import type { Product } from "@shared/schema";
import { productPath, productForPath, variantPath } from "@shared/seo";
import { productDetails, productLabelNotice, productFaqs } from "@shared/catalog";
import { money, toPaise, MAX_ITEM_QUANTITY } from "@shared/pricing";
import { useCart } from "@/contexts/CartContext";
import QuantitySelector from "@/components/QuantitySelector";
import ProductCard from "@/components/ProductCard";

export default function ProductDetailPage() {
  const [location, navigate] = useLocation();
  const { addToCart, cart } = useCart();
  const [quantity, setQuantity] = useState(1);
  const { data: products, isLoading, isError, refetch } = useQuery<Product[]>({ queryKey: ["/api/products"] });
  const product = productForPath(location, products || []);
  useProductView(product);
  useEffect(() => { setQuantity(1); }, [product?.id]);
  useEffect(() => { if (product && location !== productPath(product)) navigate(variantPath(product), { replace: true }); }, [product, location, navigate]);
  if (isLoading) return <main id="main-content" className="shell section" aria-busy="true">Getting your snacks ready…</main>;
  if (isError) return <main id="main-content" className="shell section empty-state"><h1>We couldn't load this product.</h1><button className="btn-primary" onClick={() => refetch()}>Try again</button></main>;
  if (!product) return <main id="main-content" className="shell section empty-state"><h1>This crunch couldn't be found.</h1><Link className="btn-primary" href="/products">Explore all snacks</Link></main>;
  const detail = productDetails(product);
  const outOfStock = product.availability === "out_of_stock";
  const inBag = cart.items.find(item => item.product.id === product.id)?.quantity || 0;
  const atLimit = inBag >= MAX_ITEM_QUANTITY;
  const add = (buyNow = false) => { if (outOfStock || atLimit) return; addToCart(product, Math.min(quantity, MAX_ITEM_QUANTITY - inBag)); setQuantity(1); if (buyNow) navigate("/checkout"); };
  return <main id="main-content" className="product-detail-page">
    <section className="shell section"><nav className="breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/products">Snacks</Link><span>/</span><span aria-current="page">{product.name}</span></nav>
      <div className="detail-grid"><div><img className="detail-image" src={product.image} alt={`${detail.flavour} ${product.name}, ${detail.packSize || "single"} pack`} width="800" height="800" fetchPriority="high" /><p className="summary-note">Product imagery. Please refer to the pack label for the full product details.</p></div><div className="detail-copy"><span className="eyebrow">THE CRUNCH ERA · {detail.flavour.toUpperCase()}</span><h1>{product.name}</h1><p>{detail.description}</p><div className="detail-price"><Money paise={toPaise(product.price)} /></div><span className="price-caption">Per pack · delivery calculated in your bag</span><div><span className="pack-pill">{detail.packSize ? `${detail.packSize} · Single pack` : "Single pack"}</span></div><div className="purchase-row"><QuantitySelector value={quantity} onChange={setQuantity} name={product.name} max={Math.max(1, MAX_ITEM_QUANTITY - inBag)} /><button className="btn-primary" onClick={() => add()} disabled={atLimit || outOfStock}>{outOfStock ? "Out of stock" : atLimit ? "Pack limit reached" : "Add to bag"} <ArrowUpRight size={19} /></button></div><button className="btn-outline wide buy-now" disabled={atLimit || outOfStock} onClick={() => add(true)}>Buy now</button><p className="summary-note">{product.availability === "in_stock" ? "In stock · ready to order online. " : ""}Buy now adds your selection to your bag and takes you to checkout.</p><div className="detail-shipping"><strong><Truck size={16} className="inline mr-2" />Free delivery from ₹359</strong>₹70 below ₹359, based on product subtotal before discounts.<br /><Link href="/shipping" className="underline">CRUNCH10: 10% off products above ₹450. See terms.</Link></div><div className="faq-list">{productFaqs(product).map(faq => <details key={faq.question}><summary>{faq.question}<span aria-hidden="true">+</span></summary><p>{faq.answer}</p></details>)}<details open><summary>Flavour & pack details<span aria-hidden="true">+</span></summary><p>{detail.flavour}{detail.packSize && ` · ${detail.packSize} per pack`}. Choose the number of packs above, or mix flavours in your bag.</p></details><details><summary>Ingredients, nutrition & allergens<span aria-hidden="true">+</span></summary><div>{detail.ingredients && <p><strong>Ingredients:</strong> {detail.ingredients}</p>}{detail.allergenAdvice ? <p><strong>Allergen advice:</strong> {detail.allergenAdvice}</p> : <p><Link href="/contact" className="underline">Contact us</Link> for allergen information before ordering.</p>}{detail.nutrition && <table className="w-full text-base my-4"><caption className="text-left font-semibold mb-3">Nutritional information · per 100 g</caption><thead><tr className="border-b"><th scope="col" className="text-left py-2">Nutrient</th><th scope="col" className="text-right py-2">Per 100 g</th></tr></thead><tbody>{detail.nutrition.map(row => <tr key={row.name} className="border-b"><th scope="row" className="text-left font-normal py-2 pr-4">{row.name}</th><td className="text-right py-2 whitespace-nowrap">{row.value}</td></tr>)}</tbody></table>}<p>{productLabelNotice}</p></div></details>{detail.shelfLife && <details><summary>Shelf life<span aria-hidden="true">+</span></summary><p>{detail.shelfLife}</p></details>}<details><summary>Delivery & returns<span aria-hidden="true">+</span></summary><p>Delivery charges are shown before payment. For an estimated delivery time to your location, <Link href="/contact" className="underline">contact us</Link>. Read our <Link href="/terms-of-service" className="underline">returns and refund terms</Link> for damaged or incorrect items.</p></details></div></div></div>
    </section>
    <section className="shell section"><div className="section-heading"><div><span className="eyebrow">MAKE IT A MIX</span><h2>More crunch to discover.</h2></div><Link href="/products" className="text-link">All snacks ↗</Link></div><div className="product-grid">{products?.filter(item => item.id !== product.id).slice(0, 4).map(item => <ProductCard key={item.id} product={item} />)}</div></section>
    <div className="mobile-purchase"><div><strong>{product.name}</strong><small><Money paise={toPaise(product.price) * quantity} /> · {quantity} {quantity === 1 ? "pack" : "packs"}</small></div><button className="btn-primary" disabled={atLimit || outOfStock} onClick={() => add()}>{outOfStock ? "Out of stock" : atLimit ? "Pack limit reached" : "Add to bag"}</button></div>
  {detail.packSize === "60 g" && <section className="shell section"><span className="eyebrow">FROM THE JOURNAL</span><h2>Find your next crunch.</h2><p>Compare our four chips varieties, ingredients and flavours.</p><Link className="text-link" href="/blog/ragi-oats-moong-dal-mix-veg-chips-guide">Read the chips guide ↗</Link></section>}</main>;
}
