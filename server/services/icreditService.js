/**
 * iCredit (Rivhit) payment page helpers.
 *
 * ICREDIT_BASE_URL switches environments:
 *   production (default): https://icredit.rivhit.co.il
 *   test:                 https://testicredit.rivhit.co.il
 */
const fetch = require("node-fetch");

const ICREDIT_BASE_URL = (process.env.ICREDIT_BASE_URL || "https://icredit.rivhit.co.il").replace(/\/$/, "");
const PAGE_API = `${ICREDIT_BASE_URL}/API/PaymentPageRequest.svc`;

/** Ask iCredit for the authoritative state of a sale. Never trust IPN/browser data for this. */
async function getSaleDetails(salePrivateToken) {
  const response = await fetch(`${PAGE_API}/SaleDetails`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ SalePrivateToken: salePrivateToken }),
    timeout: 20000,
  });
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`iCredit SaleDetails returned non-JSON (HTTP ${response.status})`);
  }
}

/** TransactionStatus 0 = approved, per iCredit SaleDetails. */
function isSalePaid(details) {
  return details && Number(details.TransactionStatus) === 0;
}

module.exports = { PAGE_API, getSaleDetails, isSalePaid };
