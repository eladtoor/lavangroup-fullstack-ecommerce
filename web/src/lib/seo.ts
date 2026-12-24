// SEO helpers shared by server components.

/**
 * The root layout appends "| Lavangroup" to every title. Titles that already carry the brand
 * (for example the ones saved in the admin panel) must opt out, or the brand appears twice.
 */
export function brandTitle(title: string): string | { absolute: string } {
  return /lavangroup|לבן גרופ/i.test(title) ? { absolute: title } : title;
}
