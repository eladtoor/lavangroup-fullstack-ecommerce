/**
 * AccountIT Direct API — issues the tax invoice/receipt (doctype 9) for a paid web order.
 * Docs: https://my.accountit.co.il/assets/AccountitDirectAPIUsage.html
 *
 * Env:
 *   ACCOUNTIT_ENABLED       "true" to issue documents. Off by default, so deploying this
 *                           code changes nothing until the switch-over from Rivhit invoices.
 *   ACCOUNTIT_API_URL       default https://my.accountit.co.il/api_wp.php
 *                           sandbox: https://mytest.accountit.co.il/api_wp.php
 *   ACCOUNTIT_COMPANY_CODE  company_code
 *   ACCOUNTIT_APP_KEY       app_key (secret — env only, never logged)
 *   ACCOUNTIT_EMAIL_CLIENT  "false" to stop AccountIT emailing the document (default: email it)
 *   ACCOUNTIT_ITEM_NUM      catalog item number used for all lines (default 1 = general item)
 *
 * The API has no idempotency key: a create is never retried automatically. The caller
 * (orderService) records an "issuing" marker first so a crash can't double-invoice.
 */
const fetch = require("node-fetch");

const VAT_RATE = 0.18;

function isEnabled() {
  return (
    String(process.env.ACCOUNTIT_ENABLED).toLowerCase() === "true" &&
    !!process.env.ACCOUNTIT_COMPANY_CODE &&
    !!process.env.ACCOUNTIT_APP_KEY
  );
}

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function ddmmyyyy(date = new Date()) {
  // Israel local date, DD-MM-YYYY
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jerusalem",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get("day")}-${get("month")}-${get("year")}`;
}

/**
 * Build the create_document payload from a stored order.
 *
 * Lines are sent VAT-inclusive (price_include_vat = 1) and are made to add up to the
 * exact amount charged by iCredit: an invoice/receipt must balance to the agora
 * (payment sum == document total), and per-unit rounding of VAT and of the agent's
 * cart discount would otherwise leave a few agorot of difference. Any residual is
 * absorbed by a quantity-1 line (shipping when present), or the last line is sent as
 * one line total with the quantity written in its description.
 */
function buildInvoicePayload(order, { paidAmount, transactionRef }) {
  const itemNum = Number(process.env.ACCOUNTIT_ITEM_NUM) || 1;
  const discountPct = Number(order.cartDiscountPercent) || 0;
  const factor = (1 - discountPct / 100) * (1 + VAT_RATE);
  const total = round2(paidAmount);

  const items = (order.cartItems || []).map((item) => {
    const net = Number(item.unitPrice ?? item.price ?? 0);
    const attrs =
      item.selectedAttributes && typeof item.selectedAttributes === "object"
        ? Object.entries(item.selectedAttributes)
            .map(([k, v]) => `${k}: ${v && typeof v === "object" ? v.value : v}`)
            .join(" | ")
        : "";
    let description = item.baseName || item.name || "מוצר";
    if (attrs) description += ` : ${attrs}`;
    if (item.sku && item.sku !== "לא זמין") description += ` (מק"ט ${item.sku})`;
    return {
      cat_num: itemNum,
      description: description.slice(0, 240),
      qty: Number(item.quantity) || 1,
      unit_price: round2(net * factor),
      discount_price: 0,
    };
  });

  if (Number(order.shippingCost) > 0) {
    items.push({ cat_num: itemNum, description: "הובלה", qty: 1, unit_price: round2(order.shippingCost * (1 + VAT_RATE)), discount_price: 0 });
  }
  if (Number(order.craneUnloadCost) > 0) {
    items.push({ cat_num: itemNum, description: "פריקת מנוף", qty: 1, unit_price: round2(order.craneUnloadCost * (1 + VAT_RATE)), discount_price: 0 });
  }

  // Absorb rounding so the lines equal exactly what was charged.
  const sum = round2(items.reduce((acc, it) => acc + it.unit_price * it.qty, 0));
  const residual = round2(total - sum);
  if (residual !== 0 && items.length) {
    let target = [...items].reverse().find((it) => it.qty === 1);
    if (!target) {
      target = items[items.length - 1];
      target.description = `${target.description} (כמות ${target.qty})`.slice(0, 250);
      target.unit_price = round2(target.unit_price * target.qty);
      target.qty = 1;
    }
    target.unit_price = round2(target.unit_price + residual);
  }

  const addr = order.shippingAddress || {};
  const customer = order.customer || {};
  const emailClient = String(process.env.ACCOUNTIT_EMAIL_CLIENT || "true").toLowerCase() !== "false";
  const today = ddmmyyyy();

  return {
    action: "create_document",
    company_code: process.env.ACCOUNTIT_COMPANY_CODE,
    app_key: process.env.ACCOUNTIT_APP_KEY,
    docdata: {
      doctype: 9,
      company: (customer.name || customer.email || "לקוח אתר").slice(0, 100),
      phone: customer.phone || "",
      address: [addr.street, addr.apartment && `דירה ${addr.apartment}`].filter(Boolean).join(" "),
      city: addr.city || "",
      refnum: `WEB-${order.orderId}`,
      issue_date: today,
      due_date: today,
      total,
      manage_tax: 0,
      src_tax: 0,
      price_include_vat: 1,
      email_client: emailClient && customer.email ? 1 : 0,
      billing_email: customer.email || "",
      currency_sign: "ILS",
      comments: `הזמנה באתר ${order.orderId}` + (discountPct > 0 ? ` · כולל הנחת ${discountPct}%` : ""),
      notify_owner: 0,
      language: "heb",
      return_pdf_link: 0,
    },
    items,
    payments: [
      {
        type: 3, // credit card
        sum: total,
        cheque_num: String(transactionRef || order.orderId).slice(0, 40),
        cheque_date: today,
      },
    ],
  };
}

/** Sum of the payload's lines (VAT-inclusive), to catch a mismatch before AccountIT rejects it. */
function expectedGross(payload) {
  return round2(payload.items.reduce((acc, it) => acc + it.unit_price * it.qty, 0));
}

/**
 * Issue the document. Returns { docnum, id } on success; throws with the API's
 * numeric code on failure (caller must NOT retry blindly).
 */
async function createInvoiceReceipt(order, opts) {
  const url = process.env.ACCOUNTIT_API_URL || "https://my.accountit.co.il/api_wp.php";
  const payload = buildInvoicePayload(order, opts);

  const gross = expectedGross(payload);
  // After the residual adjustment these match exactly; a difference means a real bug
  // (e.g. paid amount far from the cart), so don't issue a wrong document.
  if (Math.abs(gross - payload.docdata.total) > 0.005) {
    throw new Error(`invoice lines (${gross}) do not match amount paid (${payload.docdata.total})`);
  }

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    timeout: 30000,
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`AccountIT returned non-JSON (HTTP ${response.status}): ${text.slice(0, 200)}`);
  }
  if (!response.ok || !data.success) {
    const msg = data.message || data.error || JSON.stringify(data).slice(0, 300);
    throw new Error(`AccountIT error (HTTP ${response.status}): ${msg}`);
  }
  return { docnum: data.docnum, id: data.data };
}

module.exports = { isEnabled, createInvoiceReceipt, buildInvoicePayload, expectedGross, ddmmyyyy };
