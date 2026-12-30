import { registerGrowthRoutes, linkGrowthOrder, recordGrowthPayment } from "./growth";
import type { Express } from "express";
import { notifyContactQuery } from "./contactNotification";
import { z } from "zod";
import { createServer, type Server } from "http";
import { OAuth2Client } from "google-auth-library";
import crypto from "crypto";
import { registerShippingPlannerRoutes } from "./shippingPlannerRoutes";
import { selectedShippingRate } from "./shippingQuotes";
import { storage } from "./storage";
import { quoteCart, PricingError } from "./pricing";
import { shipmentTrackingUrl } from "../shared/shipping";
import { delhiveryConfig, parcelSchema, checkDelhiveryServiceability, createDelhiveryShipment, trackDelhiveryShipment } from "./delhivery";
import { productDetails, productLabelNotice } from "../shared/catalog";
import { publicCatalogProduct } from "./catalogStock";
import { productPath, variantPath, SITE_URL } from "../shared/seo";
import { registerSeoRoutes } from "./seo";
import { insertNewsletterSchema, insertContactSchema, checkoutSchema, quoteSchema } from "@shared/schema";

const googleClient = process.env.GOOGLE_CLIENT_ID
  ? new OAuth2Client(process.env.GOOGLE_CLIENT_ID)
  : null;

