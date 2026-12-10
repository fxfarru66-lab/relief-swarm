/** Patterns for credentials that must never reach logs or API responses. */
const SECRET_PATTERNS: [RegExp, string][] = [
  [/AIza[\w-]{20,}/g, '[redacted]'],
  [/\bAQ\.[\w-]{20,}/g, '[redacted]'],
  [/key=[^&\s]+/gi, 'key=[redacted]'],
  [/Bearer\s+[\w.~+/=-]+/gi, 'Bearer [redacted]'],
];

/** Replaces API keys and bearer tokens in free text (error messages, URLs). */
export function redactSecrets(text: string) {
  return SECRET_PATTERNS.reduce((out, [pattern, label]) => out.replace(pattern, label), text);
}

const SENSITIVE_KEY = /key|secret|token|password|credential/i;

/**
 * Deep-copies a JSON-able value without fields whose names look sensitive, and with
 * secrets scrubbed from strings. Use on anything built from config before it is sent.
 */
export function redactDto<T>(value: T): T {
  if (typeof value === 'string') return redactSecrets(value) as T;
  if (Array.isArray(value)) return value.map(redactDto) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([k]) => !SENSITIVE_KEY.test(k))
        .map(([k, v]) => [k, redactDto(v)]),
    ) as T;
  }
  return value;
}
