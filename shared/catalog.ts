import { edamame } from "./edamame";
import type { Product } from "./schema";

// Ingredients and product facts supplied by the owner from their Amazon listings.
// No certification, health or review claims are inferred from marketing imagery.
const details: Record<string, { flavour: string; description: string; tone: string; ingredients?: string; shelfLife?: string; metaDescription?: string }> = {
  "ragi chips": { flavour: "Peri Peri", description: "Ragi chips with a bold, spicy and tangy Peri Peri seasoning. Made with ragi flour, urad dal flour and tapioca starch, and cooked in rice bran oil for a satisfying crunch. Take a 60 g pack along for an office break, a journey or an evening snack.", tone: "peach", ingredients: "Ragi Flour, Urad Dal Flour, Tapioca (Sabudana) Starch, Rice Bran Oil, Himalayan Pink Salt, Spices and Condiments.", metaDescription: "Shop Peri Peri Ragi Chips in a 60 g pack. Made with ragi, urad dal and tapioca starch, cooked in rice bran oil. Explore ingredients and order online." },
  "oats chips": { flavour: "Indian Masala", description: "Crispy oats chips with Indian masala flavour, made with 76% oats, urad dal and tapioca starch. Cooked in rice bran oil and seasoned with Himalayan pink salt and spices. Enjoy a 60 g pack whenever you feel like a savoury snack.", tone: "lilac", ingredients: "Oats Flour, Urad Dal Flour, Tapioca Starch, Rice Bran Oil, Himalayan Pink Salt, Spices & Condiments.", metaDescription: "Shop Oats Chips with Indian masala flavour in a 60 g pack. Made with 76% oats and cooked in rice bran oil. View ingredients and order online.", shelfLife: "6 months. Check the pack for the manufacture and best-before dates." },
  "moong dal chips": { flavour: "Indian Masala", description: "Light, crunchy moong dal chips with Indian masala seasoning. Made with 76% moong dal, blended with urad dal and tapioca starch, and cooked in rice bran oil. Open a 60 g pack for a savoury crunch at tea time or between everyday plans.", tone: "mint", ingredients: "Moong Dal Flour, Urad Dal Flour, Tapioca Starch, Rice Bran Oil, Himalayan Pink Salt, Spices & Condiments.", metaDescription: "Shop Moong Dal Chips in a 60 g pack. Made with 76% moong dal, Indian masala seasoning and rice bran oil. Explore ingredients and order online.", shelfLife: "6 months. Check the pack for the manufacture and best-before dates." },
  "mix veg chips": { flavour: "Indian Masala", description: "The Crunch Era Mix Veg Chips are mixed vegetable chips made with beetroot, palak (spinach), carrot, urad dal flour and tapioca starch. The Indian Masala flavour is savoury and crisp, cooked in rice bran oil without maida or palm oil. Each 60 g pack is ready to eat at tea time, at your desk or on the go.", tone: "yellow", ingredients: "Beetroot, Spinach, Carrot, Urad Dal Flour, Tapioca Starch, Rice Bran Oil, Himalayan Pink Salt, Spices & Condiments.", metaDescription: "Buy Mix Veg Chips (mixed vegetable chips) made with beetroot, spinach and carrot. Indian Masala, 60 g, no maida or palm oil. Order from The Crunch Era." },
};
// Owner confirmed on 2026-09-30 that this label panel applies to all four
// current chips. Net pack weight is 60 g; publish only the label's per-100-g
// values, not its outdated 70-g serving or RDA percentages.
const nutritionPer100g = [
  { name: "Energy", value: "452 kcal" },
  { name: "Protein", value: "11.2 g" },
  { name: "Carbohydrates", value: "70.1 g" },
  { name: "Total sugars", value: "4.5 g" },
  { name: "Added sugar", value: "0 g" },
  { name: "Dietary fibre", value: "10.5 g" },
  { name: "Total fat", value: "16.2 g" },
  { name: "Saturated fat", value: "4.0 g" },
  { name: "Trans fat", value: "0 g" },
  { name: "Cholesterol", value: "0 mg" },
  { name: "Sodium", value: "595 mg" },
];
const allergenAdvice = "This product is packaged in a facility that handles soybeans, mustard, sesame, peanuts, and tree nuts.";
export type ProductDetails = {
  flavour: string;
  description: string;
  tone: string;
  packSize?: string | null;
  ingredients?: string;
  allergenAdvice?: string;
  shelfLife?: string;
  metaDescription?: string;
  nutrition?: { name: string; value: string }[];
  preparationMethod?: string;
  manufacturer?: string;
  origin?: string;
};

