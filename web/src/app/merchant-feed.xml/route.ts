// Product list for Google Merchant Center (free product listings).
// Only products with a real price and an image are listed. Catalog prices are before VAT and
// Google requires the price a shopper pays, so VAT is added here, as on the product page.

import { CANONICAL_BASE_URL } from '@/lib/category-slugs';
import { buildProductCanonicalPath } from '@/lib/product-slug';
import { attrEffective, attrRegular, baseEffective, baseRegular, withVat } from '@/lib/utils/pricing';
import { brandedName, productAlias } from '@/lib/product-aliases';
import { stripHtml } from '@/lib/utils/textUtils';

export const dynamic = 'force-dynamic';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

/** The price the product page shows before the visitor changes anything. */
function shownPrice(product: any): { price: number; list: number; pack: number } {
  let price = baseEffective(product);
  let list = baseRegular(product) || price;

  const variations: any[] = Array.isArray(product.variations) ? product.variations : [];
  if (variations.length > 0) {
    // The page preselects the first value of every attribute.
    const defaults: Record<string, string> = {};
    for (const v of variations) {
      for (const [key, attr] of Object.entries<any>(v?.attributes ?? {})) defaults[key] ??= attr?.value;
    }
    const match = variations.find((v) =>
      Object.entries(defaults).every(([key, value]) => v?.attributes?.[key]?.value === value)
    );
    for (const attr of Object.values<any>(match?.attributes ?? {})) {
      price += attrEffective(attr);
      list += attrRegular(attr) || attrEffective(attr);
    }
  }

  // Products sold in fixed packs show the price of the smallest pack.
  const packs = (product.quantities || []).map(Number).filter((q: number) => q > 0);
  const pack = packs.length ? Math.min(...packs) : 1;
  return { price: withVat(price) * pack, list: withVat(Math.max(list, price)) * pack, pack };
}

const escapeXml = (value: string) =>
  value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export async function GET() {
  const response = await fetch(`${API_BASE_URL}/api/products/getAll`, { cache: 'no-store' });
  if (!response.ok) return new Response('Products unavailable', { status: 503 });
  const products: any[] = await response.json();

  const items = products.flatMap((product) => {
    const image = String(product['תמונות'] || '').split(',')[0].trim();
    if (!product._id || !product['שם'] || !/^https?:\/\//.test(image)) return [];
    // Digital catalogs are downloads, not goods for sale.
    if (String(product['קטגוריות'] || '').includes('קטלוגים דיגיטלים')) return [];

    const { price, list, pack } = shownPrice(product);
    if (!(price > 0)) return [];

    const description =
      stripHtml(String(product['תיאור קצר'] || product['תיאור'] || '')).trim() || String(product['שם']);
    const fields: Record<string, string> = {
      'g:id': String(product._id),
      title: brandedName(product).slice(0, 150),
      ...(productAlias(product._id)?.brand ? { 'g:brand': productAlias(product._id)!.brand! } : {}),
      description: description.slice(0, 5000),
      link: encodeURI(`${CANONICAL_BASE_URL}${buildProductCanonicalPath(product)}`),
      'g:image_link': image,
      'g:availability': 'in_stock',
      'g:condition': 'new',
      'g:price': `${list.toFixed(2)} ILS`,
      ...(list > price ? { 'g:sale_price': `${price.toFixed(2)} ILS` } : {}),
      ...(pack > 1 ? { 'g:multipack': String(pack) } : {}),
      // The catalog holds no barcodes.
      'g:identifier_exists': 'no',
    };

    const xml = Object.entries(fields)
      .map(([tag, value]) => `<${tag}>${escapeXml(value)}</${tag}>`)
      .join('');
    return [`<item>${xml}</item>`];
  });

  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>
<title>LAVAN GROUP</title>
<link>${CANONICAL_BASE_URL}</link>
<description>צבעים וחומרי בניין</description>
${items.join('\n')}
</channel></rss>`;

  return new Response(feed, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
