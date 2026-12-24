import { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { getCategoryProducts, getCategoryText, getNavCategories } from '@/lib/catalog-server';
import { brandTitle } from '@/lib/seo';
import { buildProductCanonicalPath } from '@/lib/product-slug';
import ProductsContent from './ProductsContent';
import StructuredData from '@/components/StructuredData';
import {
  parseUrlParams,
  getCategoryCanonicalPath,
  getCategoryCanonicalUrl,
  paramsMatchCanonical,
  isValidCompanySlug,
  CANONICAL_BASE_URL,
} from '@/lib/category-slugs';

type Props = {
  params: { companyName: string; categoryName: string; subcategoryName: string };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { categoryName, subcategoryName, companyName } = parseUrlParams(params);
  const canonicalUrl = getCategoryCanonicalUrl(companyName, categoryName, subcategoryName);
  const canonicalPath = getCategoryCanonicalPath(companyName, categoryName, subcategoryName);

  try {
    const [categories, seoText, products] = await Promise.all([
      getNavCategories(),
      getCategoryText(`${categoryName} - ${subcategoryName}`),
      getCategoryProducts(categoryName, subcategoryName),
    ]);

    const category = categories.find((c: any) => c.categoryName === categoryName);

    if (categories.length > 0 && !category) {
      return { title: 'קטגוריה לא נמצאה | Lavangroup' };
    }

    const subCategory = category?.subCategories?.find(
      (s: any) => s.subCategoryName === subcategoryName
    );

    if (categories.length > 0 && !subCategory) {
      return { title: 'תת קטגוריה לא נמצאה | Lavangroup' };
    }

    // Use SEO text from database if available, otherwise fallback to default
    const title = seoText?.seoTitle || `${subcategoryName} - ${categoryName} | Lavangroup`;
    const description = seoText?.seoDescription || `קנה מוצרי ${subcategoryName} מתוך ${categoryName} באתר לבן גרופ. משלוחים מהירים לכל הארץ.`;

    return {
      title: brandTitle(title),
      description,
      // An empty subcategory has nothing to offer a searcher.
      ...(products?.length === 0 ? { robots: { index: false, follow: true } } : {}),
      alternates: {
        canonical: canonicalUrl,
      },
      openGraph: {
        title,
        description,
        url: canonicalPath,
        images: subCategory?.תמונה ? [{ url: subCategory!.תמונה, width: 1200, height: 630, alt: subcategoryName }] : [{ url: '/logo.png', width: 800, height: 600, alt: 'Lavangroup' }],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: subCategory?.תמונה ? [subCategory!.תמונה] : ['/logo.png'],
      },
    };
  } catch (error) {
    console.error('Error generating metadata:', error);
    return {
      title: `${subcategoryName} | Lavangroup`,
    };
  }
}

export default async function Page({ params }: Props) {
  // Check if company slug is valid (e.g., "tambour")
  // If not (e.g., "/construction-materials/something/something"), redirect to canonical
  const actualCompanySlug = decodeURIComponent(params.companyName || '');

  if (!isValidCompanySlug(actualCompanySlug)) {
    // Invalid company slug - treat the first segment as a category and redirect
    const realCategoryName = parseUrlParams({ categoryName: params.companyName }).categoryName;
    const realSubcategoryName = parseUrlParams({ subcategoryName: params.categoryName }).subcategoryName;
    const canonicalPath = getCategoryCanonicalPath('טמבור', realCategoryName, realSubcategoryName);
    permanentRedirect(canonicalPath);
  }

  const { categoryName, subcategoryName, companyName } = parseUrlParams(params);
  const canonicalPath = getCategoryCanonicalPath(companyName, categoryName, subcategoryName);
  const categoryPath = getCategoryCanonicalPath(companyName, categoryName);

  // Enforce canonical URL: redirect if params don't match English slugs
  if (!paramsMatchCanonical(params, companyName, categoryName, subcategoryName)) {
    permanentRedirect(canonicalPath);
  }

  // Fetch products and SEO text on server for SSR
  const [productsData, seoText] = await Promise.all([
    getCategoryProducts(categoryName, subcategoryName),
    getCategoryText(`${categoryName} - ${subcategoryName}`),
  ]);
  const products = productsData ?? [];

  // Breadcrumb Schema
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'בית',
        item: CANONICAL_BASE_URL,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: `${companyName} - ${categoryName}`,
        item: `${CANONICAL_BASE_URL}${categoryPath}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: subcategoryName,
        item: `${CANONICAL_BASE_URL}${canonicalPath}`,
      },
    ],
  };

  // ItemList Schema (Products)
  const itemListJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: products.map((product, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: product.שם,
      url: `${CANONICAL_BASE_URL}${buildProductCanonicalPath(product)}`,
    })),
  };

  return (
    <>
      <StructuredData data={breadcrumbJsonLd} />
      {products.length > 0 && <StructuredData data={itemListJsonLd} />}
      <ProductsContent
        initialProducts={products}
        initialSeoText={seoText}
        categoryName={categoryName}
        subcategoryName={subcategoryName}
        companyName={companyName}
      />
    </>
  );
}
