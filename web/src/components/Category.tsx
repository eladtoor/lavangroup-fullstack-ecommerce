'use client';

import React from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { buildCategoryUrl } from '@/lib/category-slugs';

interface Subcategory {
  categoryName: string;
  categoryImage?: string; // Category image from API
  products?: Array<{ תמונות?: string }>; // תמונות is Hebrew for "images"
  subCategories?: Array<{
    subCategoryName: string;
    categoryImage?: string; // Category image from API
    products: Array<{ תמונות?: string }>;
  }>;
}

interface CategoryProps {
  title: string;
  subcategories: Subcategory[] | Record<string, Subcategory>;
}

export default function Category({ title, subcategories }: CategoryProps) {
  const router = useRouter();

  const moveToSubcategory = (subcategoryName: string) => {
    const url = buildCategoryUrl(title, subcategoryName);
    router.push(url);
  };

  const subcategoryArray = Array.isArray(subcategories)
    ? subcategories
    : Object.values(subcategories);

  return (
    <div className="w-full">
      <h2 className="text-2xl md:text-[30px] font-normal text-lavan-navy mb-6 pb-3 border-b border-lavan-line">
        {title}
      </h2>

      <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 md:gap-4">
        {subcategoryArray.length > 0 ? (
          subcategoryArray.map((subcategory, index) => {
            const imageForCategory = (subcategory as any).categoryImage;
            const finalImage = imageForCategory || '/placeholder-product.png';
            
            // Optimize Cloudinary URLs
            const optimizedImage = finalImage && typeof finalImage === 'string' && finalImage.includes('cloudinary.com') && finalImage.includes('/upload/')
              ? finalImage.replace(/\/upload\/([^\/]*\/)?/, '/upload/f_auto,q_auto:eco,w_160,h_160,c_limit/')
              : finalImage;

            return (
              <button
                key={index}
                title={`עבור לקטגוריית ${subcategory.categoryName} - מגוון מוצרים איכותיים`}
                aria-label={`עבור לקטגוריית ${subcategory.categoryName}`}
                className="flex flex-col items-center bg-lavan-sand border border-lavan-line p-3 md:p-4 transition-colors duration-200 hover:border-lavan-gold hover:bg-lavan-sand2"
                onClick={() => moveToSubcategory(subcategory.categoryName)}
              >
                <div className="relative w-16 h-16 md:w-20 md:h-20 rounded-lg overflow-hidden mb-2 aspect-square">
                  <Image
                    src={optimizedImage}
                    alt={`${subcategory.categoryName} - ${title} | לבן גרופ חומרי בניין`}
                    title={subcategory.categoryName}
                    fill
                    priority={index < 6}
                    className="object-cover hover:brightness-110 transition-all duration-300"
                    sizes="(max-width: 768px) 64px, 80px"
                  />
                </div>

                <p className="text-xs md:text-sm font-medium text-lavan-navy text-center line-clamp-2">
                  {subcategory.categoryName}
                </p>
              </button>
            );
          })
        ) : (
          <p className="text-gray-500 text-center col-span-full">אין קטגוריות זמינות</p>
        )}
      </div>
    </div>
  );
}
