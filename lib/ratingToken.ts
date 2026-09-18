/**
 * Looking up a profile's rating token — required to send a like.
 *
 * A token can come from a previously written CSV (fast, no API call) or from
 * the live feed (the profile must currently be in your feed).
 */

import { readFileSync } from "fs";
import { join } from "path";
import { hingeClient } from "../hingeApi";
import type { FeedResponse } from "../types";
import { listCsvFiles, parseCsvLine } from "./csv";

export type CsvRatingToken = {
  ratingToken: string;
  csvFile: string;
  likeSent?: boolean;
};

export type FeedRatingToken = {
  ratingToken?: string;
  hcmRunId?: string;
  feedData?: FeedResponse;
};

const unquote = (value: string) => value.replace(/^"|"$/g, "").trim();

/** Pull the viewToken out of a feed response. */
export function viewTokenOf(feed: FeedResponse | undefined): string | undefined {
  return (feed?.feeds ?? []).find((f) => f.viewToken)?.viewToken;
}

/**
 * Fetch a viewToken from the live feed.
 *
 * /user/v3/public and /content/v2/public reject ids without one (412). The
 * token is issued per feed fetch and scoped to that feed's recommendations, so
 * looking up a subject that is NOT in your current feed may still fail — the
 * one-off scripts accept that, the runners always use a matching pair.
 */
export async function fetchViewToken(): Promise<string | undefined> {
  try {
    return viewTokenOf((await hingeClient.getFeed()) as FeedResponse);
  } catch {
    return undefined;
  }
}

/** Search every CSV in the current directory for a subject's rating token. */
export function findRatingTokenInCsv(subjectId: string): CsvRatingToken | null {
  for (const csvFile of listCsvFiles()) {
    try {
      const lines = readFileSync(join(process.cwd(), csvFile), "utf-8").split("\n");
      if (lines.length < 2) continue; // header + at least one row

      const headers = parseCsvLine(lines[0]).map(unquote);
      const idIdx = headers.indexOf("Subject ID");
      const tokenIdx = headers.indexOf("Rating Token");
      const likeIdx = headers.indexOf("Like Sent");
      if (idIdx === -1 || tokenIdx === -1) continue;

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const row = parseCsvLine(line).map(unquote);
        if (row.length <= Math.max(idIdx, tokenIdx)) continue;

        if (row[idIdx] === subjectId && row[tokenIdx]) {
          const likeSent =
            likeIdx !== -1 && row.length > likeIdx
              ? row[likeIdx].toUpperCase() === "TRUE"
              : undefined;
          return { ratingToken: row[tokenIdx], csvFile, likeSent };
        }
      }
    } catch {
      continue; // unreadable / malformed CSV — skip it
    }
  }
  return null;
}

/**
 * Fetch a subject's rating token from the live feed, trying several feed
 * options. Returns the last feed fetched (in `feedData`) even when the subject
 * is not found, so callers can inspect it.
 */
export async function fetchRatingTokenFromFeed(
  subjectId: string
): Promise<FeedRatingToken | null> {
  const feedOptions = [
    { activeToday: true },
    { activeToday: false },
    { newHere: true },
    { newHere: false },
    {},
  ];

  let lastFeed: FeedResponse | undefined;

  for (const options of feedOptions) {
    try {
      const feed = (await hingeClient.getFeed(options)) as FeedResponse;
      lastFeed = feed;

      for (const feedItem of feed.feeds ?? []) {
        for (const subject of feedItem.subjects ?? []) {
          if (subject.subjectId === subjectId) {
            return {
              ratingToken: subject.ratingToken,
              hcmRunId: subject.hcmRunId ?? feedItem.hcmRunId,
              feedData: feed,
            };
          }
        }
      }
    } catch {
      continue; // try the next feed option
    }
  }

  return lastFeed ? { feedData: lastFeed } : null;
}
