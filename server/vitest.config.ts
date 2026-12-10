import { defineConfig } from 'vitest/config';

// Tests must never reach Gemini or Google APIs: blank any real credentials from the developer's shell.
export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcov'],
      include: ['src/**'],
      thresholds: { lines: 94, statements: 93, functions: 92, branches: 85 },
    },
    env: {
      GEMINI_API_KEY: '',
      GOOGLE_API_KEY: '',
      GOOGLE_MAPS_API_KEY: '',
      GOOGLE_GENAI_USE_VERTEXAI: 'false',
      STORE: 'memory',
      WEATHER_MODE: 'sim',
      LOG_LEVEL: 'silent',
    },
  },
});
