// Title and description of a product page as search engines show them.
// Catalog prices are before VAT (the cart adds 18%); the price shown here includes it.

import { attrEffective, baseEffective, withVat } from '@/lib/utils/pricing';
import { brandedName, productAlias } from '@/lib/product-aliases';
import { stripHtml } from '@/lib/utils/textUtils';

const SIZE_RE = /(\d+(?:\.\d+)?)\s*(ק["״']?ג|ליטר|מ["״]ל|גרם)(?![א-ת])/g;

/** The pack size, only when the name, options and descriptions agree on a single one. */
export function packSize(product: any): string {
  const variations: any[] = Array.isArray(product.variations) ? product.variations : [];
  const texts: string[] = [product['שם']];
  for (const v of variations) {
    for (const [key, attr] of Object.entries<any>(v?.attributes ?? {})) texts.push(key, attr?.value);
  }
  const sizes = new Set<string>();
  for (const text of texts) {
    for (const [, amount, unit] of Array.from(String(text ?? '').matchAll(SIZE_RE))) {
      sizes.add(`${amount} ${unit.startsWith('ק') ? 'ק״ג' : unit}`);
    }
  }
  return sizes.size === 1 ? Array.from(sizes)[0] : '';
}

/** The lowest price a customer can pay for one unit, before VAT. */
function lowestPrice(product: any): { price: number; from: boolean } {
  const base = baseEffective(product);
  const variations: any[] = Array.isArray(product.variations) ? product.variations : [];
  const prices = variations
    .map((v) => base + Object.values<any>(v?.attributes ?? {}).reduce((sum, a) => sum + attrEffective(a), 0))
    .filter((p) => p > 0);
  if (!prices.length) return { price: base, from: false };
  return { price: Math.min(...prices), from: new Set(prices).size > 1 };
}

const cut = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`;

export function productSeo(product: any): { title: string; description: string } {
  const name = brandedName(product);
  const size = packSize(product);
  const fullName = size && !new RegExp(SIZE_RE.source).test(name) ? `${name} ${size}` : name;
  const { price, from } = lowestPrice(product);
  const packs = (product.quantities || []).map(Number).filter((q: number) => q > 1);
  const about = stripHtml(String(product['תיאור קצר'] || product['תיאור'] || ''))
    .replace(/\s+/g, ' ')
    .trim();

  const priceText =
    price > 0
      ? `${from ? 'החל מ-' : ''}₪${withVat(price)} כולל מע״מ${packs.length ? ` ליחידה, מינימום ${Math.min(...packs)}` : ''}. `
      : '';
  const closing = ' הזמנה באתר לבן גרופ עם משלוח.';
  // The most searched other name that the title doesn't already contain.
  const aka = productAlias(product._id)?.aka.find((other) => !fullName.includes(other));
  const lead = `${fullName}${aka ? ` (${aka})` : ''}: ${priceText}`;
  const room = Math.max(160 - lead.length - closing.length, 40);
  const middle = about ? cut(about, room).replace(/([^.…!?])$/, '$1.') : '';

  return {
    title: price > 0 ? `${fullName} – מחיר ומשלוח` : fullName,
    description: `${lead}${middle}${closing}`.trim(),
  };
}
