import React from "react";
import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";

const range = [
  { name: "Moong Dal Chips", image: "moong_dal_chips.webp", href: "/products/moong-dal-chips" },
  { name: "Oats Chips", image: "oats_chips.webp", href: "/products/oats-chips" },
  { name: "Ragi Chips", image: "ragi_chips.webp", href: "/products/ragi-chips" },
  { name: "Mix Veg Chips", image: "mix_veg_chips.webp", href: "/products/mix-veg-chips" },
  { name: "Edamame Beans", image: "edamame-front.jpg", href: "/edamame-beans" },
];

/** Shared by the initial server HTML and the interactive storefront. */
export default function HomeHero() {
  return (
    <section className="hero shell product-first-hero">
      <div className="hero-heading">
        <span className="eyebrow">THE CRUNCH ERA · MAKE ROOM FOR GOOD SNACKS</span>
        <h1>Chips &amp; roasted<br /> <em>edamame beans.</em></h1>
      </div>
      <div className="hero-range" aria-label="Explore all five snack varieties">
        <span className="eyebrow">FIVE WAYS TO FIND YOUR CRUNCH</span>
        <div className="hero-range-grid">
          {range.map(product => (
            <Link key={product.name} href={product.href} className="hero-range-card">
              <img src={`/product-images/${product.image}`} alt={`The Crunch Era ${product.name}`} width="400" height="400" decoding="async" />
              <span>{product.name}</span>
            </Link>
          ))}
        </div>
        <p>Different snacks. A shared love of crunch.</p>
      </div>
      <div className="hero-copy">
        <p>From flavour-packed chips to roasted edamame beans, find a little something for every snack moment. Open a pack. Reach for a jar. Make the break yours.</p>
        <div className="hero-actions">
          <Link href="/products" className="btn-primary">Shop snacks <ArrowUpRight size={20} /></Link>
          <Link href="/about" className="text-link">Meet the brand</Link>
        </div>
        <div className="hero-footnote"><span>Chips & roasted edamame</span><span>Find your favourite</span></div>
      </div>
    </section>
  );
}
