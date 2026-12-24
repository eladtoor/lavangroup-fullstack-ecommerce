import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import ProductDetails from '@/components/ProductDetails';
import ProductSchema from '@/components/ProductSchema';
import StructuredData from '@/components/StructuredData';
import Breadcrumbs from '@/components/Breadcrumbs';
import ProductCard from '@/components/ProductCard';
import { fetchProductById } from '@/lib/api';
import { getCategoryProducts } from '@/lib/catalog-server';
import { brandTitle } from '@/lib/seo';
import {
  buildProductCanonicalPath,
  isMongoObjectId,
  parseProductIdSlug,
  slugifyProductName,
} from '@/lib/product-slug';
import { buildCategoryUrl, CANONICAL_BASE_URL } from '@/lib/category-slugs';
import { baseEffective, hasListPrice } from '@/lib/utils/pricing';

type Props = {
  params: { productIdSlug: string };
};

// generateMetadata and the page component both need the same product, and both
// run for every render of this dynamic route. fetch() uses cache: 'no-store',
// which opts out of Next's own request dedupe, so without this each render made
// two identical API round-trips. React cache() scopes one call per request.
const getProduct = cache((id: string) => fetchProductById(id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = parseProductIdSlug(params.productIdSlug);

  if (!isMongoObjectId(id)) {
    return { title: 'מוצר לא נמצא | Lavangroup', robots: { index: false, follow: true } };
  }

  try {
    const product = await getProduct(id);
    if (!product || !product._id) {
      return { title: 'מוצר לא נמצא | Lavangroup', robots: { index: false, follow: true } };
    }

    const canonicalPath = buildProductCanonicalPath(product);
    const title = `${product.שם} | Lavangroup`;
    const pageTitle = brandTitle(product.שם);

    // Build rich fallback description with product details
    const materialGroupHebrew: Record<string, string> = {
      'Colors and Accessories': 'צבעים ואביזרים',
      'Powders': 'אבקות ודבקים',
      'Gypsum and Tracks': 'גבס ומסלולים',
    };
    const categoryText = product.materialGroup ? materialGroupHebrew[product.materialGroup] || 'חומרי בניין' : 'חומרי בניין';
    const priceText = baseEffective(product) ? ` מחיר: ₪${baseEffective(product)}.` : '';

    const description =
      product['תיאור קצר'] ||
      product['תיאור'] ||
      `${product.שם} - ${categoryText} | לבן גרופ.${priceText} משלוח מהיר לכל הארץ`;
    const image = product.תמונות || '/logo.png';

    return {
      title: pageTitle,
      description,
      alternates: {
        canonical: canonicalPath,
      },
      openGraph: {
        title,
        description,
        url: canonicalPath,
        images: [{ url: image, width: 1200, height: 630, alt: product.שם }],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [image],
      },
      // If slug mismatches, the page will 308 to canonical anyway; this keeps indexing clean.
      robots: {
        index: true,
        follow: true,
      },
    };
  } catch {
    return { title: 'מוצר לא נמצא | Lavangroup', robots: { index: false, follow: true } };
  }
}

export default async function ProductPage({ params }: Props) {
  const baseUrl = CANONICAL_BASE_URL;
  const { id, slug } = parseProductIdSlug(params.productIdSlug);

  if (!isMongoObjectId(id)) notFound();

  let product: any;
  try {
    product = await getProduct(id);
  } catch {
    notFound();
  }

  if (!product || !product._id) notFound();

  const canonicalSlug = slugifyProductName(product.שם);
  const canonicalPath = `/product/${product._id}-${canonicalSlug}`;

  // NOTE: We don't redirect for slug mismatches anymore to prevent redirect loops
  // This happens when product names change after Google indexes them
  // The canonical URL is still set in metadata for SEO
  // Only redirect if there's NO slug at all
  if (!slug) {
    permanentRedirect(canonicalPath);
  }

  // Build breadcrumb schema from breadcrumb items
  let breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'בית',
        item: baseUrl,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: product.שם,
        item: `${baseUrl}${canonicalPath}`,
      },
    ],
  };

  // Build full breadcrumb path by finding which category contains this product
  const breadcrumbItems: Array<{ label: string; href?: string }> = [{ label: 'דף הבית', href: '/' }];

  // The product's own category field, e.g. "Category > Subcategory, Other category".
  const [categoryName, subcategoryName] = String(product['קטגוריות'] || '')
    .split(',')[0]
    .split('>')
    .map((part: string) => part.trim());

  let related: any[] = [];
  if (categoryName) {
    breadcrumbItems.push({ label: categoryName, href: buildCategoryUrl('טמבור', categoryName) });
    if (subcategoryName) {
      breadcrumbItems.push({
        label: subcategoryName,
        href: buildCategoryUrl('טמבור', categoryName, subcategoryName),
      });
    }
    // Links between products of the same group, priced ones first.
    const siblings = (await getCategoryProducts(categoryName, subcategoryName)) ?? [];
    related = siblings
      .filter((p) => p._id !== product._id && p['תמונות'])
      .sort((a, b) => Number(hasListPrice(b)) - Number(hasListPrice(a)))
      .slice(0, 5);
  }

  // Add product name as final breadcrumb
  breadcrumbItems.push({ label: product.שם });

  // Update breadcrumb schema with full path
  breadcrumbJsonLd.itemListElement = breadcrumbItems.map((item, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: item.label,
    item: item.href ? `${baseUrl}${item.href}` : `${baseUrl}${canonicalPath}`,
  }));

  return (
    <main className="min-h-screen max-w-6xl mx-auto pt-36 md:pt-40 pb-12 px-4 sm:px-6" dir="rtl">
      <StructuredData data={breadcrumbJsonLd} />
      <ProductSchema
        product={product}
        availability="InStock"
        url={`${baseUrl}${canonicalPath}`}
      />

      <Breadcrumbs items={breadcrumbItems} />

      <ProductDetails product={product} mode="page" priority />

      {related.length > 0 && (
        <section className="mt-12" aria-labelledby="related-products">
          <h2 id="related-products" className="text-2xl font-bold text-gray-900 mb-5">
            מוצרים נוספים ב{subcategoryName || categoryName}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-5 justify-items-center">
            {related.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}


