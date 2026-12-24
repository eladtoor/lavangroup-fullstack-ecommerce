'use client';

import React from 'react';
import { CANONICAL_BASE_URL } from '@/lib/category-slugs';
import { attrEffective, baseEffective, withVat } from '@/lib/utils/pricing';
import { productAlias } from '@/lib/product-aliases';

interface ProductSchemaProps {
  product: {
    _id: string;
    שם: string;
    'תיאור קצר'?: string;
    תיאור?: string;
    תמונות?: string;
    'מחיר רגיל': number;
    'מק"ט'?: string;
    [key: string]: any;
  };
  availability?: 'InStock' | 'OutOfStock' | 'PreOrder';
  /**
   * Optional URL for the product page.
   * If you don't have a dedicated product page, omit this to avoid incorrect structured data.
   */
  url?: string;
}

export default function ProductSchema({ 
  product, 
  availability = 'InStock',
  url,
}: ProductSchemaProps) {
  const baseUrl = CANONICAL_BASE_URL;

  // What a customer can actually pay: the base price, plus the chosen option for variable products.
  const base = baseEffective(product);
  const variationPrices = (Array.isArray(product.variations) ? product.variations : [])
    .map((v: any) =>
      Object.values(v?.attributes ?? {}).reduce<number>((sum, a: any) => sum + attrEffective(a), base)
    )
    .filter((price) => price > 0);
  // Google shows these to shoppers, so they include VAT, like the price on the page.
  const prices = (variationPrices.length > 0 ? variationPrices : base > 0 ? [base] : []).map(withVat);
  const alias = productAlias(product._id);

  // Google rejects a Product without an offer, so a quote-only product gets no Product markup.
  if (prices.length === 0) return null;

  const low = Math.min(...prices);
  const high = Math.max(...prices);
  
  const productSchema: Record<string, any> = {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": product.שם,
    ...(alias ? { "alternateName": alias.aka } : {}),
    ...(alias?.brand ? { "brand": { "@type": "Brand", "name": alias.brand } } : {}),
    "description": product['תיאור קצר'] || product.תיאור || product.שם,
    "image": product.תמונות || `${baseUrl}/placeholder-product.png`,
    "sku": product['מק"ט'] || product._id,
    "offers": {
      ...(low === high
        ? { "@type": "Offer", "price": low }
        : { "@type": "AggregateOffer", "lowPrice": low, "highPrice": high, "offerCount": prices.length }),
      "priceCurrency": "ILS",
      "availability": `https://schema.org/${availability}`,
      "seller": {
        "@type": "Organization",
        "name": "לבן גרופ"
      }
    }
  };

  if (url) {
    productSchema.offers.url = url;
  }

  // Add aggregateRating only if product has reviews (future enhancement)
  // if (product.reviews && product.reviews.length > 0) {
  //   productSchema.aggregateRating = {
  //     "@type": "AggregateRating",
  //     "ratingValue": calculateAverageRating(product.reviews),
  //     "reviewCount": product.reviews.length
  //   };
  // }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
    />
  );
}


