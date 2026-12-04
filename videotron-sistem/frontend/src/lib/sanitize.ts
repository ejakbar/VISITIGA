import DOMPurify from "isomorphic-dompurify";

/**
 * Sanitasi konten teks/HTML dinamis (CMS & ServiceOrder.issueDescription)
 * menggunakan DOMPurify sebelum dirender di browser untuk mencegah XSS.
 */
export function sanitizeDynamicText(input: string | null | undefined): string {
  if (!input) return "";
  return DOMPurify.sanitize(input, {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
  });
}

export function sanitizeDynamicHtml(input: string | null | undefined): string {
  if (!input) return "";
  return DOMPurify.sanitize(input, {
    USE_PROFILES: { html: true },
  });
}
