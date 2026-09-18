/**
 * Shared CLI argument parsing for the runners.
 *
 *   bun run <script> [targetLikes] [delay] [concurrency]
 *   bun run simpleSendLikes.ts 5000 15-20s
 *
 * Anything omitted falls back to `.env` / config.
 */

import { config } from "../config";

/**
 * Never send faster than this, whatever the user asks for. A dating app's
 * private API is the wrong place to discover where the rate limit is, and a
 * banned account can't be un-banned by editing a flag.
 */
export const MIN_DELAY_FLOOR_MS = 10_000;

export type DelayRange = { minMs: number; maxMs: number };

/**
 * Parse one duration into milliseconds.
 * Accepts `30s`, `500ms`, `2m`, `1.5s`, or a bare number (read as seconds).
 * Returns null if the input isn't a duration.
 */
export function parseDuration(input: string): number | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(ms|s|m)?\s*$/i.exec(input);
  if (!match) return null;

  const value = parseFloat(match[1]);
  if (!Number.isFinite(value)) return null;

  switch ((match[2] || "s").toLowerCase()) {
    case "ms":
      return Math.round(value);
    case "m":
      return Math.round(value * 60_000);
    default:
      return Math.round(value * 1000);
  }
}

/**
 * Parse a delay spec into an explicit min..max window.
 *
 *   "15-20s"  → 15s .. 20s      (range, used as given)
 *   "15s-20s" → 15s .. 20s
 *   "30s"     → 25.5s .. 34.5s  (single value, ±15% so it isn't metronomic)
 *   "30"      → same, bare numbers are seconds
 *
 * The result is always clamped to MIN_DELAY_FLOOR_MS.
 */
export function parseDelayRange(input: string): DelayRange | null {
  const range = /^\s*(.+?)\s*-\s*(.+?)\s*$/.exec(input);

  let minMs: number;
  let maxMs: number;

  if (range) {
    // "15-20s": the unit may only be on the second half, so borrow it.
    const leftRaw = range[1];
    const rightRaw = range[2];
    const unit = /[a-z]+\s*$/i.exec(rightRaw)?.[0]?.trim() ?? "";
    const left = parseDuration(/[a-z]/i.test(leftRaw) ? leftRaw : leftRaw + unit);
    const right = parseDuration(rightRaw);
    if (left === null || right === null) return null;
    minMs = Math.min(left, right);
    maxMs = Math.max(left, right);
  } else {
    const single = parseDuration(input);
    if (single === null) return null;
    const spread = single * 0.15;
    minMs = Math.round(single - spread);
    maxMs = Math.round(single + spread);
  }

  if (minMs < 0) return null;
  return {
    minMs: Math.max(minMs, MIN_DELAY_FLOOR_MS),
    maxMs: Math.max(maxMs, MIN_DELAY_FLOOR_MS),
  };
}

export type RunArgs = {
  targetLikes: number;
  delay: DelayRange;
  concurrency: number;
};

/**
 * Parse `[targetLikes] [delay] [concurrency]` off the end of argv.
 * Throws with a usage message on bad input rather than silently defaulting,
 * so a typo'd delay can't quietly turn into a burst.
 */
export function parseRunArgs(argv: string[], script: string): RunArgs {
  const [rawTarget, rawDelay, rawConcurrency] = argv;
  const usage =
    `Usage: bun run ${script} [targetLikes] [delay] [concurrency]\n` +
    `Example: bun run ${script} 5000 15-20s\n` +
    `  delay accepts a range ("15-20s") or a single value ("30s", applied ±15%).\n` +
    `  Minimum is ${MIN_DELAY_FLOOR_MS / 1000}s however it is written.`;

  let targetLikes = config.automation.targetTotalLikes;
  if (rawTarget !== undefined) {
    targetLikes = parseInt(rawTarget, 10);
    if (Number.isNaN(targetLikes) || targetLikes <= 0) {
      throw new Error(`Invalid targetLikes "${rawTarget}".\n${usage}`);
    }
  }

  const delaySpec = rawDelay ?? config.automation.likeDelay;
  const delay = parseDelayRange(delaySpec);
  if (delay === null) {
    throw new Error(`Invalid delay "${delaySpec}".\n${usage}`);
  }

  let concurrency = config.automation.likeConcurrency;
  if (rawConcurrency !== undefined) {
    concurrency = parseInt(rawConcurrency, 10);
    if (Number.isNaN(concurrency) || concurrency <= 0) {
      throw new Error(`Invalid concurrency "${rawConcurrency}".\n${usage}`);
    }
  }

  return { targetLikes, delay, concurrency };
}