export async function registerRoutes(app: Express): Promise<Server> {
  registerSeoRoutes(app);

  // Read-only catalogue designed for search engines and shopping assistants.
  // Keep the response intentionally limited to public product facts; never expose orders or customer data.
  const toAgentProduct = (product: Awaited<ReturnType<typeof storage.getAllProducts>>[number]) => {
    const details = productDetails(product);
    return {
      id: product.id,
      name: product.name,
      description: details.description || product.description,
      category: product.category,
      price: {
        amount: Number(product.price).toFixed(2),
        currency: "INR",
      },
      productUrl: `${SITE_URL}${productPath(product)}`,
      variantUrl: `${SITE_URL}${variantPath(product)}`,
      imageUrl: new URL(product.image, SITE_URL).href,
      availability: product.availability || null,
      packSize: details.packSize || null,
      flavour: details.flavour || null,
      preparationMethod: details.preparationMethod || null,
      manufacturer: details.manufacturer || null,
      countryOfOrigin: details.origin || null,
      ingredients: details.ingredients || null,
      nutritionPer100g: details.nutrition || null,
      allergenAdvice: details.allergenAdvice || null,
      shelfLife: details.shelfLife || null,
      labelNotice: productLabelNotice,
    };
  };

  app.get("/api/agent/v1/catalog", async (req, res) => {
    try {
      const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 120).toLowerCase() : "";
      const category = typeof req.query.category === "string" ? req.query.category.trim().slice(0, 80).toLowerCase() : "";
      const rawLimit = typeof req.query.limit === "string" ? Number.parseInt(req.query.limit, 10) : 50;
      const rawOffset = typeof req.query.offset === "string" ? Number.parseInt(req.query.offset, 10) : 0;
      const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;
      const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;

      const allProducts = (await storage.getAllProducts()).map(publicCatalogProduct);
      const filtered = allProducts.filter((product) => {
        const details = productDetails(product);
        const matchesCategory = !category || product.category.toLowerCase() === category;
        // Search across the same public facts shown on product pages and returned
        // by the agent catalogue. This lets queries such as "protein", "soy",
        // "Peri Peri", or "60 g" find relevant products without adding claims.
        const searchable = [
          product.name,
          product.description,
          product.category,
          details.flavour,
          details.packSize || "",
          details.ingredients || "",
          details.allergenAdvice || "",
          details.shelfLife || "",
          ...(details.nutrition || []).flatMap((row: { name: string; value: string }) => [row.name, row.value]),
        ].join(" ").toLowerCase();
        return matchesCategory && (!q || searchable.includes(q));
      });
      const products = filtered.slice(offset, offset + limit).map(toAgentProduct);

      res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      res.json({
        brand: "The Crunch Era",
        website: SITE_URL,
        currency: "INR",
        count: filtered.length,
        limit,
        offset,
        products,
      });
    } catch (error) {
      console.error("[agent-catalog] Failed to fetch public catalogue", error);
      res.status(500).json({ error: "Failed to fetch public catalogue" });
    }
  });

  app.get("/api/agent/v1/products/:id", async (req, res) => {
    try {
      const product = await storage.getProductById(req.params.id);
      if (!product) return res.status(404).json({ error: "Product not found" });
      res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      res.json(toAgentProduct(publicCatalogProduct(product)));
    } catch (error) {
      console.error("[agent-catalog] Failed to fetch public product", error);
      res.status(500).json({ error: "Failed to fetch public product" });
    }
  });

  // Get all products
  app.get("/api/products", async (_req, res) => {
    try {
      const products = await storage.getAllProducts();
      res.json(products.map(publicCatalogProduct));
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch products" });
    }
  });

  // Get product by ID
  app.get("/api/products/:id", async (req, res) => {
    try {
      const product = await storage.getProductById(req.params.id);
      if (!product) {
        return res.status(404).json({ error: "Product not found" });
      }
      res.json(publicCatalogProduct(product));
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch product" });
    }
  });

  // Get products by category
  app.get("/api/products/category/:category", async (req, res) => {
    try {
      const products = await storage.getProductsByCategory(req.params.category);
      res.json(products.map(publicCatalogProduct));
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch products" });
    }
  });

  // Newsletter subscription
  app.post("/api/newsletter", async (req, res) => {
    try {
      const validatedData = insertNewsletterSchema.parse(req.body);
      const newsletter = await storage.createNewsletterSubscription(validatedData);
      res.status(201).json(newsletter);
    } catch (error: any) {
      if (error.message === "Email already subscribed") {
        return res.status(400).json({ error: "This email is already subscribed" });
      }
      res.status(400).json({ error: "Invalid request data" });
    }
  });

  // Contact form submission
  app.post("/api/contact", async (req, res) => {
    try {
      const validatedData = insertContactSchema.extend({
        name: z.string().trim().min(2).max(120),
        email: z.string().trim().email().max(254),
        subject: z.string().trim().min(1).max(200),
        message: z.string().trim().min(1).max(5000),
      }).parse(req.body);
      const contact = await storage.createContact(validatedData);
      await notifyContactQuery(contact);
      res.status(201).json(contact);
    } catch (error) {
      res.status(400).json({ error: "Invalid request data" });
    }
  });

  // Sign in with Google: verify the ID token the frontend received from
  // Google Identity Services, then create/find the matching user and start
  // a session.
  app.post("/api/auth/google", async (req, res) => {
    try {
      if (!googleClient || !process.env.GOOGLE_CLIENT_ID) {
        return res
          .status(500)
          .json({ error: "Google sign-in is not configured on the server" });
      }

      const { credential } = req.body as { credential?: string };
      if (!credential) {
        return res.status(400).json({ error: "Missing credential" });
      }

      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.sub || !payload.email) {
        return res.status(401).json({ error: "Invalid Google token" });
      }

      let user = await storage.getUserByGoogleId(payload.sub);
      if (!user) {
        user = await storage.createUser({
          googleId: payload.sub,
          email: payload.email,
          name: payload.name ?? payload.email,
          avatarUrl: payload.picture ?? null,
        });
      }

      req.session.userId = user.id;
      res.json(user);
    } catch (error) {
      console.error("[auth] Google sign-in failed:", error);
      res.status(401).json({ error: "Google sign-in failed" });
    }
  });

  // Current signed-in user, or null if not signed in
  app.get("/api/auth/me", async (req, res) => {
    if (!req.session.userId) {
      return res.json(null);
    }
    const user = await storage.getUserById(req.session.userId);
    res.json(user ?? null);
  });

  // Sign out
  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(() => {
      res.clearCookie("connect.sid");
      res.json({ success: true });
    });
  });

  // Checkout requires being signed in — an order always belongs to a
  // real user (see the Phase 4 decision: no guest checkout for now).
  function requireAuth(
    req: import("express").Request,
    res: import("express").Response,
    next: import("express").NextFunction,
  ) {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Sign in required to checkout" });
    }
    next();
  }

  // Restricts a route to whichever Google account(s) are listed in
  // ADMIN_EMAILS (comma-separated). Anyone else — including other
  // signed-in customers — gets a 403, even though they're authenticated.
  async function requireAdmin(
    req: import("express").Request,
    res: import("express").Response,
    next: import("express").NextFunction,
  ) {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Sign in required" });
    }
    const adminEmails = (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    if (adminEmails.length === 0) {
      return res.status(500).json({ error: "Admin access is not configured on the server." });
    }

    const user = await storage.getUserById(req.session.userId);
    if (!user || !adminEmails.includes(user.email.toLowerCase())) {
      return res.status(403).json({ error: "Admin access required" });
    }
    next();
  }

  registerGrowthRoutes(app, requireAdmin);

  // Public quote: all prices are read from storage, never from client totals.
  app.post("/api/checkout/quote", async (req, res) => {
    const parsed = quoteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Please check the items and quantities in your cart." });
    try {
      const quote = await quoteCart(storage, parsed.data.items, parsed.data.promoCode);
      res.set("Cache-Control", "no-store").json(quote);
    } catch (error) {
      if (!(error instanceof PricingError)) console.error("[checkout/quote] Catalog lookup failed", { name: error instanceof Error ? error.name : "UnknownError" });
      res.status(error instanceof PricingError ? 400 : 503).json({ error: error instanceof PricingError ? error.message : "Prices could not be loaded. Please try again." });
    }
  });

  // Creates an order from the cart. The server re-looks-up each product's
  // real price rather than trusting whatever the client sends — this is
  // the authoritative source of truth for what gets charged.
  app.post("/api/orders", requireAuth, async (req, res) => {
    try {
      const parsed = checkoutSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.flatten() });
      }
      const checkout = parsed.data;

      const quote = await quoteCart(storage, checkout.items, checkout.promoCode);
      if (quote.promoError) return res.status(400).json({ error: quote.promoError });
      if (checkout.expectedTotalPaise !== quote.totalPaise) {
        return res.status(409).json({ error: "Your cart price changed. Review the refreshed total before paying." });
      }

      const order = await storage.createOrder(
        {
          userId: req.session.userId!,
          subtotal: (quote.subtotalPaise / 100).toFixed(2),
          shippingCharge: (quote.shippingPaise / 100).toFixed(2),
          discountAmount: (quote.discountPaise / 100).toFixed(2),
          promoCode: quote.promoCode,
          total: (quote.totalPaise / 100).toFixed(2),
          shippingName: checkout.shippingName,
          shippingPhone: checkout.shippingPhone,
          shippingAddressLine1: checkout.shippingAddressLine1,
          shippingAddressLine2: checkout.shippingAddressLine2 || null,
          shippingCity: checkout.shippingCity,
          shippingState: checkout.shippingState,
          shippingPincode: checkout.shippingPincode,
        },
        quote.lineItems,
      );

      await linkGrowthOrder(req, order.id);
      res.status(201).json(order);
    } catch (error) {
      console.error("Create order error:", error);
      res.status(error instanceof PricingError ? 400 : 500).json({ error: error instanceof PricingError ? error.message : "Failed to create order. Please try again." });
    }
  });

  // List the signed-in user's past orders.
  app.get("/api/orders", requireAuth, async (req, res) => {
    try {
      const userOrders = await storage.getOrdersByUserId(req.session.userId!);
      res.json(userOrders);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch orders" });
    }
  });

  // A single order's detail, including its line items. Only the order's
  // owner can view it.
  app.get("/api/orders/:id", requireAuth, async (req, res) => {
    try {
      const order = await storage.getOrderById(req.params.id);
      if (!order || order.userId !== req.session.userId) {
        return res.status(404).json({ error: "Order not found" });
      }
      const items = await storage.getOrderItems(order.id);
      res.json({ ...order, items });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch order" });
    }
  });

  // Creates a matching Razorpay order for one of our (already-created,
  // still-pending) orders, and returns what the frontend needs to open
  // Razorpay's Checkout widget. Amount is recalculated from the order
  // stored in our DB — never trust an amount from the client.
  app.post("/api/checkout/create-razorpay-order", requireAuth, async (req, res) => {
    try {
      const { orderId } = req.body;
      if (!orderId || typeof orderId !== "string") {
        return res.status(400).json({ error: "Missing orderId" });
      }

      const order = await storage.getOrderById(orderId);
      if (!order || order.userId !== req.session.userId) {
        return res.status(404).json({ error: "Order not found" });
      }
      if (order.status !== "pending") {
        return res
          .status(400)
          .json({ error: `Order is already ${order.status}` });
      }
      if (!process.env.RAZORPAY_KEY_ID) {
        return res.status(500).json({ error: "Payments are not configured on the server." });
      }

      const { razorpay } = await import("./razorpay");
      // Razorpay amounts are in the smallest currency unit (paise for INR).
      const amountInPaise = Math.round(parseFloat(order.total) * 100);

      const razorpayOrder = await razorpay.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt: order.id,
        notes: { orderId: order.id },
      });

      await storage.setOrderRazorpayOrderId(order.id, razorpayOrder.id);

      res.json({
        razorpayOrderId: razorpayOrder.id,
        amount: amountInPaise,
        currency: "INR",
        keyId: process.env.RAZORPAY_KEY_ID,
      });
    } catch (error) {
      console.error("Create Razorpay order error:", error);
      res.status(500).json({ error: "Failed to start payment" });
    }
  });

  // Called by the frontend right after Razorpay's Checkout widget reports
  // success. We independently verify the signature server-side — this is
  // the step that actually proves the payment is real, not spoofed by
  // someone just calling this endpoint directly with fake IDs.
  app.post("/api/checkout/verify", requireAuth, async (req, res) => {
    try {
      const {
        orderId,
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      } = req.body;

      if (
        !orderId ||
        !razorpay_order_id ||
        !razorpay_payment_id ||
        !razorpay_signature
      ) {
        return res.status(400).json({ error: "Missing payment verification fields" });
      }

      const order = await storage.getOrderById(orderId);
      if (!order || order.userId !== req.session.userId) {
        return res.status(404).json({ error: "Order not found" });
      }
      if (order.razorpayOrderId !== razorpay_order_id) {
        return res.status(400).json({ error: "Order/payment mismatch" });
      }
      if (!process.env.RAZORPAY_KEY_SECRET) {
        return res.status(500).json({ error: "Payments are not configured on the server." });
      }

      const expectedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest("hex");

      if (expectedSignature !== razorpay_signature) {
        return res.status(400).json({ error: "Payment verification failed" });
      }

      const updated = await storage.markOrderPaid(order.id, razorpay_payment_id);

      void recordGrowthPayment(order.id);

      // Only the request that atomically changes pending -> paid sends notifications.
      if (updated) {
        const items = await storage.getOrderItems(order.id);
        const { notifyNewOrder } = await import("./notifications");
        notifyNewOrder(updated, items).catch((err) =>
          console.error("Order notification failed:", err),
        );
      }

      res.json(updated ?? await storage.getOrderById(order.id));
    } catch (error) {
      console.error("Verify payment error:", error);
      res.status(500).json({ error: "Failed to verify payment" });
    }
  });

  // Safety net: Razorpay calls this directly if configured in the
  // dashboard (Settings → Webhooks), independent of whether the browser
  // successfully called /verify (e.g. if the tab was closed mid-payment).
  // Uses the raw request body for signature verification, per Razorpay's
  // requirements — see server/index.ts, which captures req.rawBody.
  app.post("/api/webhooks/razorpay", async (req, res) => {
    try {
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
      if (!webhookSecret) {
        console.warn("RAZORPAY_WEBHOOK_SECRET not set — ignoring webhook.");
        return res.status(200).send("ok");
      }

      const signature = req.headers["x-razorpay-signature"];
      if (typeof signature !== "string" || !req.rawBody) {
        return res.status(400).send("Missing signature or body");
      }

      const expected = crypto
        .createHmac("sha256", webhookSecret)
        .update(req.rawBody as Buffer)
        .digest("hex");

      if (expected !== signature) {
        return res.status(400).send("Invalid signature");
      }

      const event = req.body;
      if (event.event === "payment.captured") {
        const payment = event.payload?.payment?.entity;
        const razorpayOrderId = payment?.order_id;
        const razorpayPaymentId = payment?.id;

        if (razorpayOrderId) {
          const order = await storage.getOrderByRazorpayOrderId(razorpayOrderId);
          if (order && order.status === "pending") {
            const updated = await storage.markOrderPaid(order.id, razorpayPaymentId);
            void recordGrowthPayment(order.id);
            if (updated) {
              const items = await storage.getOrderItems(order.id);
              const { notifyNewOrder } = await import("./notifications");
              notifyNewOrder(updated, items).catch((err) =>
                console.error("Order notification failed:", err),
              );
            }
          }
        }
      }

      res.status(200).send("ok");
    } catch (error) {
      console.error("Razorpay webhook error:", error);
      res.status(500).send("Webhook processing failed");
    }
  });

  // Admin: list every order across all customers, newest first, with
  // basic customer info attached so you don't have to cross-reference
  // the users table by hand.
  app.get("/api/admin/orders", requireAdmin, async (req, res) => {
    try {
      const allOrders = await storage.getAllOrders();
      const ordersWithCustomer = await Promise.all(
        allOrders.map(async (order) => {
          const customer = await storage.getUserById(order.userId);
          return {
            ...order,
            customerName: customer?.name ?? "Unknown",
            customerEmail: customer?.email ?? "Unknown",
          };
        }),
      );
      res.json(ordersWithCustomer);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch orders" });
    }
  });

  // Admin: single order detail, including line items — same shape as the
  // customer-facing GET /api/orders/:id, just without the ownership check.
  app.get("/api/admin/orders/:id", requireAdmin, async (req, res) => {
    try {
      const order = await storage.getOrderById(req.params.id);
      if (!order) {
        return res.status(404).json({ error: "Order not found" });
      }
      const [items, customer] = await Promise.all([
        storage.getOrderItems(order.id),
        storage.getUserById(order.userId),
      ]);
      res.json({
        ...order,
        items,
        customerName: customer?.name ?? "Unknown",
        customerEmail: customer?.email ?? "Unknown",
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch order" });
    }
  });

  // Admin: update an order's fulfillment status (e.g. mark as shipped).
  app.patch("/api/admin/orders/:id/status", requireAdmin, async (req, res) => {
    try {
      const { status } = req.body;
      const allowed = ["pending", "paid", "shipped", "delivered", "cancelled"];
      if (!allowed.includes(status)) {
        return res.status(400).json({ error: `Status must be one of: ${allowed.join(", ")}` });
      }
      const updated = await storage.updateOrderStatus(req.params.id, status);
      if (!updated) {
        return res.status(404).json({ error: "Order not found" });
      }
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to update order status" });
    }
  });

  registerShippingPlannerRoutes(app, requireAdmin);

  app.get("/api/admin/shipping/providers", requireAdmin, (_req, res) => {
    try {
      const config = delhiveryConfig();
      res.json({ delhiveryAvailable: true, delhiveryEnvironment: config.environment });
    } catch {
      res.json({ delhiveryAvailable: false, delhiveryEnvironment: null });
    }
  });

  app.post("/api/admin/orders/:id/create-delhivery-shipment", requireAdmin, async (req, res) => {
    let claimed = false;
    try {
      const order = await storage.getOrderById(req.params.id);
      if (!order) return res.status(404).json({ error: "Order not found" });
      if (order.status !== "paid") return res.status(400).json({ error: "Only paid orders can be booked" });
      if (order.shiprocketShipmentId || order.awbCode || order.shipmentBookingState) return res.status(409).json({ error: "A shipment exists or a booking needs review. Check the existing provider before booking again." });
      if (Number(order.total) >= 50000) return res.status(400).json({ error: "This high-value shipment needs invoice/e-waybill review. Book it through Delhivery One." });
      const selected = await selectedShippingRate(order, req.body, "delhivery");
      const config = delhiveryConfig();
      const items = await storage.getOrderItems(order.id);
      if (!items.length) return res.status(400).json({ error: "Cannot ship an order without items" });
      await checkDelhiveryServiceability(order.shippingPincode);
      const booking = await storage.claimShipmentBooking(order.id, "delhivery", config.environment);
      if (!booking) return res.status(409).json({ error: "Another booking has started. Refresh this order before proceeding." });
      claimed = true;
      const shipment = await createDelhiveryShipment(order, items, selected.parcel);
      const updated = await storage.updateOrderShipping(order.id, {
        ...shipment, shipmentBookingState: "created",
        trackingUrl: shipmentTrackingUrl({ shippingProvider: "delhivery", awbCode: shipment.awbCode }),
        shippingStatus: "Courier assigned — arrange pickup in Delhivery One",
      });
      if (!updated) throw new Error("Booking accepted but order could not be saved; reconcile in Delhivery One");
      // Sandbox bookings must never send real dispatch emails.
      if (config.environment === "production") {
        const { notifyCourierAssigned } = await import("./notifications");
        await notifyCourierAssigned(updated);
      }
      res.json(updated);
    } catch (error) {
      if (claimed) await storage.updateOrderShipping(req.params.id, { shipmentBookingState: "needs_review" }).catch(() => {});
      res.status(claimed ? 502 : 400).json({ error: error instanceof Error ? error.message : "Delhivery shipment could not be created" });
    }
  });

  // Admin: create a Shiprocket shipment for a paid order and assign a
  // courier, in one action ("Ship Now"). Weight/dimensions are supplied by
  // the admin per-order since actual packed weight varies by order size.
  // Admin, step 1 (free): creates the order + shipment record in
  // Shiprocket, but does NOT assign a courier yet. Shiprocket doesn't have
  // a sandbox/test mode — assigning a courier (step 2) is what actually
  // reserves a slot and typically deducts from your wallet balance, so
  // this step is kept separate and free to let you inspect/verify before
  // committing to that cost.
  app.post("/api/admin/orders/:id/create-shipment", requireAdmin, async (req, res) => {
    let claimed = false;
    try {
      let { weightKg, lengthCm, breadthCm, heightCm } = req.body;
      if (!parcelSchema.safeParse({ weightKg, lengthCm, breadthCm, heightCm }).success) {
        return res.status(400).json({
          error: "weightKg, lengthCm, breadthCm, and heightCm are all required",
        });
      }

      const order = await storage.getOrderById(req.params.id);
      if (!order) {
        return res.status(404).json({ error: "Order not found" });
      }
      if (order.status !== "paid") {
        return res.status(400).json({
          error: `Can only ship paid orders (this order is ${order.status})`,
        });
      }
      if (order.shiprocketShipmentId || order.awbCode || order.shipmentBookingState) {
        return res.status(409).json({ error: "A shipment exists or a booking needs review. Check the existing provider first." });
      }

      if (req.body.planId) {
        const selected = await selectedShippingRate(order, req.body, "shiprocket");
        ({ weightKg, lengthCm, breadthCm, heightCm } = selected.parcel);
      }
      const [items, customer] = await Promise.all([
        storage.getOrderItems(order.id),
        storage.getUserById(order.userId),
      ]);

      if (!items.length) return res.status(400).json({ error: "Cannot ship an order without items" });
      const { createShiprocketOrder } = await import("./shiprocket");

      if (!process.env.SHIPROCKET_EMAIL || !process.env.SHIPROCKET_PASSWORD || !process.env.SHIPROCKET_PICKUP_LOCATION) {
        return res.status(400).json({ error: "Shiprocket account credentials and pickup location must be configured before booking." });
      }
      const booking = await storage.claimShipmentBooking(order.id, "shiprocket", "production");
      if (!booking) return res.status(409).json({ error: "Another shipment booking has started. Refresh the order." });
      claimed = true;
      const { shiprocketOrderId, shipmentId } = await createShiprocketOrder({
        orderId: order.id,
        subtotal: Number((Number(order.subtotal) - Number(order.discountAmount)).toFixed(2)),
        shippingCharge: Number(order.shippingCharge),
        discountAmount: Number(order.discountAmount),
        customerName: order.shippingName,
        customerEmail: customer?.email || "orders@thecrunchera.com",
        customerPhone: order.shippingPhone,
        addressLine1: order.shippingAddressLine1,
        addressLine2: order.shippingAddressLine2,
        city: order.shippingCity,
        state: order.shippingState,
        pincode: order.shippingPincode,
        items: items.map((item) => ({
          name: item.productName,
          sku: item.productId,
          units: item.quantity,
          sellingPrice: parseFloat(item.unitPrice),
        })),
        weightKg: parseFloat(weightKg),
        lengthCm: parseFloat(lengthCm),
        breadthCm: parseFloat(breadthCm),
        heightCm: parseFloat(heightCm),
      });

      const updated = await storage.updateOrderShipping(order.id, {
        shiprocketOrderId,
        shipmentBookingState: "created",
        shiprocketShipmentId: shipmentId,
        shippingStatus: "Shipment created — courier not yet assigned",
      });

      res.json(updated);
    } catch (error) {
      if (claimed) await storage.updateOrderShipping(req.params.id, { shipmentBookingState: "needs_review" }).catch(() => {});
      console.error("Shiprocket create-shipment error:", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "Failed to create shipment",
      });
    }
  });

  // Admin, step 2 (billable): assigns an actual courier to an
  // already-created shipment. This is the step that reserves a real
  // courier slot — typically deducts from your Shiprocket wallet balance.
  // Only call this when you're actually ready to ship the package.
  app.post("/api/admin/orders/:id/assign-courier", requireAdmin, async (req, res) => {
    let claimed = false;
    try {
      const order = await storage.getOrderById(req.params.id);
      if (!order) {
        return res.status(404).json({ error: "Order not found" });
      }
      if (order.shippingProvider === "delhivery" || !order.shiprocketShipmentId) {
        return res.status(400).json({
          error: "No shipment exists yet for this order — create one first",
        });
      }
      if (order.awbCode) {
        return res.status(400).json({ error: "A courier is already assigned to this order" });
      }

      const selected = await selectedShippingRate(order, req.body, "shiprocket");
      const { assignAWB, inspectShiprocketDraft } = await import("./shiprocket");
      if (!await storage.claimShipmentAction(order.id, order.shiprocketShipmentId, "assigning")) return res.status(409).json({ error: "Another shipment operation is running or the order is no longer paid." });
      claimed = true;
      const draft = await inspectShiprocketDraft(order, selected.parcel);
      if (/cancel/i.test(draft.status)) throw new Error("This Shiprocket draft was cancelled. Verify cancellation first.");
      const { awbCode, courierName } = await assignAWB(order.shiprocketShipmentId, selected.rate.courierId);

      const updated = await storage.updateOrderShipping(order.id, {
        awbCode,
        courierName,
        trackingUrl: `https://shiprocket.co/tracking/${awbCode}`,
        shipmentBookingState: "created",
        shippingStatus: "Courier assigned — pickup not yet confirmed",
      });
      const shippedOrder = updated; // AWB assignment does not prove pickup.
      if (updated && shippedOrder) {
        const { notifyCourierAssigned } = await import("./notifications");
        await notifyCourierAssigned(shippedOrder);
      }

      res.json(shippedOrder ?? updated);
    } catch (error) {
      if (claimed) await storage.updateOrderShipping(req.params.id, { shipmentBookingState: "needs_review" }).catch(() => {});
      console.error("Shiprocket assign-courier error:", error);
      res.status(claimed ? 502 : 400).json({
        error: error instanceof Error ? error.message : "Failed to assign courier",
      });
    }
  });

  // Admin: manually refresh the courier's current tracking status for an
  // already-shipped order.
  app.post("/api/admin/orders/:id/refresh-tracking", requireAdmin, async (req, res) => {
    try {
      const order = await storage.getOrderById(req.params.id);
      if (!order || !order.awbCode) {
        return res.status(400).json({ error: "This order has no shipment yet" });
      }

      const { trackShipment } = await import("./shiprocket");
      const { status } = order.shippingProvider === "delhivery"
        ? await trackDelhiveryShipment(order)
        : await trackShipment(order.awbCode);

      const updated = await storage.updateOrderShipping(order.id, {
        shippingStatus: status,
      });
      res.json(updated);
    } catch (error) {
      console.error("Shiprocket tracking refresh error:", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "Failed to refresh tracking",
      });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}

