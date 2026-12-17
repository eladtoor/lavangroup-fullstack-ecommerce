const mongoose = require("mongoose");

/**
 * Server-only key/value settings (never exposed by a public route).
 * Used for integration secrets an admin sets from the panel, e.g. key "accountit".
 */
const appSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: mongoose.Schema.Types.Mixed, default: {} },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true, minimize: false }
);

module.exports = mongoose.model("AppSetting", appSettingSchema);
