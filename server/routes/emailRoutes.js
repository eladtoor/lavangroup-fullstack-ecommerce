const express = require("express");
const router = express.Router();
const {
  sendOrderConfirmationEmail,
} = require("../controllers/emailController");
const { verifyToken } = require("../middleware/authMiddleware");

// Signed-in customers only: it sends mail from the business account.
router.post("/send-confirmation", verifyToken, sendOrderConfirmationEmail);

module.exports = router;
