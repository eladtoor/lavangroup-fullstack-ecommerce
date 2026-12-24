/**
 * AccountIT Direct API — issues the tax invoice/receipt (doctype 9) for a paid web order.
 * Docs: https://my.accountit.co.il/assets/AccountitDirectAPIUsage.html
 *
 * Config comes from the admin panel (Mongo "appsettings", key "accountit") — the
 * normal way, since the Render dashboard isn't always reachable. Env vars, when set,
 * override the stored values (useful for local/sandbox runs):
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
const AppSetting = require("../models/appSettingModel");

const VAT_RATE = 0.18;
const SETTINGS_KEY = "accountit";
const PROD_URL = "https://my.accountit.co.il/api_wp.php";

let cached = null;
let cachedAt = 0;
const CACHE_MS = 30 * 1000;

async function readStored() {
  if (cached && Date.now() - cachedAt < CACHE_MS) return cached;
  const doc = await AppSetting.findOne({ key: SETTINGS_KEY }).lean();
  cached = (doc && doc.value) || {};
  cachedAt = Date.now();
  return cached;
}

function clearConfigCache() {
  cached = null;
}

/** Effective config: env overrides stored admin-panel values. */
async function getConfig() {
  const stored = await readStored();
  const env = process.env;
  const enabledRaw = env.ACCOUNTIT_ENABLED !== undefined ? env.ACCOUNTIT_ENABLED : stored.enabled;
  return {
    enabled: String(enabledRaw).toLowerCase() === "true",
    companyCode: env.ACCOUNTIT_COMPANY_CODE || stored.companyCode || "",
    appKey: env.ACCOUNTIT_APP_KEY || stored.appKey || "",
    apiUrl: env.ACCOUNTIT_API_URL || stored.apiUrl || PROD_URL,
    emailClient: String(env.ACCOUNTIT_EMAIL_CLIENT ?? stored.emailClient ?? "true").toLowerCase() !== "false",
    itemNum: Number(env.ACCOUNTIT_ITEM_NUM || stored.itemNum) || 1,
    // Customer card the documents are booked to. Must be explicit: AccountIT falls
    // back to card 113 otherwise, which in LAVAN's books is a real, unrelated customer.
    accountNum: Number(env.ACCOUNTIT_ACCOUNT || stored.accountNum) || 0,
    // Request shape that AccountIT accepted on an admin re-issue ("" = default).
    variant: stored.variant || "",
  };
}

/** Request shapes tried, in order, on an admin re-issue rejected as "not balanced". */
const BALANCE_VARIANTS = ["card", "price card"];
/**
 * Ledger account that receives card payments (150 = the bank card in LAVAN's books).
 * Documents typed in by hand post the money to an account; the API request named none.
 */
const CARD_LEDGER_ACCOUNT = 150;
const isNotBalanced = (e) => /not balanced/i.test(String(e && e.message));

/** Remember the shape that worked, so automatic invoices use it too. */
async function saveVariant(variant) {
  await AppSetting.findOneAndUpdate({ key: SETTINGS_KEY }, { $set: { "value.variant": variant } });
  clearConfigCache();
}

async function isEnabled() {
  const c = await getConfig();
  return c.enabled && !!c.companyCode && !!c.appKey && c.accountNum > 0;
}

/**
 * AccountIT answers JSON wrapped in parentheses, e.g. ({"error":true,...}) — observed
 * live 2026-12-17. Accept both wrapped and plain JSON; undefined if unparseable.
 */
function parseApiBody(text) {
  const t = String(text || "").trim().replace(/^\(/, "").replace(/\);?$/, "");
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
}

/** POST to the AccountIT JSON API; returns parsed body or throws. */
async function callApi(cfg, body, timeout = 30000) {
  const response = await fetch(cfg.apiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, company_code: cfg.companyCode, app_key: cfg.appKey }),
    timeout,
  });
  const text = await response.text();
  const data = parseApiBody(text);
  if (data === undefined) {
    throw new Error(`AccountIT returned non-JSON (HTTP ${response.status}): ${text.slice(0, 200)}`);
  }
  if (!response.ok || data.success === false || data.error) {
    const msg = data.message || (typeof data.error === "string" ? data.error : "") || "";
    const code = data.code ?? data.result ?? data.error_code ?? data.errorCode;
    const raw = JSON.stringify(data).slice(0, 300);
    throw new Error(`AccountIT (HTTP ${response.status})${code !== undefined ? ` code ${code}` : ""}: ${msg} | ${raw}`);
  }
  return data;
}

const asList = (d) => (Array.isArray(d) ? d : Array.isArray(d && d.data) ? d.data : d && typeof d.data === "object" && d.data ? Object.values(d.data) : []);
const pick = (o, keys) => keys.map((k) => o && o[k]).find((v) => v !== undefined && v !== null && v !== "");
const NUM_KEYS = ["num", "cat_num", "catnum", "item_num", "id", "account", "number"];
const NAME_KEYS = ["name", "company", "description", "title", "item_name"];

