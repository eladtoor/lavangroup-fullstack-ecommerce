const express = require("express");
const { createPayment } = require("../controllers/paymentController");
const { verifyPayment } = require("../controllers/paymentController");
const { getSaleDetails, paymentIpn, confirmOrder } = require("../controllers/paymentController");

const router = express.Router();

// נתיב לשליחת בקשה ליצירת תשלום
router.post("/create-payment", createPayment);
router.post("/verify-payment", verifyPayment);
router.post("/sale-details", getSaleDetails);
router.post("/ipn", paymentIpn);       // iCredit server-to-server notification
router.post("/confirm", confirmOrder); // /order-success, signed-in customer


module.exports = router;
