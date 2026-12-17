const express = require("express");
const { adminOnly } = require("../middleware/authMiddleware");
const { getSettings, updateSettings, testSettings } = require("../controllers/invoiceSettingsController");

const router = express.Router();

// All admin-only. The AccountIT app key is accepted here but never returned.
router.get("/accountit", adminOnly, getSettings);
router.put("/accountit", adminOnly, updateSettings);
router.post("/accountit/test", adminOnly, testSettings);

module.exports = router;
