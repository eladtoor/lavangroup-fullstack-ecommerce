/**
 * Server-side order lifecycle for card payments.
 *
 * Before this existed, the order was saved (and the confirmation email sent) by the
 * customer's browser on /order-success — so a customer who paid and closed the tab
 * left no order behind. Now:
 *
 *   createPayment  -> createPendingOrder()   pendingOrders/{orderId}, status "pending"
 *   iCredit IPN    -> finalizeOrder(orderId)  (server-to-server, browser not needed)
 *   /order-success -> finalizeOrder(orderId)  (same function; whichever comes first wins)
 *
 * finalizeOrder is idempotent: a Firestore transaction claims the order, the payment
 * is confirmed with iCredit SaleDetails (never trusting IPN/browser data), and the
 * purchase doc id equals the orderId, so a double run can't create two orders.
 */
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const admin = require("../config/firebase");
const { getSaleDetails, isSalePaid } = require("./icreditService");
const accountit = require("./accountitService");
const { sendOrderEmails } = require("../controllers/emailController");

const PENDING = "pendingOrders";
const CLAIM_TTL_MS = 2 * 60 * 1000; // a crashed finalizer's claim expires after 2 min
const AMOUNT_TOLERANCE = 1; // ₪

const db = () => admin.firestore();

function newOrderId() {
  // Sortable + unguessable: 1734430000000-a1b2c3d4
  return `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
}

async function createPendingOrder({ userId, order, salePrivateToken }) {
  const orderId = order.orderId;
  await db().collection(PENDING).doc(orderId).set({
    ...order,
    orderId,
    userId,
    salePrivateToken,
    status: "pending",
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return orderId;
}

async function alertAdmin(subject, lines) {
  try {
    if (!process.env.GMAIL_USER || !process.env.GMAIL_PASS) return;
    const transporter = nodemailer.createTransport({
      service: "Gmail",
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_PASS },
    });
    await transporter.sendMail({
      from: `"Lavan Group" <${process.env.GMAIL_USER}>`,
      to: process.env.GMAIL_USER,
      subject: `⚠️ ${subject}`,
      text: lines.join("\n"),
    });
  } catch (e) {
    console.error("❌ [ORDER] admin alert failed:", e.message);
  }
}

/** Atomically move pending -> processing. Returns the order data, or null if not ours to run. */
async function claim(orderId) {
  const ref = db().collection(PENDING).doc(orderId);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { state: "not_found" };
    const data = snap.data();
    const claimedAt = data.claimedAt ? data.claimedAt.toMillis() : 0;
    const staleClaim = data.status === "processing" && Date.now() - claimedAt > CLAIM_TTL_MS;
    if (data.status !== "pending" && !staleClaim) return { state: data.status, data };
    tx.update(ref, { status: "processing", claimedAt: admin.firestore.Timestamp.now() });
    return { state: "claimed", data };
  });
}

/** Public view of an order for the success page (no tokens). */
function publicView(data) {
  if (!data) return null;
  const { salePrivateToken, claimedAt, createdAt, ...rest } = data;
  return rest;
}

/**
 * Finalize a paid order. Safe to call any number of times from any source.
 * Returns { status: "completed" | "processing" | "unpaid" | "not_found", order }
 */
async function finalizeOrder(orderId, source = "unknown") {
  const ref = db().collection(PENDING).doc(orderId);
  const claimed = await claim(orderId);

  if (claimed.state === "not_found") return { status: "not_found" };
  if (claimed.state !== "claimed") return { status: claimed.state, order: publicView(claimed.data) };

  const order = claimed.data;
  try {
    const sale = await getSaleDetails(order.salePrivateToken);
    if (!isSalePaid(sale)) {
      // Not paid (yet) — release the claim so a later IPN/visit can try again.
      await ref.update({ status: "pending", lastCheck: { source, transactionStatus: sale?.TransactionStatus ?? null } });
      return { status: "unpaid" };
    }

    const paidAmount = Number(sale.Amount) || 0;
    const amountMismatch = Math.abs(paidAmount - Number(order.totalPrice)) > AMOUNT_TOLERANCE;
    // Card approval number first: it is what an accountant matches against the card statement.
    const transactionRef = sale.AuthNum || sale.SaleId || "";

    // 1. The purchase record, same shape the site always wrote (order-management reads it).
    const purchase = {
      purchaseId: orderId,
      cartItems: order.cartItems,
      totalPrice: paidAmount || Number(order.totalPrice),
      shippingCost: Number(order.shippingCost) || 0,
      craneUnloadCost: Number(order.craneUnloadCost) || 0,
      shippingAddress: order.shippingAddress || {},
      date: new Date().toISOString(),
      status: "completed",
      isCreditLine: false,
      paymentMethod: "online",
      customer: {
        firstName: sale.CustomerFirstName || order.customer?.firstName || "",
        lastName: sale.CustomerLastName || order.customer?.lastName || "",
        email: order.customer?.email || sale.EmailAddress || "",
      },
      payments: sale.NumOfPayment || 1,
      paymentRef: String(transactionRef),
      finalizedBy: source,
    };
    await db().collection("users").doc(order.userId).collection("purchases").doc(orderId).set(purchase);

    // 2. Empty the customer's saved cart (the browser may never come back to do it).
    await db().collection("carts").doc(order.userId).set({ cartItems: [] }).catch((e) =>
      console.warn("⚠️ [ORDER] cart clear failed:", e.message)
    );

    await ref.update({ status: "completed", paidAmount, paymentRef: String(transactionRef), completedAt: admin.firestore.Timestamp.now(), finalizedBy: source });

    // 3. Confirmation emails (customer + admin). Never fails the order.
    try {
      await sendOrderEmails(purchase.customer.email, purchase);
    } catch (e) {
      console.error("❌ [ORDER] confirmation email failed:", e.message);
    }

    // 4. Tax invoice/receipt in AccountIT (only once switched on).
    if (await accountit.isEnabled()) {
      await issueInvoice(ref, { ...order, customer: { ...order.customer, email: purchase.customer.email } }, {
        paidAmount, transactionRef, amountMismatch, userId: order.userId,
      });
    }

    if (amountMismatch) {
      await alertAdmin(`סכום ששולם שונה מהעגלה בהזמנה ${orderId}`, [
        `שולם: ₪${paidAmount}`, `סכום עגלה: ₪${order.totalPrice}`, "לא הופקה חשבונית אוטומטית — יש להפיק ידנית.",
      ]);
    }

    console.log(`✅ [ORDER] ${orderId} completed via ${source} amount=${paidAmount}`);
    const fresh = await ref.get();
    return { status: "completed", order: publicView(fresh.data()) };
  } catch (error) {
    console.error(`❌ [ORDER] finalize ${orderId} via ${source} failed:`, error.message);
    // Leave it claimable again after CLAIM_TTL_MS; nothing above double-writes.
    throw error;
  }
}

async function issueInvoice(ref, order, { paidAmount, transactionRef, amountMismatch, userId }) {
  const snap = await ref.get();
  const inv = snap.data().invoice;
  if (inv && (inv.status === "issued" || inv.status === "issuing")) return; // never twice
  if (amountMismatch) {
    await ref.update({ invoice: { status: "skipped", reason: "amount mismatch" } });
    return;
  }

  // Marker BEFORE the call: if we crash mid-request, a human checks instead of a re-issue.
  await ref.update({ invoice: { status: "issuing", at: admin.firestore.Timestamp.now() } });
  try {
    const result = await accountit.createInvoiceReceipt(order, { paidAmount, transactionRef });
    const invoice = { status: "issued", docnum: result.docnum, id: result.id, at: admin.firestore.Timestamp.now() };
    await ref.update({ invoice });
    await db().collection("users").doc(userId).collection("purchases").doc(order.orderId)
      .update({ invoiceNumber: result.docnum }).catch(() => {});
    console.log(`🧾 [ORDER] ${order.orderId} invoice ${result.docnum}`);
  } catch (e) {
    await ref.update({ invoice: { status: "failed", error: String(e.message).slice(0, 500), at: admin.firestore.Timestamp.now() } });
    await alertAdmin(`חשבונית לא הופקה להזמנה ${order.orderId}`, [
      "התשלום התקבל וההזמנה נשמרה, אבל הפקת החשבונית באקאונטאיט נכשלה.",
      `שגיאה: ${e.message}`,
      "יש לבדוק באקאונטאיט אם המסמך נוצר בכל זאת, ואם לא — להפיק ידנית.",
    ]);
  }
}

/**
 * Create the document for a re-issue, moving to the next request shape only when
 * AccountIT explicitly rejects one as "not balanced" (nothing is created then).
 * The refnum is looked up before every attempt, so an existing document is linked
 * instead of duplicated.
 */
async function createWithFallback(order, orderId, variant) {
  const attempts = variant ? [variant] : accountit.BALANCE_VARIANTS;
  for (let i = 0; i < attempts.length; i++) {
    const found = await accountit.findDocumentByRef(accountit.invoiceRef(orderId));
    if (found) return { result: found, existing: true, used: "" };
    try {
      const result = await accountit.createInvoiceReceipt(order, { paidAmount: order.paidAmount, transactionRef: order.paymentRef, variant: attempts[i] });
      return { result, existing: false, used: attempts[i] };
    } catch (e) {
      console.warn(`⚠️ [ORDER] ${orderId} invoice variant ${attempts[i]} failed: ${e.message}`);
      if (i === attempts.length - 1 || !accountit.isNotBalanced(e)) {
        throw new Error(`[${attempts.slice(0, i + 1).join(", ")}] ${e.message}`);
      }
    }
  }
}

/**
 * Admin-triggered re-issue for a paid order whose invoice failed. Safe against
 * duplicates: claims the order (failed -> issuing) in a transaction, then looks the
 * refnum up in AccountIT first and only creates a document if none exists.
 */
async function retryInvoice(orderId, variant) {
  const ref = db().collection(PENDING).doc(orderId);
  const order = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error("הזמנה לא נמצאה");
    const o = snap.data();
    if (o.status !== "completed") throw new Error("ההזמנה לא שולמה");
    const st = o.invoice && o.invoice.status;
    if (st === "issued") throw new Error("כבר הופקה חשבונית להזמנה זו");
    if (st === "issuing") throw new Error("הפקה כבר מתבצעת — בדוק באקאונטאיט לפני ניסיון נוסף");
    tx.update(ref, { invoice: { status: "issuing", at: admin.firestore.Timestamp.now(), retry: true } });
    return o;
  });

  try {
    const { result, existing, used } = await createWithFallback(order, orderId, variant);
    await ref.update({ invoice: { status: "issued", docnum: result.docnum, id: result.id, at: admin.firestore.Timestamp.now(), found: existing, variant: used } });
    if (used) await accountit.saveVariant(used).catch((e) => console.error("❌ [ORDER] saving invoice variant failed:", e.message));
    await db().collection("users").doc(order.userId).collection("purchases").doc(orderId)
      .update({ invoiceNumber: result.docnum }).catch(() => {});
    console.log(`🧾 [ORDER] ${orderId} invoice ${result.docnum} (retry${existing ? ", found existing" : used ? `, variant ${used}` : ""})`);
    return { docnum: result.docnum, found: existing };
  } catch (e) {
    await ref.update({ invoice: { status: "failed", error: String(e.message).slice(0, 500), at: admin.firestore.Timestamp.now() } });
    throw e;
  }
}

/** Admin: mark a failed invoice as handled manually (e.g. issued by hand in AccountIT). */
async function markInvoiceManual(orderId, docnum) {
  const ref = db().collection(PENDING).doc(orderId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error("הזמנה לא נמצאה");
  const st = snap.data().invoice && snap.data().invoice.status;
  if (st === "issued" || st === "issuing") throw new Error("לחשבונית כבר יש סטטוס הפקה");
  await ref.update({ invoice: { status: "manual", docnum: docnum || null, at: admin.firestore.Timestamp.now() } });
}

module.exports = { newOrderId, createPendingOrder, finalizeOrder, publicView, retryInvoice, markInvoiceManual };
