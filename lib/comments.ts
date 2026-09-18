/**
 * Comment pool for simple mode, loaded from `comments.json`.
 *
 * Picking uniformly at random from a short array repeats heavily: with 7
 * options, a duplicate shows up within the first few sends and the same string
 * lands on thousands of profiles. This shuffles the whole pool and walks it,
 * reshuffling only once exhausted — so every comment is used once before any
 * is used twice.
 */

import { readFileSync } from "fs";
import { join } from "path";

const COMMENTS_FILE = "comments.json";

/** Shipped fallback, used only if comments.json is missing or unreadable. */
const BUILT_IN = ["love your vibe", "cute", "you seem fun", "great smile"];

function loadComments(): string[] {
  for (const dir of [process.cwd(), join(import.meta.dir, "..")]) {
    try {
      const raw = readFileSync(join(dir, COMMENTS_FILE), "utf-8");
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : parsed?.comments;
      const clean = (Array.isArray(list) ? list : [])
        .filter((c: unknown): c is string => typeof c === "string")
        .map((c) => c.trim())
        .filter((c) => c.length > 0);
      if (clean.length > 0) return clean;
    } catch {
      continue; // missing here — try the next location
    }
  }
  console.warn(`⚠️  Could not read ${COMMENTS_FILE}; using the built-in list.`);
  return BUILT_IN;
}

/** Fisher-Yates, so every ordering is equally likely. */
function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * A picker that walks a shuffled pool, reshuffling when exhausted. Guarantees
 * no repeat until every comment has been used once.
 */
export function createCommentPicker(pool: string[] = loadComments()): {
  next: () => string;
  size: number;
} {
  let deck: string[] = [];

  return {
    size: pool.length,
    next(): string {
      if (deck.length === 0) deck = shuffle(pool);
      return deck.pop()!;
    },
  };
}

// Self-check: bun run lib/comments.ts
// (`import.meta.main` is a Bun API; cast because the repo types are @types/node.)
if ((import.meta as any).main) {
  const pool = ["a", "b", "c", "d"];
  const picker = createCommentPicker(pool);

  // One full cycle uses every comment exactly once.
  const cycle = [picker.next(), picker.next(), picker.next(), picker.next()];
  console.assert(
    [...cycle].sort().join() === "a,b,c,d",
    `cycle repeated or dropped: ${cycle.join()}`
  );

  // It keeps going past exhaustion rather than throwing or returning undefined.
  const second = Array.from({ length: 4 }, () => picker.next());
  console.assert(
    [...second].sort().join() === "a,b,c,d",
    `second cycle wrong: ${second.join()}`
  );

  // Ordering actually varies between cycles (not a fixed rotation).
  const orders = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const p = createCommentPicker(pool);
    orders.add([p.next(), p.next(), p.next(), p.next()].join());
  }
  console.assert(orders.size > 1, "shuffle produced only one ordering");

  // The real file loads and is big enough to be worth having.
  const real = createCommentPicker();
  console.assert(real.size >= 20, `comments.json only has ${real.size} entries`);
  console.assert(typeof real.next() === "string", "real pool yields strings");

  console.log(`comments self-check passed (${real.size} comments loaded)`);
}
