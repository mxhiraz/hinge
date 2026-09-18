/** Bounded-concurrency task runner with a jittered pause between items. */

export const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** A delay function drawing uniformly from [minMs, maxMs]. */
export function jitterBetween(minMs: number, maxMs: number): () => number {
  const lo = Math.min(minMs, maxMs);
  const hi = Math.max(minMs, maxMs);
  return () => lo + Math.random() * (hi - lo);
}

/**
 * Run `task` over `items` with at most `limit` running at once. Each worker
 * sleeps `delayMs()` after finishing an item.
 *
 * Workers are started staggered rather than all at once. Without that, N
 * workers fire simultaneously, all sleep the same window, then fire
 * simultaneously again — bursts of N requests separated by silence, which is
 * the opposite of what the delay is for. Staggering spreads the first round
 * across one delay window so sends stay evenly spaced from then on.
 */
export async function pool<T>(
  items: T[],
  limit: number,
  task: (item: T, index: number) => Promise<void>,
  delayMs: () => number
): Promise<void> {
  let cursor = 0;
  const workers = Math.max(1, Math.min(limit, items.length));

  const worker = async (slot: number): Promise<void> => {
    // Spread worker start times across roughly one delay window.
    if (slot > 0) await sleep((delayMs() / workers) * slot);

    while (cursor < items.length) {
      const index = cursor++;
      await task(items[index], index);
      // Only pause if there is still work left for this worker to pick up.
      if (cursor < items.length) await sleep(delayMs());
    }
  };

  await Promise.all(Array.from({ length: workers }, (_, i) => worker(i)));
}

// Self-check: bun run lib/pool.ts
// (`import.meta.main` is a Bun API; cast because the repo types are @types/node.)
if ((import.meta as any).main) {
  const run = async () => {
    const noDelay = () => 0;

    // Every item is processed exactly once.
    const seen: number[] = [];
    await pool([0, 1, 2, 3, 4, 5, 6], 3, async (n) => {
      seen.push(n);
    }, noDelay);
    console.assert(seen.length === 7, "every item runs once");
    console.assert(
      [...seen].sort((a, b) => a - b).join() === "0,1,2,3,4,5,6",
      "no item dropped or duplicated"
    );

    // Concurrency never exceeds the limit, but tasks do overlap.
    let inFlight = 0;
    let peak = 0;
    await pool(Array.from({ length: 20 }, (_, i) => i), 4, async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await sleep(5);
      inFlight--;
    }, noDelay);
    console.assert(peak <= 4, `peak concurrency ${peak} exceeded limit 4`);
    console.assert(peak > 1, "tasks did not actually overlap");

    // Empty input is a no-op, not a hang.
    await pool([], 3, async () => {}, noDelay);

    // Jitter stays inside the requested window and actually varies.
    const delay = jitterBetween(15_000, 20_000);
    const samples = Array.from({ length: 500 }, delay);
    console.assert(
      samples.every((s) => s >= 15_000 && s <= 20_000),
      "jitter outside [min,max]"
    );
    console.assert(new Set(samples).size > 1, "jitter is not varying");
    console.assert(jitterBetween(5, 5)() === 5, "equal bounds are exact");

    // The anti-burst property: with 3 workers, sends must NOT all land at once.
    const sendTimes: number[] = [];
    const started = Date.now();
    await pool(
      Array.from({ length: 6 }, (_, i) => i),
      3,
      async () => {
        sendTimes.push(Date.now() - started);
      },
      () => 60
    );
    const firstThree = sendTimes.slice(0, 3).sort((a, b) => a - b);
    const spread = firstThree[2] - firstThree[0];
    console.assert(
      spread >= 20,
      `first 3 sends burst together (spread ${spread}ms) — staggering broken`
    );

    console.log(
      `pool self-check passed (peak ${peak}, first-3 stagger ${spread}ms)`
    );
  };
  run();
}
