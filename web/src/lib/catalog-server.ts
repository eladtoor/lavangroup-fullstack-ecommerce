// Catalog data fetched on the server, so that search engines receive it in the HTML.
// Every function returns a harmless fallback on failure: the API may be unavailable during a build.

import { CATEGORY_TEXTS, type CategoryText } from '@/content/category-texts';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

async function getJson(path: string, revalidate: number): Promise<any | null> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      next: { revalidate },
      signal: AbortSignal.timeout(10000),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/** Category tree (names and images only). Empty array when unavailable. */
export async function getNavCategories(): Promise<any[]> {
  const data = await getJson('/api/categories/nav', 300);
  return Array.isArray(data) ? data : [];
}

/** Products of a category or subcategory. null means "could not load", [] means "no products". */
export async function getCategoryProducts(categoryName: string, subcategoryName?: string): Promise<any[] | null> {
  const sub = subcategoryName ? `/${encodeURIComponent(subcategoryName)}` : '';
  const data = await getJson(`/api/products/category/${encodeURIComponent(categoryName)}${sub}`, 300);
  return Array.isArray(data) ? data : null;
}

/** Category text: the one saved in the admin panel, otherwise the built-in fallback. */
export async function getCategoryText(name: string): Promise<CategoryText | null> {
  const saved = await getJson(`/api/category-seo-text/${encodeURIComponent(name)}`, 3600);
  return saved ?? CATEGORY_TEXTS[name] ?? null;
}
