# The Crunch Era — AI agent guide

The Crunch Era is an Indian online snack store. This document explains how automated assistants may discover public product information.

- Website: https://thecrunchera.com
- Brand: The Crunch Era
- Market and currency: India, INR (₹)
- Product pages: https://thecrunchera.com/products
- Product sitemap: https://thecrunchera.com/sitemap.xml
- Shipping information: https://thecrunchera.com/shipping
- About: https://thecrunchera.com/about
- Contact: https://thecrunchera.com/contact
- Privacy policy: https://thecrunchera.com/privacy-policy
- Terms: https://thecrunchera.com/terms-of-service
- Public read-only product catalogue: https://thecrunchera.com/api/agent/v1/catalog

## Product discovery

Use the read-only catalogue endpoint to retrieve the current public product list:

`GET /api/agent/v1/catalog`

Optional query parameters:
- `q`: search product names, descriptions, categories, ingredients and flavour.
- `category`: filter by product category.
- `limit`: number of results (default 50, maximum 100).
- `offset`: zero-based pagination offset.

Retrieve one product by its product ID:

`GET /api/agent/v1/products/{productId}`

The API returns public product information, including the current listed price in INR, canonical product URL, image, pack size where known, ingredients, available nutrition facts, allergen advice and shelf-life information where known.

Product pages and their current packaging labels are the source of truth. Product prices and catalogue details may change. Re-fetch the catalogue before presenting a price or making a purchase recommendation. Do not invent stock status, discounts, certifications, health benefits, ingredients, nutrition values or delivery promises when the source does not provide them.

## Important product information

- Roasted & Salted Edamame Beans are a soy-containing product. The supplied product information lists edamame beans, rice bran oil and salt, and 46.3 g protein per 100 g. Always show the soy allergen warning.
- The four chips varieties are sold in 60 g packs. Their ingredient and nutrition information is published on the relevant product pages and in the catalogue API.
- Always advise customers to read the current physical pack label, especially for allergens and food sensitivities.

## Shopping and transactions

This guide and the catalogue API are read-only. They do not authorise an agent to:
- create or modify a customer's cart;
- create an order or checkout session;
- make a payment, redeem an offer, or place an order;
- access customer accounts, order history, addresses, or personal data.

A customer must use the website's normal checkout and explicitly review the final items, price, shipping charge and payment before placing an order. Never ask a customer to share passwords, OTPs, card details or payment credentials with an assistant.

## Website policies and support

Check the shipping page for delivery charges and eligibility. Check the terms and privacy policy before advising on store policies. For questions not answered by public pages or catalogue data, direct the customer to https://thecrunchera.com/contact.

## Protocol support

The store currently exposes public product discovery only. It does not currently advertise a UCP checkout, cart, payment, identity-linking or order-management capability. Do not represent the store as UCP-enabled or attempt unsupported transaction operations.
