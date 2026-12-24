/**
 * Single source of truth for storefront prices.
 *
 * - Product: the sale price ("מחיר מבצע") wins over the regular price when it is > 0.
 * - Variation attribute: `salePrice` wins over `price` when it is > 0.
 *
 * The server mirrors these rules in server/controllers/paymentController.js
 * (calculateExpectedPrice). Keep both in sync, or checkout price validation fails.
 */

type Priced = { 'מחיר רגיל'?: number | string | null; 'מחיר מבצע'?: number | string | null };
export type PricedAttr = { value?: string; price?: number | string | null; salePrice?: number | string | null };

const pos = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Catalog prices are before VAT; the cart and the server add it. */
export const VAT_RATE = 0.18;

/** A catalog price as the customer pays it. For display only: cart maths stays before VAT. */
export const withVat = (price: number): number => Math.round(price * (1 + VAT_RATE) * 100) / 100;

/** Regular (list) base price of a product. */
export const baseRegular = (p: Priced): number => pos(p['מחיר רגיל']);

/** Base price actually charged: sale price if set, otherwise regular. */
export const baseEffective = (p: Priced): number => pos(p['מחיר מבצע']) || pos(p['מחיר רגיל']);

/** Regular (list) price of a variation attribute. */
export const attrRegular = (a?: PricedAttr | null): number => pos(a?.price);

/** Price actually charged for a variation attribute. */
export const attrEffective = (a?: PricedAttr | null): number => pos(a?.salePrice) || pos(a?.price);

/**
 * True when a product has something to sell at: a base price, or a priced variation.
 * Variable products keep their prices on the attributes and have no "מחיר רגיל";
 * don't give them one, the checkout adds the attribute price on top of the base.
 */
export const hasListPrice = (
  p: Priced & { variations?: Array<{ attributes?: Record<string, PricedAttr> }> | null },
): boolean =>
  baseRegular(p) > 0 ||
  (Array.isArray(p.variations) &&
    p.variations.some((v) => Object.values(v?.attributes ?? {}).some((a) => attrRegular(a) > 0)));
