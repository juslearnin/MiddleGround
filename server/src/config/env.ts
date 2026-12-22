import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

// Load local server/.env first if present, then fall back to root .env.
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), "../.env") });

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CLIENT_ORIGIN: z.string().trim().default("http://localhost:3000"),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-2.5-flash"),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(2000).max(45000).default(15000),
  AI_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(120).default(15),
  NOMINATIM_BASE_URL: z.string().trim().url().default("https://nominatim.openstreetmap.org"),
  NOMINATIM_USER_AGENT: z.string().trim().min(5).default("MiddleGround/0.1 (local-development)"),
  OVERPASS_BASE_URL: z.string().trim().url().default("https://overpass-api.de/api/interpreter"),
  OSRM_BASE_URL: z.string().trim().url().default("https://router.project-osrm.org"),
  GEO_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(10000),
  GUEST_SESSION_TTL_HOURS: z.coerce.number().finite().min(1).max(72).default(12),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}

const parseOrigins = (raw: string): string[] =>
  raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

export const env = {
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  clientOrigins: parseOrigins(parsed.data.CLIENT_ORIGIN),
  geminiApiKey: parsed.data.GEMINI_API_KEY || undefined,
  geminiModel: parsed.data.GEMINI_MODEL,
  aiRequestTimeoutMs: parsed.data.AI_REQUEST_TIMEOUT_MS,
  aiRateLimitPerMinute: parsed.data.AI_RATE_LIMIT_PER_MINUTE,
  nominatimBaseUrl: parsed.data.NOMINATIM_BASE_URL.replace(/\/+$/, ""),
  nominatimUserAgent: parsed.data.NOMINATIM_USER_AGENT,
  overpassBaseUrl: parsed.data.OVERPASS_BASE_URL,
  osrmBaseUrl: parsed.data.OSRM_BASE_URL.replace(/\/+$/, ""),
  geoRequestTimeoutMs: parsed.data.GEO_REQUEST_TIMEOUT_MS,
  guestSessionTtlMs: Math.round(parsed.data.GUEST_SESSION_TTL_HOURS * 60 * 60 * 1000),
  isProduction: parsed.data.NODE_ENV === "production",
} as const;
