const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—' };

/**
 * Strip HTML tags from a string.
 * Must give the same result on the server and in the browser: product cards are rendered on both,
 * and any difference breaks hydration of the whole page.
 */
export const stripHtml = (html: string): string => {
  if (!html) return '';

  return html
    .replace(/\r\n?/g, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
      if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? match;
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return n <= 0x10ffff ? String.fromCodePoint(n) : match;
    });
};

/**
 * Truncate text to a specified length and add ellipsis
 */
export const truncateText = (text: string, maxLength: number): string => {
  if (!text) return '';

  const cleanText = stripHtml(text);

  if (cleanText.length <= maxLength) {
    return cleanText;
  }

  return cleanText.substring(0, maxLength).trim() + '...';
};

/**
 * Clean and truncate description for product cards
 */
export const cleanDescription = (description: string | undefined, maxLength: number = 80): string => {
  if (!description) return '';
  return truncateText(description, maxLength);
};
