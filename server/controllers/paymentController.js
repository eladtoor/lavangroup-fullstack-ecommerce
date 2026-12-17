const fetch = require("node-fetch");
const Product = require("../models/productModel");
const MaterialGroupSettings = require("../models/materialGroupSettingsModel");
const admin = require("../config/firebase");
const { PAGE_API } = require("../services/icreditService");
const orderService = require("../services/orderService");

// Where iCredit sends the server-to-server payment notification (IPN).
// Set server-side only: the browser must not be able to redirect it.
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || "https://www.lavangroup.co.il").replace(/\/$/, "");

/**
 * Price tolerance for floating point comparison (0.5 = 50 agorot)
 */
const PRICE_TOLERANCE = 0.5;

/**
 * Crane unload fixed fee
 */
const CRANE_UNLOAD_FEE = 250;

/**
 * VAT rate
 */
const VAT_RATE = 0.18;

/**
 * Parse variation attributes from item description
 * Description format: "Product Name : Attr1: Value1 | Attr2: Value2"
 */
const parseAttributesFromDescription = (description) => {
  if (!description || !description.includes(":")) return {};

  const attributes = {};
  // Split by " : " to separate product name from attributes
  const parts = description.split(" : ");
  if (parts.length < 2) return {};

  // Get attributes part (everything after product name)
  const attrPart = parts.slice(1).join(" : ");
  // Split by " | " to get individual attributes
  const attrPairs = attrPart.split(" | ");

  attrPairs.forEach((pair) => {
    const [key, value] = pair.split(": ").map((s) => s?.trim());
    if (key && value) {
      attributes[key] = value;
    }
  });

  return attributes;
};

/**
 * Calculate expected price for a product with variations and user discount
 */
const calculateExpectedPrice = (product, selectedAttributes, userProductDiscount) => {
  // Base price (sale price takes priority). Mirrors web/src/lib/utils/pricing.ts.
  const pos = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  let price = pos(product["מחיר מבצע"]) || pos(product["מחיר רגיל"]);

  // Add variation attribute prices
  if (product.variations && product.variations.length > 0 && Object.keys(selectedAttributes).length > 0) {
    product.variations.forEach((variation) => {
      if (variation.attributes) {
        Object.entries(variation.attributes).forEach(([attrName, attrData]) => {
          // Check if this attribute was selected
          const selectedValue = selectedAttributes[attrName];
          if (selectedValue && attrData && attrData.value === selectedValue) {
            // Variation sale price takes priority over its regular price.
            price += pos(attrData.salePrice) || pos(attrData.price);
          }
        });
      }
    });
  }

  // Apply user-specific product discount
  if (userProductDiscount > 0) {
    price = price * (1 - userProductDiscount / 100);
  }

  return Math.round(price * 100) / 100; // Round to 2 decimal places
};

/**
 * Validate cart items against database prices with EXACT calculation
 *
 * Validates:
 * 1. Each product price (base + attributes - user discount)
 * 2. Cart discount matches agent's cartDiscount percentage
 * 3. Shipping costs match material group rules
 * 4. Crane fee is correct (₪250 or ₪0)
 * 5. VAT is 18% of pre-VAT total
 *
 * Returns { valid: boolean, message: string, details: object }
 */
