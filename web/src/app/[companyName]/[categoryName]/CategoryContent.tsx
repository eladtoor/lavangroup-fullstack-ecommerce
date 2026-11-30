'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useAppSelector, useAppDispatch } from '@/lib/redux/hooks';
import { maybeFetchCategories } from '@/lib/redux/actions/categoryActions';
import ProductCard from '@/components/ProductCard';
import Breadcrumbs from '@/components/Breadcrumbs';
import { parseUrlParams, buildCategoryUrl, categoryToSlug } from '@/lib/category-slugs';

interface SeoText {
  seoTitle: string;
  seoDescription: string;
  seoContent: string;
}

const getBaseUrl = () =>
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

// Subcategories shown first on a category page, in this order; the rest keep their stored order.
const SUBCATEGORY_ORDER: Record<string, string[]> = {
  'צבעים לקירות פנים': ['צבע', 'אפקטים'],
  'מוצרי גבס': ['לוחות גבס', 'ניצבים ומסלולים', 'קונסטרוקציה לגבס וטיח', 'ברגים לגבס', 'חומרי בידוד', 'פתחי שירות'],
};

function sortSubCategories(categoryName: string, subCategories: any[]): any[] {
  const order = SUBCATEGORY_ORDER[categoryName];
  if (!order) return subCategories;
  const rank = (name: string) => {
    const i = order.indexOf(name);
    return i === -1 ? order.length : i;
  };
  // Array sort is stable, so subcategories outside the list keep their original order.
  return [...subCategories].sort((a, b) => rank(a.subCategoryName) - rank(b.subCategoryName));
}

