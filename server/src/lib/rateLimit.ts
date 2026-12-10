import { rateLimit } from 'express-rate-limit';

/**
 * A per-client limiter with the API's shared settings: standard `RateLimit` headers and a JSON
 * 429 body. Each call keeps its own counters, so routes can have different budgets.
 */
export function makeLimiter(limit: number, windowMs = 60_000) {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too Many Requests' },
  });
}