const validateCartPrices = async (items, userId) => {
  if (!items || !Array.isArray(items) || items.length === 0) {
    return { valid: false, message: "No items provided" };
  }

  try {
    // Separate product items from service items
    const productItems = [];
    let submittedShipping = 0;
    let submittedCraneUnload = 0;
    let submittedCartDiscount = 0;
    let submittedVAT = 0;

    for (const item of items) {
      const catalogNum = item.CatalogNumber?.toUpperCase() || "";

      if (catalogNum.includes("SHIPPING")) {
        submittedShipping = item.UnitPrice || 0;
      } else if (catalogNum.includes("CRANE_UNLOAD")) {
        submittedCraneUnload = item.UnitPrice || 0;
      } else if (catalogNum.includes("CART_DISCOUNT") || catalogNum.includes("DISCOUNT")) {
        submittedCartDiscount = item.UnitPrice || 0; // Should be negative
      } else if (catalogNum.includes("VAT") || catalogNum.includes("SUMMARY_VAT")) {
        submittedVAT = item.UnitPrice || 0;
      } else {
        productItems.push(item);
      }
    }

    // Fetch user data from Firestore (for product discounts and referral)
    let userProductDiscounts = {};
    let agentCartDiscount = 0;

    if (userId) {
      try {
        const firestore = admin.firestore();
        const userDoc = await firestore.collection("users").doc(userId).get();

        if (userDoc.exists) {
          const userData = userDoc.data();

          // Get user's product-specific discounts
          if (userData.productDiscounts && Array.isArray(userData.productDiscounts)) {
            userData.productDiscounts.forEach((d) => {
              if (d.productId && d.discount) {
                userProductDiscounts[d.productId] = Number(d.discount) || 0;
              }
            });
          }

          // Get agent's cart discount if user was referred
          if (userData.referredBy) {
            const agentDoc = await firestore.collection("users").doc(userData.referredBy).get();
            if (agentDoc.exists) {
              agentCartDiscount = agentDoc.data().cartDiscount || 0;
            }
          }
        }
      } catch (firestoreError) {
        console.warn("⚠️ Could not fetch user data from Firestore:", firestoreError.message);
        // Continue with validation but without user-specific discounts
      }
    }

    // Fetch material groups for shipping calculation
    const materialGroups = await MaterialGroupSettings.find().lean();
    const materialGroupMap = {};
    materialGroups.forEach((mg) => {
      materialGroupMap[mg.groupName] = {
        minPrice: mg.minPrice || 0,
        transportationPrice: mg.transportationPrice || 0,
      };
    });

    // Validate each product and calculate expected totals
    let expectedProductTotal = 0;
    const groupTotals = {
      "Colors and Accessories": 0,
      Powders: 0,
      "Gypsum and Tracks": 0,
    };
    let hasCraneUnload = false;

    for (const item of productItems) {
      const { CatalogNumber, Quantity, UnitPrice, Description } = item;

      if (!CatalogNumber || !Quantity || UnitPrice === undefined) {
        return { valid: false, message: "Invalid item data: missing required fields" };
      }

      // Reject negative prices for products
      if (UnitPrice < 0) {
        return { valid: false, message: `מחיר לא תקין למוצר: ${CatalogNumber}` };
      }

      // Parse SKU (may contain variation info)
      const baseSku = CatalogNumber.split(" - ")[0].trim();

      // Find product in database
      const product = await Product.findOne({
        $or: [
          { 'מק"ט': baseSku },
          { 'מק"ט': CatalogNumber },
          { מזהה: parseInt(baseSku) || -1 },
        ],
      }).lean();

      if (!product) {
        console.warn(`⚠️ Product not found for SKU: ${baseSku}`);
        // Allow unknown products but don't validate their price
        expectedProductTotal += UnitPrice * Quantity;
        continue;
      }

      // Parse selected attributes from description
      const selectedAttributes = parseAttributesFromDescription(Description);

      // Get user's discount for this specific product
      const userDiscount = userProductDiscounts[product._id?.toString()] || 0;

      // Calculate expected price
      const expectedPrice = calculateExpectedPrice(product, selectedAttributes, userDiscount);

      // Compare with submitted price (allow small tolerance for rounding)
      const priceDiff = Math.abs(UnitPrice - expectedPrice);
      if (priceDiff > PRICE_TOLERANCE) {
        console.error(
          `❌ Price mismatch for ${product.שם}: submitted ₪${UnitPrice}, expected ₪${expectedPrice}`
        );
        return {
          valid: false,
          message: `מחיר לא תקין למוצר: ${product.שם}`,
        };
      }

      // Add to totals
      expectedProductTotal += UnitPrice * Quantity;

      // Track material group totals for shipping
      if (product.materialGroup && groupTotals.hasOwnProperty(product.materialGroup)) {
        groupTotals[product.materialGroup] += UnitPrice * Quantity;
      }

      // Check for crane unload
      // Note: We can't directly verify craneUnload flag from cart, but we can verify the fee
      if (product.materialGroup === "Gypsum and Tracks") {
        // If crane unload fee was submitted, items exist that could require it
        if (submittedCraneUnload > 0) {
          hasCraneUnload = true;
        }
      }
    }

    // Validate shipping costs
    let expectedShipping = 0;
    Object.entries(groupTotals).forEach(([groupName, total]) => {
      const groupSettings = materialGroupMap[groupName];
      if (groupSettings && total > 0 && total < groupSettings.minPrice) {
        expectedShipping += groupSettings.transportationPrice;
      }
    });

    if (Math.abs(submittedShipping - expectedShipping) > PRICE_TOLERANCE) {
      console.error(
        `❌ Shipping mismatch: submitted ₪${submittedShipping}, expected ₪${expectedShipping}`
      );
      return { valid: false, message: "עלות משלוח לא תקינה" };
    }

    // Validate crane unload fee
    if (submittedCraneUnload > 0) {
      // If crane fee submitted, it must be exactly CRANE_UNLOAD_FEE
      if (Math.abs(submittedCraneUnload - CRANE_UNLOAD_FEE) > PRICE_TOLERANCE) {
        console.error(
          `❌ Crane fee mismatch: submitted ₪${submittedCraneUnload}, expected ₪${CRANE_UNLOAD_FEE}`
        );
        return { valid: false, message: "עלות פריקת מנוף לא תקינה" };
      }
      // Crane unload only valid for Gypsum and Tracks products
      if (groupTotals["Gypsum and Tracks"] === 0) {
        console.error("❌ Crane fee submitted but no Gypsum products in cart");
        return { valid: false, message: "פריקת מנוף לא רלוונטית להזמנה זו" };
      }
    }

    // Validate cart discount
    if (submittedCartDiscount !== 0) {
      // Cart discount should be negative
      if (submittedCartDiscount > 0) {
        return { valid: false, message: "הנחת עגלה לא תקינה" };
      }

      const expectedCartDiscount = -(expectedProductTotal * agentCartDiscount) / 100;
      if (Math.abs(submittedCartDiscount - expectedCartDiscount) > PRICE_TOLERANCE) {
        console.error(
          `❌ Cart discount mismatch: submitted ₪${submittedCartDiscount}, expected ₪${expectedCartDiscount} (${agentCartDiscount}%)`
        );
        return { valid: false, message: "הנחת עגלה לא תקינה" };
      }
    } else if (agentCartDiscount > 0) {
      // User should have cart discount but didn't submit it
      console.warn(
        `⚠️ User has ${agentCartDiscount}% cart discount but none submitted`
      );
    }

    // Validate VAT
    const preVATTotal =
      expectedProductTotal + submittedCartDiscount + submittedShipping + submittedCraneUnload;
    const expectedVAT = Math.round(preVATTotal * VAT_RATE * 100) / 100;

    if (Math.abs(submittedVAT - expectedVAT) > PRICE_TOLERANCE) {
      console.error(
        `❌ VAT mismatch: submitted ₪${submittedVAT}, expected ₪${expectedVAT}`
      );
      return { valid: false, message: 'מע"מ לא תקין' };
    }

    console.log("✅ Payment validation passed - all prices verified");
    return {
      valid: true,
      details: {
        productTotal: expectedProductTotal,
        shipping: expectedShipping,
        craneUnload: submittedCraneUnload,
        cartDiscount: submittedCartDiscount,
        cartDiscountPercent: submittedCartDiscount !== 0 ? agentCartDiscount : 0,
        vat: expectedVAT,
        total: preVATTotal + expectedVAT,
      },
    };
  } catch (error) {
    console.error("❌ Payment validation error:", error);
    return { valid: false, message: "שגיאה באימות מחירים" };
  }
};

