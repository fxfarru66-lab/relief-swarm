/**
 * Plain text for free-form user input: drops `<script>`/`<style>` blocks with their
 * contents, any other HTML tags, and ASCII control characters, then collapses runs
 * of spaces. Applied inside zod schemas so stored text can never carry markup.
 */
export function sanitizeText(value: string) {
  return value
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?[a-z!][^>]*>/gi, '')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
