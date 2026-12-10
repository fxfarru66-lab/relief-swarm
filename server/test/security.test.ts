import { expect, it } from 'vitest';
import { redactDto, redactSecrets } from '../src/security/redactor.js';
import { sanitizeText } from '../src/security/sanitize.js';

it.each([
  ['<script>alert(1)</script>Clinic', 'Clinic'],
  ['<img src=x onerror=alert(1)>Shelter <b>B</b>', 'Shelter B'],
  ['Ward\u0000 3\u0007 needs\n\nwater', 'Ward 3 needs water'],
  ['<STYLE>body{}</STYLE>  ok  ', 'ok'],
  ['2 < 3 people', '2 < 3 people'],
])('sanitizeText strips markup and control characters (%j)', (input, expected) => {
  expect(sanitizeText(input)).toBe(expected);
});

it('redacts API keys and bearer tokens from free text', () => {
  const message =
    'GET https://x.googleapis.com/v1?key=AIzaSyA-1234567890abcdefghijk failed; Bearer abc.def';
  const clean = redactSecrets(message);
  expect(clean).not.toMatch(/AIza|abc\.def/);
  expect(clean).toContain('key=[redacted]');
  expect(clean).toContain('Bearer [redacted]');
});

it('redacts the newer AQ.-style Google API keys too', () => {
  expect(redactSecrets('bad key AQ.Ab12cd34ef56gh78ij90kl12mn')).toBe('bad key [redacted]');
});

it('drops sensitive fields from DTOs at any depth', () => {
  const dto = {
    gemini: 'live',
    apiKey: 'AIzaSyA-1234567890abcdefghijk',
    nested: [{ token: 't', label: 'see key=abc', clientSecret: 's' }],
  };
  expect(redactDto(dto)).toEqual({
    gemini: 'live',
    nested: [{ label: 'see key=[redacted]' }],
  });
});
