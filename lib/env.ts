/**
 * Small helpers for reading typed values from environment variables.
 *
 * These replace the previous `parseInt(process.env.X, DEFAULT)` pattern, where
 * the second argument was mistakenly used as a fallback but is actually the
 * radix — passing e.g. 3100 as the radix always produced NaN.
 */

export function envStr(key: string, fallback = ""): string {
  const value = process.env[key];
  return value === undefined || value === "" ? fallback : value;
}

export function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${key}. ` +
        `Copy .env.example to .env and fill it in.`
    );
  }
  return value;
}

export function envInt(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === "") return fallback;
  const parsed = parseInt(raw, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

export function envFloat(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === "") return fallback;
  const parsed = parseFloat(raw);
  return Number.isNaN(parsed) ? fallback : parsed;
}

export function envList(key: string, fallback: string[] = []): string[] {
  const raw = process.env[key];
  if (raw === undefined || raw === "") return fallback;
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}