/**
 * Read-only check (get_items / get_accounts; creates nothing): credentials work,
 * and the configured catalog item and customer card exist. Returns their names.
 */
async function testConnection() {
  const cfg = await getConfig();
  if (!cfg.companyCode || !cfg.appKey) throw new Error("חסרים קוד חברה או מפתח");
  const items = asList(await callApi(cfg, { action: "get_items" }, 20000));
  const item = items.find((it) => NUM_KEYS.some((k) => Number(it && it[k]) === cfg.itemNum));
  let account = null;
  let accountError = null;
  if (cfg.accountNum > 0) {
    try {
      const accs = asList(await callApi(cfg, { action: "get_accounts", account: cfg.accountNum, type: 0 }, 20000));
      const acc = accs.find((a) => NUM_KEYS.some((k) => Number(a && a[k]) === cfg.accountNum)) || (accs.length === 1 ? accs[0] : null);
      account = acc ? String(pick(acc, NAME_KEYS) || "(ללא שם)") : null;
    } catch (e) {
      accountError = e.message;
    }
  }
  return {
    ok: true,
    apiUrl: cfg.apiUrl,
    items: items.length,
    itemNum: cfg.itemNum,
    itemName: item ? String(pick(item, NAME_KEYS) || "(ללא שם)") : null,
    itemKeys: items[0] ? Object.keys(items[0]).slice(0, 15) : [],
    accountNum: cfg.accountNum,
    accountName: account,
    accountError,
  };
}

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const round4 = (n) => Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;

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
/**
 * The document's order reference (docdata.refnum). AccountIT accepts at most 20
 * characters and answers a longer one with a generic "unexpected error" (-405), so
 * keep "WEB-", the timestamp and the start of the random part. The full order id is
 * written in the document's comments. Used both to create and to find a document.
 */
const invoiceRef = (orderId) => `WEB-${orderId}`.slice(0, 20);

/**
 * AccountIT's document pipeline fails ("unexpected error") on ASCII quotes in text
 * fields — both live orders failed with a customer named אנג'ליקה and a line with
 * מק"ט. Use the proper Hebrew geresh/gershayim instead (also what AccountIT itself
 * shows), and drop control characters.
 */