export function productDetails(product: Pick<Product, "name" | "description">): ProductDetails {
  if (/edamame/i.test(product.name)) return { ...edamame, tone: "mint", packSize: product.name.match(/(150\s*g|400\s*g|800\s*g|1\s*kg)/i)?.[1] || edamame.packSize, shelfLife: undefined, metaDescription: "Discover Classic Salt roasted edamame beans from The Crunch Era. Ingredients, soy allergen advice and protein and fibre information per 100 g." };
  const known = details[product.name.toLowerCase().trim()];
  return { ...known, description: known?.description || product.description, flavour: known?.flavour || "Chips", tone: known?.tone || "lilac", packSize: known ? "60 g" : null, nutrition: known ? nutritionPer100g : undefined, allergenAdvice: known ? allergenAdvice : undefined };
}
export function publicProduct(product: Product): Product {
  return { ...product, description: productDetails(product).description, badge: null };
}

export const productLabelNotice = "Packaging information may change. Always read the ingredients, allergen advice, warnings and directions on the pack before consuming.";

// The same visible answers are used in server HTML and structured data.
export function productFaqs(product: Pick<Product, "name" | "description">) {
  const detail = productDetails(product);
  const beans = /edamame/i.test(product.name);
  const mixVeg = product.name.toLowerCase().trim() === 'mix veg chips';
  return [
    ...(beans ? [
      { question: "What are roasted edamame beans?", answer: "These are whole young soybeans roasted and salted for a crunchy, ready-to-eat snack. The Crunch Era Classic Salt version contains edamame beans, rice bran oil and salt, and contains soy." },
      { question: "How much protein is in roasted edamame beans?", answer: "The Crunch Era Classic Salt nutrition information lists 46.3 g protein and 14.92 g dietary fibre per 100 g. A weighed 30 g portion contains about 13.9 g protein and 4.48 g fibre, calculated from the label; this is not a serving recommendation." },
      { question: "Where can I buy roasted edamame beans online in India?", answer: "Choose your preferred size on this product page, add it to your bag and review delivery and the total before payment. The selection includes 150 g, 400 g, 800 g and 1 kg jars, subject to availability." },
    ] : mixVeg ? [
      { question: "What are Mix Veg Chips made of?", answer: "The Crunch Era Mix Veg Chips combine beetroot, palak (spinach), carrot, urad dal flour, tapioca starch, rice bran oil, Himalayan pink salt and spices. They have Indian Masala flavour and come in 60 g packs." },
      { question: "Do these mixed vegetable chips contain palm oil or maida?", answer: "Rice bran oil is used in this product, and neither palm oil nor maida is listed in the ingredients. Always check the current pack for updated information and allergen advice." },
      { question: "How much protein and fibre is in a 60 g Mix Veg Chips pack?", answer: "The label values are 11.2 g protein and 10.5 g dietary fibre per 100 g. That works out to approximately 6.72 g protein and 6.3 g fibre for a full 60 g pack. These are calculations, not a recommended portion." },
    ] : []),
    { question: beans ? "Which edamame sizes can I choose?" : "What flavour and pack size is this?", answer: beans ? "Choose a 150 g, 400 g, 800 g or 1 kg jar of Classic Salt roasted edamame beans. Select your size before adding it to your bag." : `${product.name} comes in a ${detail.packSize || 'single'} pack with ${detail.flavour} flavour. Choose your quantity above.` },
    { question: "How can I enjoy it?", answer: beans ? "Enjoy the roasted and salted beans straight from the jar, serve a bowl during a work break, or sprinkle them over a salad or stir-fried vegetables for extra crunch." : `Enjoy ${product.name} straight from the pack at tea time, during a desk break or on a journey. You can mix different chips in the same order.` },
    { question: "Where can I check ingredients and allergens?", answer: `${detail.ingredients ? `Ingredients: ${detail.ingredients} ` : ''}${detail.allergenAdvice || 'Contact us for allergen information before ordering.'} Always check the current pack label before eating.` },
    { question: "What is the shelf life?", answer: detail.shelfLife || "Please check the manufacture and best-before dates on your pack. Contact us before ordering if you need the shelf-life details for the current batch." },
  ];
}