/** Human summary of the pacing, for the startup banner. */
export function describeDelay(delay: DelayRange): string {
  return `${(delay.minMs / 1000).toFixed(1)}-${(delay.maxMs / 1000).toFixed(1)}s`;
}

/** Rough wall-clock estimate, for the startup banner. */
export function estimateRuntime(args: RunArgs): string {
  const avgMs = (args.delay.minMs + args.delay.maxMs) / 2;
  const seconds = (args.targetLikes / args.concurrency) * (avgMs / 1000);
  if (seconds < 90) return `~${Math.round(seconds)}s`;
  if (seconds < 5400) return `~${Math.round(seconds / 60)}m`;
  return `~${(seconds / 3600).toFixed(1)}h`;
}

// Self-check: bun run lib/cli.ts
// (`import.meta.main` is a Bun API; cast because the repo types are @types/node.)
if ((import.meta as any).main) {
  console.assert(parseDuration("30s") === 30_000, "30s");
  console.assert(parseDuration("500ms") === 500, "500ms");
  console.assert(parseDuration("2m") === 120_000, "2m");
  console.assert(parseDuration("1.5s") === 1500, "1.5s");
  console.assert(parseDuration("30") === 30_000, "bare number is seconds");
  console.assert(parseDuration("abc") === null, "garbage rejected");
  console.assert(parseDuration("30x") === null, "unknown unit rejected");

  // Ranges, with the unit on either or both halves.
  const a = parseDelayRange("15-20s")!;
  console.assert(a.minMs === 15_000 && a.maxMs === 20_000, `15-20s → ${JSON.stringify(a)}`);
  const b = parseDelayRange("15s-20s")!;
  console.assert(b.minMs === 15_000 && b.maxMs === 20_000, `15s-20s → ${JSON.stringify(b)}`);
  // Reversed order still yields min < max.
  const c = parseDelayRange("20-15s")!;
  console.assert(c.minMs === 15_000 && c.maxMs === 20_000, `20-15s → ${JSON.stringify(c)}`);

  // Single value becomes a ±15% window.
  const d = parseDelayRange("30s")!;
  console.assert(d.minMs === 25_500 && d.maxMs === 34_500, `30s → ${JSON.stringify(d)}`);

  // The floor is enforced no matter how the delay is written.
  console.assert(parseDelayRange("1s")!.minMs === MIN_DELAY_FLOOR_MS, "1s clamped");
  console.assert(parseDelayRange("2-5s")!.minMs === MIN_DELAY_FLOOR_MS, "2-5s clamped");
  console.assert(parseDelayRange("500ms")!.maxMs === MIN_DELAY_FLOOR_MS, "500ms clamped");
  console.assert(parseDelayRange("0")!.minMs === MIN_DELAY_FLOOR_MS, "zero clamped");
  console.assert(parseDelayRange("garbage") === null, "garbage range rejected");

  const args = parseRunArgs(["5000", "15-20s", "1"], "simpleSendLikes.ts");
  console.assert(args.targetLikes === 5000, "target parsed");
  console.assert(args.delay.minMs === 15_000, "range min parsed");
  console.assert(args.delay.maxMs === 20_000, "range max parsed");
  console.assert(args.concurrency === 1, "concurrency parsed");
  // 5000 likes * avg 17.5s ≈ 24.3h
  console.assert(
    estimateRuntime(args) === "~24.3h",
    `estimate wrong: ${estimateRuntime(args)}`
  );

  let threw = false;
  try {
    parseRunArgs(["5000", "banana"], "x.ts");
  } catch {
    threw = true;
  }
  console.assert(threw, "bad delay throws instead of defaulting");

  console.log("cli self-check passed");
}