/** Firebase uid from "Authorization: Bearer <idToken>", or null. */
const uidFromRequest = async (req) => {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  try {
    const decoded = await admin.auth().verifyIdToken(header.slice(7));
    return decoded.uid;
  } catch {
    return null;
  }
};

/** Keep only the fields we store for an order; prices come from the validated cart. */
const sanitizeCartItems = (items) =>
  (Array.isArray(items) ? items : []).slice(0, 200).map((item) => ({
    _id: String(item._id || ""),
    sku: String(item.sku || ""),
    name: String(item.name || ""),
    baseName: String(item.baseName || ""),
    quantity: Number(item.quantity) || 1,
    unitPrice: Number(item.unitPrice ?? item.price) || 0,
    price: Number(item.price ?? item.unitPrice) || 0,
    comment: String(item.comment || "").slice(0, 500),
    selectedAttributes: item.selectedAttributes && typeof item.selectedAttributes === "object" ? item.selectedAttributes : {},
    packageSize: Number(item.packageSize) || Number(item.quantity) || 1,
    ...(item.quantities !== undefined ? { quantities: item.quantities } : {}),
  }));

const createPayment = async (req, res) => {
  try {
    const requestData = req.body;
    // Prefer the verified token; fall back to the legacy body field (validation only).
    const verifiedUid = await uidFromRequest(req);
    const userId = verifiedUid || requestData.UserId || null;
    const clientOrder = requestData.Order || null;
    delete requestData.Order;
    let validationDetails = null;

    // SECURITY: Validate cart prices against database
    if (requestData.Items && Array.isArray(requestData.Items)) {
      const validation = await validateCartPrices(requestData.Items, userId);

      if (!validation.valid) {
        console.error("❌ Payment validation failed:", validation.message);
        return res.status(400).json({
          success: false,
          error: "אימות מחירים נכשל",
          message: validation.message,
        });
      }

      // Log validation details
      if (validation.details) {
        validationDetails = validation.details;
        console.log("📊 Validated order:", validation.details);
      }
    }

    // Remove UserId before sending to payment gateway (not needed there)
    delete requestData.UserId;

    // SECURITY: Add payment token server-side only (not exposed to client)
    const groupPrivateToken = process.env.GROUP_PRIVATE_TOKEN;
    if (!groupPrivateToken) {
      console.error("❌ GROUP_PRIVATE_TOKEN not configured");
      return res.status(500).json({
        success: false,
        error: "שגיאת תצורה",
        message: "Payment configuration error",
      });
    }
    requestData.GroupPrivateToken = groupPrivateToken;

    // Server-side order record (only for a signed-in customer with a validated cart).
    let orderId = null;
    if (verifiedUid && clientOrder && validationDetails) {
      orderId = orderService.newOrderId();
      requestData.Custom1 = orderId;           // echoed back in the IPN
      requestData.IPNURL = `${PUBLIC_BASE_URL}/api/payment/ipn`;
      requestData.IPNMethod = 1;               // POST
    } else {
      delete requestData.IPNURL;               // never let the browser pick the IPN target
    }

    // Don't log full request data in production (contains sensitive info)
    if (process.env.NODE_ENV !== "production") {
      console.log("📤 Sending payment request to iCredit");
    }

    const response = await fetch(
      `${PAGE_API}/GetUrl`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestData),
      }
    );

    const contentType = response.headers.get("content-type");
    const responseText = await response.text();

    let data;

    // Check if response is JSON or XML
    if (contentType && contentType.includes("application/json")) {
      data = JSON.parse(responseText);
    } else if (contentType && (contentType.includes("xml") || contentType.includes("text/html"))) {
      // Handle XML response (likely an error from iCredit)
      console.error("❌ Received XML/HTML response instead of JSON");
      return res.status(400).json({
        success: false,
        error: "תגובה לא תקינה משרת התשלום",
        message: "Payment provider returned an error. Please try again.",
      });
    } else {
      // Try to parse as JSON anyway
      try {
        data = JSON.parse(responseText);
      } catch (parseError) {
        console.error("❌ Failed to parse payment response");
        return res.status(500).json({
          success: false,
          error: "תגובה לא תקינה משרת התשלום",
          message: "Could not process payment response",
        });
      }
    }

    if (data.Status === 0 && data.URL) {
      if (orderId) {
        try {
          let profile = {};
          const userDoc = await admin.firestore().collection("users").doc(verifiedUid).get();
          if (userDoc.exists) profile = userDoc.data();
          await orderService.createPendingOrder({
            userId: verifiedUid,
            salePrivateToken: data.PrivateSaleToken,
            order: {
              orderId,
              cartItems: sanitizeCartItems(clientOrder.cartItems),
              totalPrice: Math.round(validationDetails.total * 100) / 100,
              shippingCost: validationDetails.shipping,
              craneUnloadCost: validationDetails.craneUnload,
              cartDiscountPercent: validationDetails.cartDiscountPercent || 0,
              shippingAddress: clientOrder.shippingAddress && typeof clientOrder.shippingAddress === "object" ? clientOrder.shippingAddress : {},
              customer: {
                name: profile.name || `${requestData.CustomerFirstName || ""} ${requestData.CustomerLastName || ""}`.trim(),
                firstName: requestData.CustomerFirstName || "",
                lastName: requestData.CustomerLastName || "",
                email: profile.email || requestData.EmailAddress || "",
                phone: profile.phone || "",
              },
            },
          });
        } catch (e) {
          // Without the record the IPN can't save the order — refuse rather than take money blindly.
          console.error("❌ Could not store pending order:", e.message);
          return res.status(500).json({ success: false, error: "שגיאה בשמירת ההזמנה", message: "Could not create order" });
        }
      }
      res.json({
        success: true,
        paymentUrl: data.URL,
        salePrivateToken: data.PrivateSaleToken,
        orderId,
      });
    } else {
      res.status(400).json({
        success: false,
        error: "שגיאה בקבלת URL לתשלום",
        message: "Could not initiate payment",
      });
    }
  } catch (error) {
    console.error("❌ Payment error:", error.message);
    res.status(500).json({
      success: false,
      error: "שגיאה בשרת",
      message: "An error occurred while processing payment",
    });
  }
};
/**
 * iCredit IPN (server-to-server). The body is only a hint — finalizeOrder confirms the
 * payment with SaleDetails using the token we stored, so a forged IPN achieves nothing.
 */
