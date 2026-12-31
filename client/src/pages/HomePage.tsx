import EdamameFeature from "@/components/EdamameFeature";
import HomeHero from "@/components/HomeHero";
import { Link } from "wouter";
import { ArrowUpRight, ShoppingBag, Package, ShieldCheck } from "lucide-react";
import ProductGrid from "@/components/ProductGrid";
import Faq from "@/components/Faq";

export default function HomePage() {
  return <main id="main-content">
    <HomeHero />
    <div className="flavour-ribbon" aria-label="Our snack range"><span>RAGI</span><span aria-hidden="true">✳</span><span>OATS</span><span aria-hidden="true">✳</span><span>MOONG DAL</span><span aria-hidden="true">✳</span><span>MIX VEG</span><span aria-hidden="true">✳</span><span>EDAMAME</span></div>
    <section className="section shell" id="shop"><div className="section-heading"><div><span className="eyebrow">MEET YOUR SNACK ROTATION</span><h2>Choose your crunch.</h2></div><Link href="/products" className="text-link">Shop all snacks <ArrowUpRight size={18} /></Link></div><ProductGrid limit={4} /></section>
    <EdamameFeature />
    <section className="section shell"><div className="brand-panel"><div className="brand-panel-image"><img src="/product-images/oats_chips.webp" width="800" height="800" loading="lazy" alt="Indian Masala Oats Chips from The Crunch Era" /></div><div className="brand-panel-copy"><span className="eyebrow">DIFFERENT CHIPS. SAME SNACK MOOD.</span><h2>Life's too short<br />for a boring break.</h2><p>Desk-side munching. Movie-night sharing. The pause between plans. There's always room for a little crunch.</p><p>Explore familiar Indian Masala flavours or turn things up with Peri Peri ragi chips. Mix your favourites, one pack at a time.</p><Link href="/products" className="btn-primary">Build your snack bag <ArrowUpRight size={19} /></Link></div></div></section>
    <section className="shell service-strip" aria-label="Shopping benefits"><div><Package /><span><strong>Your mix, your way</strong>Choose individual packs. Mix any flavours.</span></div><div><ShoppingBag /><span><strong>Clear before checkout</strong>Delivery and discounts shown in your bag.</span></div><div><ShieldCheck /><span><strong>Pay through Razorpay</strong>UPI, cards and netbanking at checkout.</span></div></section>
    <Faq />
    <section className="shell final-cta"><span className="eyebrow">GOOD BREAKS START HERE</span><h2>Got a snack mood?<br />We've got the crunch.</h2><Link href="/products" className="btn-light">Explore the snacks <ArrowUpRight size={20} /></Link><span aria-hidden="true" className="cta-spark">✳</span></section>
  </main>;
}
