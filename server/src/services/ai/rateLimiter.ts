import { AppError } from "../../middleware/errorHandler";

export interface RateLimiterOptions {
  maxRequestsPerMinute: number;
  now?: () => number;
}

const WINDOW_MS = 60_000;

/**
 * Simple sliding-window in-memory rate limiter keyed by authenticated session/room.
 */
export function createAiRateLimiter(options: RateLimiterOptions) {
  const maxRequests = Math.max(1, options.maxRequestsPerMinute);
  const now = options.now ?? (() => Date.now());
  const hits = new Map<string, number[]>();

  function consume(key: string): void {
    const current = now();
    const cutoff = current - WINDOW_MS;
    const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      throw new AppError(
        `AI request rate limit exceeded (${maxRequests} requests/minute). Please wait and try again.`,
        429,
        "AI_RATE_LIMITED"
      );
    }

    recent.push(current);
    hits.set(key, recent);
  }

  function reset(): void {
    hits.clear();
  }

  return { consume, reset };
}
