import { defineConfig } from 'vitest/config';

// Tests must never reach Gemini or Google APIs: blank any real credentials from the developer's shell.
export default defineConfig({
  test: {
    env: {
      GEMINI_API_KEY: '',
      GOOGLE_API_KEY: '',
      GOOGLE_MAPS_API_KEY: '',
      GOOGLE_GENAI_USE_VERTEXAI: 'false',
      STORE: 'memory',
      WEATHER_MODE: 'sim',
    },
  },
});
