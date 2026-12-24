/**
 * Admin-only AccountIT settings. The app key is write-only: it is never returned,
 * only whether one is set and its last 4 characters.
 */
const AppSetting = require("../models/appSettingModel");
const accountit = require("../services/accountitService");

const mask = (key) => (key ? `••••${String(key).slice(-4)}` : "");

async function viewModel() {
  const doc = await AppSetting.findOne({ key: accountit.SETTINGS_KEY }).lean();
  const stored = (doc && doc.value) || {};
  const effective = await accountit.getConfig();
  return {
    enabled: !!stored.enabled,
    companyCode: stored.companyCode || "",
    accountNum: stored.accountNum || null,
    itemNum: stored.itemNum || 1,
    hasKey: !!stored.appKey,
    keyHint: mask(stored.appKey),
    sandbox: /mytest\./.test(effective.apiUrl),
    envOverride: ["ACCOUNTIT_ENABLED", "ACCOUNTIT_COMPANY_CODE", "ACCOUNTIT_APP_KEY"].some((k) => process.env[k] !== undefined),
    effectiveEnabled: await accountit.isEnabled(),
    updatedAt: doc ? doc.updatedAt : null,
    updatedBy: doc ? doc.updatedBy : "",
  };
}

const getSettings = async (req, res) => {
  try {
    res.json(await viewModel());
  } catch (e) {
    console.error("❌ [INVOICE-SETTINGS] get:", e.message);
    res.status(500).json({ message: "שגיאה בטעינת ההגדרות" });
  }
};

const updateSettings = async (req, res) => {
  try {
    const { enabled, companyCode, appKey, clearKey, accountNum, itemNum } = req.body || {};
    const doc = await AppSetting.findOne({ key: accountit.SETTINGS_KEY });
    const value = { ...((doc && doc.value) || {}) };

    if (typeof companyCode === "string") value.companyCode = companyCode.trim().slice(0, 64);
    if (typeof appKey === "string" && appKey.trim()) value.appKey = appKey.trim().slice(0, 256);
    if (clearKey === true) delete value.appKey;
    if (accountNum !== undefined) value.accountNum = Number.isInteger(Number(accountNum)) && Number(accountNum) > 0 ? Number(accountNum) : null;
    if (itemNum !== undefined) value.itemNum = Number.isInteger(Number(itemNum)) && Number(itemNum) > 0 ? Number(itemNum) : 1;
    if (typeof enabled === "boolean") value.enabled = enabled;

    if (value.enabled && (!value.companyCode || !value.appKey || !value.accountNum)) {
      return res.status(400).json({ message: "כדי להפעיל צריך קוד חברה, מפתח ומספר כרטיס לקוח" });
    }

    await AppSetting.findOneAndUpdate(
      { key: accountit.SETTINGS_KEY },
      { $set: { value, updatedBy: req.user?.email || "" } },
      { upsert: true }
    );
    accountit.clearConfigCache();
    console.log(`[INVOICE-SETTINGS] updated by ${req.user?.email} enabled=${!!value.enabled}`);
    res.json(await viewModel());
  } catch (e) {
    console.error("❌ [INVOICE-SETTINGS] update:", e.message);
    res.status(500).json({ message: "שגיאה בשמירת ההגדרות" });
  }
};

const testSettings = async (req, res) => {
  try {
    const result = await accountit.testConnection();
    const { apiUrl, ...rest } = result;
    res.json({ ...rest, sandbox: /mytest\./.test(apiUrl) });
  } catch (e) {
    res.status(400).json({ ok: false, message: String(e.message).replace(/app_key=[^&\s]+/g, "app_key=***").slice(0, 300) });
  }
};

/** Read-only: last site orders with payment + invoice outcome (no tokens, no card data). */
const recentOrders = async (req, res) => {
  try {
    const admin = require("../config/firebase");
    const ts = (t) => (t && t.toDate ? t.toDate().toISOString() : null);
    const snap = await admin.firestore().collection("pendingOrders").orderBy("createdAt", "desc").limit(15).get();
    res.json(
      snap.docs.map((d) => {
        const o = d.data();
        return {
          orderId: d.id,
          status: o.status,
          createdAt: ts(o.createdAt),
          completedAt: ts(o.completedAt),
          finalizedBy: o.finalizedBy || null,
          expectedTotal: o.totalPrice ?? o.expectedTotal ?? null,
          paidAmount: o.paidAmount ?? null,
          customer: o.customer?.name || o.customerName || "",
          lastCheck: o.lastCheck || null,
          invoice: o.invoice ? { status: o.invoice.status, docnum: o.invoice.docnum || null, error: o.invoice.error || o.invoice.reason || (o.invoice.variant ? `צורת בקשה: ${o.invoice.variant}` : null), at: ts(o.invoice.at) } : null,
        };
      })
    );
  } catch (e) {
    console.error("❌ [INVOICE-SETTINGS] recent orders:", e.message);
    res.status(500).json({ message: e.message });
  }
};

const ORDER_ID = /^\d{13}-[0-9a-f]{8}$/;

const retryOrderInvoice = async (req, res) => {
  const { orderId } = req.params;
  if (!ORDER_ID.test(orderId)) return res.status(400).json({ message: "מזהה הזמנה לא תקין" });
  try {
    const orderService = require("../services/orderService");
    if (!(await accountit.isEnabled())) return res.status(400).json({ message: "החשבוניות האוטומטיות כבויות" });
    const variant = /^[a-z+]{0,40}$/.test(String((req.body && req.body.variant) || "")) ? (req.body && req.body.variant) || "" : "";
    const r = await orderService.retryInvoice(orderId, variant);
    res.json({ ok: true, ...r });
  } catch (e) {
    res.status(400).json({ ok: false, message: String(e.message).slice(0, 400) });
  }
};

const markOrderManual = async (req, res) => {
  const { orderId } = req.params;
  if (!ORDER_ID.test(orderId)) return res.status(400).json({ message: "מזהה הזמנה לא תקין" });
  try {
    await require("../services/orderService").markInvoiceManual(orderId, String((req.body && req.body.docnum) || "").slice(0, 20));
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ ok: false, message: e.message });
  }
};

const documentSample = async (req, res) => {
  const docnum = String(req.query.docnum || "").replace(/\D/g, "").slice(0, 10);
  if (!docnum) return res.status(400).json({ message: "docnum required" });
  try {
    res.json(await accountit.getDocumentSample(docnum));
  } catch (e) {
    res.status(400).json({ message: String(e.message).slice(0, 400) });
  }
};

module.exports = { getSettings, updateSettings, testSettings, recentOrders, retryOrderInvoice, markOrderManual, documentSample };
