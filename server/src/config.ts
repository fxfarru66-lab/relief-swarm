import { z } from 'zod';

const origin = z.url({ protocol: /^https?$/ }).refine((value) => new URL(value).origin === value, {
  message: 'Expected an HTTP(S) origin without a path',
});

const environment = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  ALLOWED_ORIGIN: origin.optional(),
  GEMINI_API_KEY: z.string().optional(),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  GCP_PROJECT_ID: z.string().optional(),
  K_SERVICE: z.string().optional(),
});

export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  return environment.parse(env);
}
