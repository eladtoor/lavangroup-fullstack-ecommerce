const express = require("express");
const { adminOnly } = require("../middleware/authMiddleware");
const { getSettings, updateSettings, testSettings, recentOrders, retryOrderInvoice, markOrderManual, documentSample } = require("../controllers/invoiceSettingsController");

const router = express.Router();

// All admin-only. The AccountIT app key is accepted here but never returned.
router.get("/accountit", adminOnly, getSettings);
router.put("/accountit", adminOnly, updateSettings);
router.post("/accountit/test", adminOnly, testSettings);
router.get("/orders", adminOnly, recentOrders);
router.get("/accountit/document", adminOnly, documentSample); // read-only diagnostics
router.post("/orders/:orderId/retry", adminOnly, retryOrderInvoice);
router.post("/orders/:orderId/manual", adminOnly, markOrderManual);

module.exports = router;
