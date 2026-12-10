import { z } from 'zod';

const origin = z.url({ protocol: /^https?$/ }).refine((value) => new URL(value).origin === value, {
  message: 'Expected an HTTP(S) origin without a path',
});

const environment = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  ALLOWED_ORIGIN: origin.optional(),
  GEMINI_API_KEY: z.string().optional(),
  // Google retired gemini-2.5-flash for new API users; this is the model it recommends instead.
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  GOOGLE_GENAI_USE_VERTEXAI: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  GOOGLE_CLOUD_PROJECT: z.string().optional(),
  GOOGLE_CLOUD_LOCATION: z.string().min(1).default('us-central1'),
  WEATHER_MODE: z.enum(['sim', 'live']).default('sim'),
  STORE: z.enum(['memory', 'firestore']).default('memory'),
  TICK_MS: z.coerce.number().int().positive().max(2147483647).default(3000),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  GOOGLE_MAPS_BROWSER_KEY: z.string().optional(),
  /** Shared secret trucks send as `X-Telemetry-Key`; when unset the GPS hook is an open demo. */
  TELEMETRY_KEY: z.string().min(16).optional(),
  GCP_PROJECT_ID: z.string().optional(),
  K_SERVICE: z.string().optional(),
});

/** Parse and validate environment variables once, with safe defaults for local runs. */
export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  return environment.parse(env);
}

export type Config = ReturnType<typeof readConfig>;