const paymentIpn = async (req, res) => {
  const body = { ...(req.query || {}), ...(req.body || {}) };
  const orderId = String(body.Custom1 || "").trim();
  // Always 200 quickly so iCredit doesn't hammer retries; work continues below.
  res.status(200).send("OK");
  if (!/^\d{13}-[0-9a-f]{8}$/.test(orderId)) {
    console.warn("⚠️ [IPN] without a valid order id", body.SaleId ? `sale=${body.SaleId}` : "");
    return;
  }
  try {
    const result = await orderService.finalizeOrder(orderId, "ipn");
    console.log(`[IPN] ${orderId} -> ${result.status}`);
  } catch (e) {
    console.error(`❌ [IPN] ${orderId} failed:`, e.message);
  }
};

/** Called by /order-success. Same finalizer; the customer only sees their own order. */
const confirmOrder = async (req, res) => {
  const uid = await uidFromRequest(req);
  if (!uid) return res.status(401).json({ status: "unauthorized" });
  const orderId = String(req.body?.orderId || "");
  if (!/^\d{13}-[0-9a-f]{8}$/.test(orderId)) return res.status(400).json({ status: "bad_request" });
  try {
    const snap = await admin.firestore().collection("pendingOrders").doc(orderId).get();
    if (!snap.exists || snap.data().userId !== uid) return res.status(404).json({ status: "not_found" });
    const result = await orderService.finalizeOrder(orderId, "browser");
    res.json(result);
  } catch (e) {
    console.error(`❌ [CONFIRM] ${orderId} failed:`, e.message);
    res.status(500).json({ status: "error" });
  }
};

const verifyPayment = async (req, res) => {
  try {
    const response = await fetch(
      `${PAGE_API}/Verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req.body),
      }
    );

    const data = await response.json();

    res.json(data);
  } catch (error) {
    console.error("❌ Error verifying payment:", error);
    res.status(500).json({ error: "Failed to verify payment" });
  }
};
const getSaleDetails = async (req, res) => {
  try {
    const response = await fetch(
      `${PAGE_API}/SaleDetails`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req.body),
      }
    );

    const data = await response.json();

    res.json(data);
  } catch (error) {
    console.error("❌ Error retrieving SaleDetails:", error);
    res.status(500).json({ error: "Failed to retrieve SaleDetails" });
  }
};

module.exports = { createPayment, verifyPayment, getSaleDetails, paymentIpn, confirmOrder };