function cleanText(v, max = 240) {
  return String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/'|`|\u2019|\u2018/g, "\u05f3")
    .replace(/"|\u201c|\u201d/g, "\u05f4")
    .replace(/[<>\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function buildInvoicePayload(order, { paidAmount, transactionRef }, cfg = {}) {
  const itemNum = Number(cfg.itemNum) || 1;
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
      description: cleanText(description, 240),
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
      target.description = cleanText(`${target.description} (כמות ${target.qty})`, 250);
      target.unit_price = round2(target.unit_price * target.qty);
      target.qty = 1;
    }
    target.unit_price = round2(target.unit_price + residual);
  }

  const addr = order.shippingAddress || {};
  const customer = order.customer || {};
  const emailClient = cfg.emailClient !== false;
  const today = ddmmyyyy();

  return {
    action: "create_document",
    docdata: {
      doctype: 9,
      account: Number(cfg.accountNum) || undefined,
      company: cleanText(customer.name || customer.email || "לקוח אתר", 100),
      phone: cleanText(customer.phone, 30),
      address: cleanText([addr.street, addr.apartment && `דירה ${addr.apartment}`].filter(Boolean).join(" "), 120),
      city: cleanText(addr.city, 60),
      refnum: invoiceRef(order.orderId),
      issue_date: today,
      due_date: today,
      total,
      manage_tax: 0,
      src_tax: 0,
      price_include_vat: 1,
      email_client: emailClient && customer.email ? 1 : 0,
      billing_email: customer.email || "",
      currency_sign: "ILS",
      comments: `הזמנה באתר ${order.orderId}` + (discountPct > 0 ? ` - כולל הנחת ${discountPct}%` : ""),
      notify_owner: 0,
      language: "heb",
      return_pdf_link: 0,
    },
    items,
    payments: [
      {
        type: 3, // credit card
        sum: total,
        cheque_num: cleanText(transactionRef || order.orderId, 40),
        cheque_date: today,
      },
    ],
  };
}

/** Sum of the payload's lines (VAT-inclusive), to catch a mismatch before AccountIT rejects it. */
function expectedGross(payload) {
  const sum = payload.items.reduce((acc, it) => acc + it.unit_price * it.qty, 0);
  // Net lines (price_include_vat: 0): AccountIT adds VAT on top.
  return round2(payload.docdata && payload.docdata.price_include_vat === 0 ? sum * (1 + VAT_RATE) : sum);
}

/**
 * Issue the document. Returns { docnum, id } on success; throws with the API's
 * numeric code on failure (caller must NOT retry blindly).
 */
/** Read-only (admin diagnostics): full stored documents matching a printed docnum. */
async function getDocumentSample(docnum) {
  const cfg = await getConfig();
  const docs = asList(await callApi(cfg, { action: "get_documents_full", num: 0 }, 30000));
  // Rows come back wrapped ({"0": {...}}); search the serialized row instead of guessing the shape.
  const re = new RegExp(`"(docnum|num)":"?${String(docnum).replace(/\D/g, "")}"?[,}]`);
  return {
    total: docs.length,
    keys: docs[0] ? Object.keys(docs[0]) : [],
    matches: docs.filter((d) => re.test(JSON.stringify(d))).slice(0, 4),
    latest: docs.slice(-2),
  };
}

/**
 * Optional payload simplifications for an admin re-issue, used to isolate what
 * AccountIT rejects (it answers only "unexpected error", with no code).
 */
function applyVariant(payload, variant) {
  if (!variant) return payload;
  const p = JSON.parse(JSON.stringify(payload));
  const v = String(variant);
  if (v.includes("card")) p.payments.forEach((x) => (x.creditcompany = CARD_LEDGER_ACCOUNT));
  if (v.includes("price")) p.items.forEach((it) => (it.price = Math.round(it.unit_price * it.qty * 100) / 100));
  if (v.includes("noemail")) {
    p.docdata.email_client = 0;
    p.docdata.billing_email = "";
  }
  if (v.includes("net")) {
    // Like documents issued by hand in AccountIT (price_include_vat: 0): net unit
    // prices with 4 decimals so AccountIT's VAT recompute lands on the paid total.
    p.docdata.price_include_vat = 0;
    p.items.forEach((it) => {
      it.unit_price = round4(it.unit_price / (1 + VAT_RATE));
      delete it.price;
    });
    // Rounding the unit prices can leave an agora on large quantities: put the
    // difference on a quantity-1 line (collapsing the last line if there is none).
    const gap = () => round4(p.docdata.total / (1 + VAT_RATE) - p.items.reduce((acc, it) => acc + it.unit_price * it.qty, 0));
    if (p.items.length && Math.abs(expectedGross(p) - p.docdata.total) > 0.005) {
      let target = [...p.items].reverse().find((it) => it.qty === 1);
      if (!target) {
        target = p.items[p.items.length - 1];
        target.description = cleanText(`${target.description} (כמות ${target.qty})`, 250);
        target.unit_price = round4(target.unit_price * target.qty);
        target.qty = 1;
      }
      target.unit_price = round4(target.unit_price + gap());
    }
  }
  if (v.includes("minimal")) {
    const d = p.docdata;
    p.docdata = {
      doctype: d.doctype, account: d.account, company: d.company, refnum: d.refnum,
      issue_date: d.issue_date, due_date: d.due_date, total: d.total, manage_tax: 0, src_tax: 0,
      price_include_vat: 1, email_client: 0, currency_sign: "ILS", language: "heb",
    };
    p.items = p.items.map((it) => ({ cat_num: it.cat_num, description: it.description, qty: it.qty, unit_price: it.unit_price, price: Math.round(it.unit_price * it.qty * 100) / 100, discount_price: 0 }));
    p.payments = p.payments.map((x) => ({ type: x.type, sum: x.sum, cheque_num: x.cheque_num, cheque_date: x.cheque_date }));
  }
  return p;
}

/** Read-only: an existing document whose refnum equals `refnum`, or null. */
async function findDocumentByRef(refnum) {
  const cfg = await getConfig();
  const docs = asList(await callApi(cfg, { action: "get_documents_full" }, 30000));
  const hit = docs.find((d) => d && (d.refnum === refnum || JSON.stringify(d).includes(`"${refnum}"`)));
  return hit ? { docnum: hit.docnum ?? hit.num ?? null, id: hit.num ?? hit.id ?? null } : null;
}

async function createInvoiceReceipt(order, opts) {
  const cfg = await getConfig();
  const payload = applyVariant(buildInvoicePayload(order, opts, cfg), (opts && opts.variant) || cfg.variant);

  // After the residual adjustment these match exactly; a difference means a real bug
  // (e.g. paid amount far from the cart), so don't issue a wrong document.
  const gross = expectedGross(payload);
  if (Math.abs(gross - payload.docdata.total) > 0.005) {
    throw new Error(`invoice lines (${gross}) do not match amount paid (${payload.docdata.total})`);
  }

  const data = await callApi(cfg, payload);
  return { docnum: data.docnum, id: data.data };
}

module.exports = {
  SETTINGS_KEY, getConfig, parseApiBody, cleanText, findDocumentByRef, getDocumentSample, applyVariant, isEnabled, clearConfigCache, testConnection,
  createInvoiceReceipt, buildInvoicePayload, expectedGross, ddmmyyyy, invoiceRef,
  BALANCE_VARIANTS, isNotBalanced, saveVariant,
};
