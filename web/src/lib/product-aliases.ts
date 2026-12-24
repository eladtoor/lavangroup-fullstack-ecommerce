// Names people actually type when they look for a product (from Search Console), and the
// manufacturer shown on its package. Used in the page title and description, on the page
// itself, in structured data, in the Google feed and in the site search.
// Add only names that really refer to that product.

export type ProductAlias = { brand?: string; aka: string[] };

const ALIASES: Record<string, ProductAlias> = {
  // הרבצה צמנטית 982
  '670463ee7e9f9f8a73556f25': { brand: 'טמבור', aka: ['הרבצה צמנטית טמבור 982', 'TAMPLAST 982'] },
  // טיט לריצוף 672 MC1 אפור
  '670463ee7e9f9f8a73556f40': { brand: 'טמבור', aka: ['ריצופית 672', 'טיט לריצוף טמבור 672', 'TAMCRETE 672'] },
  // טיט פרימיום לריצוף 673 MC2
  '670463ee7e9f9f8a73556f2b': { brand: 'טמבור', aka: ['טיט לריצוף טמבור 673', 'TAMCRETE 673'] },
  // דבק ללוחות גבס 860
  '670463ee7e9f9f8a73556f31': { brand: 'טמבור', aka: ['דבק גבס טמבור 860', 'דבק להדבקת לוחות גבס', 'TAMBOND 860'] },
  // דבק לאריחים 834 C2TES1
  '670463ee7e9f9f8a735570b9': { brand: 'טמבור', aka: ['דבק טמבור 834', 'TAMBOND 834'] },
  // דבק לאריחים 831 C2TES1
  '670463ee7e9f9f8a73556f2a': { brand: 'טמבור', aka: ['דבק טמבור 831', 'TAMBOND 831'] },
  // שליכט בגר פנים/ חוץ 588
  '670463ee7e9f9f8a73556f38': { brand: 'טמבור', aka: ['בגר 588 טמבור', 'שליכט בגר חוץ טמבור', 'TAMFILL 588'] },
  // טיח פולימרי רב תכליתי 980
  '670463ee7e9f9f8a73556fbf': { brand: 'טמבור', aka: ['טיח טמבור 980', 'TAMPLAST 980'] },
  // טיח מיישר לסביבה ימית ותשתית לאריחים 938
  '670463ee7e9f9f8a73556f29': { brand: 'טמבור', aka: ['טיח טמבור 938', 'TAMPLAST 938'] },
  // טיח גבס לממ"ד 911
  '670463ee7e9f9f8a73556f24': { brand: 'טמבור', aka: ['טיח ממ״ד טמבור 911', 'TAMPLAST 911'] },
  // טיח צמנטי דוחה מים 914
  '670463ee7e9f9f8a73556f28': { brand: 'טמבור', aka: ['טיח טמבור 914', 'טיח עמיד ללחות', 'TAMPLAST 914'] },
  // טיח צמנטי רב תכליתי 984
  '670463ee7e9f9f8a73556f27': { brand: 'טמבור', aka: ['טיח צמנטי טמבור 984', 'TAMPLAST 984'] },
  // איטום אלסטי חד-רכיבי 700
  '670463ee7e9f9f8a73557153': { brand: 'טמבור', aka: ['טמסיל 700', 'TAMSEAL 700'] },
  // איטום חד-רכיבי 790
  '670463ee7e9f9f8a73557152': { brand: 'טמבור', aka: ['טמסיל 790', 'TAMSEAL 790'] },
  // שליכט אקרילי צבעוני TM10 חלק
  '670463ee7e9f9f8a73556f15': { brand: 'טמבור', aka: ['שליכט צבעוני טמבור', 'שליכט אקרילי TM10'] },
  // שליכט אקרילי צבעוני TM40 עדין
  '68026d637acc5b9a60baabe1': { brand: 'טמבור', aka: ['שליכט צבעוני טמבור', 'שליכט אקרילי TM40'] },
  // טיח תרמי 200
  '670463ee7e9f9f8a73557008': { brand: 'טמבור', aka: ['טיח תרמי טמבור 200'] },
  // פרופיל F47
  '670463ee7e9f9f8a7355712f': { aka: ['ניצב F47', 'פרופיל F47 לתקרת גבס'] },
  // פרופיל אומגה (מסלול/ניצב) לחיפויי גבס
  '670463ee7e9f9f8a73556f80': { aka: ['אומגה לגבס'] },
};

export const productAlias = (id: unknown): ProductAlias | undefined => ALIASES[String(id)];

/** The product name with its manufacturer, when the name doesn't already say it. */
export function brandedName(product: { _id?: unknown; שם?: unknown }): string {
  const name = String(product.שם ?? '').trim();
  const brand = productAlias(product._id)?.brand;
  return brand && !name.includes(brand) ? `${name} ${brand}` : name;
}

/** True when the search text is part of one of the product's other names. */
export function matchesAlias(id: unknown, query: string): boolean {
  const q = query.trim().toLowerCase();
  const alias = productAlias(id);
  if (!q || !alias) return false;
  return [alias.brand ?? '', ...alias.aka].some((name) => name.toLowerCase().includes(q));
}