export default function CategoryContent() {
  const params = useParams();
  const router = useRouter();
  const dispatch = useAppDispatch();

  // Parse URL slugs to Hebrew names
  const { categoryName, companyName } = parseUrlParams({
    categoryName: params.categoryName as string,
    companyName: params.companyName as string,
  });

  const categories = useAppSelector(
    (state) => state.categories.categories
  );

  const isLoading = useAppSelector(
    (state) => state.categories.loading
  );

  const [seoText, setSeoText] = useState<SeoText | null>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);

  // Handle different structures
  let categoriesArray: any[] = [];
  
  if (Array.isArray(categories)) {
    // Direct array
    categoriesArray = categories;
  } else if (categories && typeof categories === 'object') {
    // Check if it's CategoryStructure with companyCategories
    if ('companyCategories' in categories) {
      const companyCats = (categories as any).companyCategories;
      if (Array.isArray(companyCats)) {
        categoriesArray = companyCats;
      } else if (companyCats && typeof companyCats === 'object') {
        categoriesArray = Object.values(companyCats);
      }
    } else {
      // Try Object.values
      categoriesArray = Object.values(categories);
    }
  }

  // Fetch categories if not loaded or empty
  useEffect(() => {
    const hasCategories = categories && (
      (Array.isArray(categories) && categories.length > 0) ||
      (typeof categories === 'object' && Object.keys(categories).length > 0)
    );

    if (!hasCategories && !isLoading) {
      dispatch(maybeFetchCategories());
    }
  }, [categories, isLoading, dispatch]);

  // Fetch SEO text for this category
  useEffect(() => {
    if (categoryName) {
      fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/category-seo-text/${encodeURIComponent(categoryName)}`)
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (data) {
            setSeoText({
              seoTitle: data.seoTitle || '',
              seoDescription: data.seoDescription || '',
              seoContent: data.seoContent || ''
            });
          }
        })
        .catch(() => setSeoText(null));
    }
  }, [categoryName]);

  // Fetch products for this category on-demand (much faster than loading all products)
  useEffect(() => {
    if (categoryName) {
      setProductsLoading(true);
      fetch(`${getBaseUrl()}/api/products/category/${encodeURIComponent(categoryName)}`)
        .then(res => res.ok ? res.json() : [])
        .then(data => {
          setProducts(Array.isArray(data) ? data : []);
        })
        .catch(() => setProducts([]))
        .finally(() => setProductsLoading(false));
    }
  }, [categoryName]);

  // Show loading state while fetching
  if (isLoading || !categories) {
    return (
      <main className="min-h-screen container mx-auto pt-36 md:pt-40 p-6" dir="rtl">
        <div className="text-center">
          <p className="text-gray-600">טוען קטגוריות...</p>
        </div>
      </main>
    );
  }

  // Show error only if not loading and still no categories
  if (categoriesArray.length === 0) {
    return (
      <main className="min-h-screen container mx-auto pt-36 md:pt-40 p-6" dir="rtl">
        <div className="text-center">
          <p className="text-gray-600">קטגוריות לא זמינות.</p>
          <p className="text-sm text-gray-500 mt-2">
            Debug: categories type = {Array.isArray(categories) ? 'Array' : typeof categories}
          </p>
        </div>
      </main>
    );
  }

  const currentCategory = categoriesArray.find(
    (category: any) => {
      return category.categoryName === categoryName || 
             category.categoryName?.trim() === categoryName?.trim();
    }
  );

  if (!currentCategory) {
    return (
      <main className="min-h-screen container mx-auto pt-36 md:pt-40 p-6" dir="rtl">
        <div className="text-center">
          <p className="text-gray-600 mb-4">
            לא נמצאה קטגוריה בשם "{categoryName}".
          </p>
          <p className="text-sm text-gray-500">
            קטגוריות זמינות: {categoriesArray.map((cat: any) => cat.categoryName).join(', ')}
          </p>
        </div>
      </main>
    );
  }

  const isDigitalCatalogCategory = categoryName === 'קטלוגים דיגיטלים להורדה';
  const subCategories = sortSubCategories(currentCategory.categoryName?.trim(), currentCategory.subCategories || []);
  // Products are fetched on-demand via separate API call (faster loading)

  const breadcrumbItems = [
    { label: 'דף הבית', href: '/' },
    { label: companyName || 'טמבור', href: '/' },
    { label: categoryName }
  ];

  return (
    <main className="min-h-screen container mx-auto pt-36 md:pt-40 p-6" dir="rtl">
      <Breadcrumbs items={breadcrumbItems} />
      
      <header className="bg-white shadow-lg rounded-xl p-8 text-center border border-gray-200">
        {categoryName !== 'קטלוגים דיגיטלים להורדה' && (
          <h1 className="text-3xl font-bold text-gray-900 mb-6 border-b-2 border-gray-300 pb-2 inline-block">
            {categoryName}
          </h1>
        )}

        {/* SEO Content Section - Show only first paragraph above subcategories */}
        {seoText?.seoContent && (
          <div className="text-right mb-4 px-4">
            <p className="text-gray-600 leading-relaxed text-base">
              {seoText.seoContent.split('\n\n')[0]}
            </p>
          </div>
        )}

        {!isDigitalCatalogCategory && subCategories.length > 0 && (
          <section className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-4 gap-6 mt-6" aria-label="תת-קטגוריות">
            {subCategories.map((subcategory: any, index: number) => {
              const href = buildCategoryUrl(
                companyName || 'טמבור',
                currentCategory.categoryName,
                subcategory.subCategoryName
              );
              const categoryImage = (subcategory as any).categoryImage;
              let imageSrc = categoryImage || '/placeholder-product.png';
              
              // Optimize Cloudinary URLs
              if (imageSrc && typeof imageSrc === 'string' && imageSrc.includes('cloudinary.com') && imageSrc.includes('/upload/')) {
                imageSrc = imageSrc.replace(/\/upload\/([^\/]*\/)?/, '/upload/f_auto,q_auto:eco,w_128,h_128,c_limit/');
              }

              return (
                <article
                  key={index}
                  className="bg-lavan-sand border border-lavan-line p-4 transition-colors hover:border-lavan-gold hover:bg-lavan-sand2 flex flex-col items-center"
                  style={{ willChange: 'transform' }}
                >
                  <Link href={href} className="flex flex-col items-center w-full">
                  <div className="relative w-32 h-32 rounded-full overflow-hidden border-4 border-white hover:border-lavan-gold transition aspect-square">
                    <Image
                      src={imageSrc}
                      alt={`${subcategory.subCategoryName} - ${currentCategory.categoryName} | לבן גרופ חומרי בניין`}
                      title={`קטגוריה: ${subcategory.subCategoryName}`}
                      fill
                      priority={index < 4}
                      className="object-cover hover:brightness-110 transition-all duration-300"
                      sizes="(max-width: 640px) 128px, 128px"
                    />
                  </div>
                  <p className="mt-3 text-lg font-medium text-lavan-navy">
                    {subcategory.subCategoryName}
                  </p>
                  </Link>
                </article>
              );
            })}
          </section>
        )}
      </header>

      {/* Hide the products block when the category only groups subcategories (no direct products),
          otherwise the page showed "no products" right under a full list of subcategories. */}
      {(productsLoading || products.length > 0 || isDigitalCatalogCategory || subCategories.length === 0) && (
      <section aria-label="מוצרים מקטגוריה זו" className="mt-8">
        <h2 className="text-2xl font-bold text-gray-900 mb-6 border-b-2 border-gray-300 pb-2 inline-block">
          מוצרים מקטגוריה זו
        </h2>

        {productsLoading ? (
          <div className="text-center py-8">
            <p className="text-gray-600">טוען מוצרים...</p>
          </div>
        ) : products.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-4 gap-6 mt-6 justify-items-center bg-white shadow-lg rounded-xl p-8 border border-gray-200">
            {products.map((product: any, index: number) => (
              <ProductCard
                key={product._id || product.productId}
                product={product}
                priority={index < 4}
              />
            ))}
          </div>
        ) : (
          <p className="text-lg text-gray-600 mt-4">
            לא נמצאו מוצרים בקטגוריה זו. לזמינות והצעת מחיר –{' '}
            <Link href="/contact" className="text-primary font-semibold hover:underline">פנו לייעוץ טכני</Link>.
          </p>
        )}
      </section>
      )}

      {/* Remaining SEO Content - At the bottom */}
      {seoText?.seoContent && seoText.seoContent.split('\n\n').length > 1 && (
        <section className="mt-8 bg-gray-50 rounded-xl p-6 border border-gray-200" aria-label="מידע נוסף">
          <div className="text-right">
            <div className="prose max-w-none text-gray-600">
              {seoText.seoContent.split('\n\n').slice(1).map((block, blockIndex) => {
                const lines = block.split('\n');
                const hasBullets = lines.some(line => line.trim().startsWith('•') || line.trim().startsWith('*'));

                if (hasBullets) {
                  return (
                    <ul key={blockIndex} className="list-disc list-inside mb-3 space-y-1 text-sm">
                      {lines.map((line, lineIndex) => {
                        const trimmedLine = line.trim();
                        if (trimmedLine.startsWith('•') || trimmedLine.startsWith('*')) {
                          return (
                            <li key={lineIndex} className="leading-relaxed">
                              {trimmedLine.substring(1).trim()}
                            </li>
                          );
                        } else if (trimmedLine) {
                          return <p key={lineIndex} className="mb-2 leading-relaxed text-sm">{trimmedLine}</p>;
                        }
                        return null;
                      })}
                    </ul>
                  );
                }

                return (
                  <p key={blockIndex} className="mb-3 leading-relaxed text-sm">
                    {block}
                  </p>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}

