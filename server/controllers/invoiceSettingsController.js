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
    const { enabled, companyCode, appKey, clearKey } = req.body || {};
    const doc = await AppSetting.findOne({ key: accountit.SETTINGS_KEY });
    const value = { ...((doc && doc.value) || {}) };

    if (typeof companyCode === "string") value.companyCode = companyCode.trim().slice(0, 64);
    if (typeof appKey === "string" && appKey.trim()) value.appKey = appKey.trim().slice(0, 256);
    if (clearKey === true) delete value.appKey;
    if (typeof enabled === "boolean") value.enabled = enabled;

    if (value.enabled && (!value.companyCode || !value.appKey)) {
      return res.status(400).json({ message: "כדי להפעיל צריך קוד חברה ומפתח" });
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
    res.json({ ok: true, items: result.items, sandbox: /mytest\./.test(result.apiUrl) });
  } catch (e) {
    res.status(400).json({ ok: false, message: String(e.message).replace(/app_key=[^&\s]+/g, "app_key=***").slice(0, 300) });
  }
};

module.exports = { getSettings, updateSettings, testSettings };
