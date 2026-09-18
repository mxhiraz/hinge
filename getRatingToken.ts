/**
 * Look up a profile's rating token (from CSV files, then the live feed) along
 * with its account + content data, print a summary, and save everything to a
 * `rating_token_<id>.txt` file.
 *
 * Usage:
 *   bun run getRatingToken.ts <subjectId>
 */

import { writeFileSync } from "fs";
import { join } from "path";
import { hingeClient } from "./hingeApi";
import { indexById, firstValue } from "./lib/normalize";
import { HR } from "./lib/logger";
import {
  fetchRatingTokenFromFeed,
  fetchViewToken,
  findRatingTokenInCsv,
} from "./lib/ratingToken";
import type { FeedResponse } from "./types";

type TokenResult = {
  ratingToken?: string;
  hcmRunId?: string;
  likeSent?: boolean;
  feedData?: FeedResponse;
};

function formatData(
  subjectId: string,
  accountData: any,
  contentData: any,
  token: TokenResult
): string {
  const lines: string[] = [];
  const section = (title: string, body: string) =>
    lines.push(title, "-".repeat(80), body, "");

  lines.push("", HR, "RATING TOKEN DATA", HR, "");
  section("SUBJECT ID:", subjectId);
  section(
    "RATING TOKEN INFORMATION:",
    [
      `Rating Token: ${token.ratingToken || "NOT FOUND"}`,
      `HCM Run ID: ${token.hcmRunId || "NOT FOUND"}`,
      token.likeSent !== undefined
        ? `Like Sent: ${token.likeSent ? "YES ✅" : "NO ❌"}`
        : "",
    ]
      .filter(Boolean)
      .join("\n")
  );
  section(
    "ACCOUNT DATA (from /user/v3/public):",
    accountData ? JSON.stringify(accountData, null, 2) : "NOT AVAILABLE"
  );
  section(
    "CONTENT DATA (from /content/v2/public):",
    contentData ? JSON.stringify(contentData, null, 2) : "NOT AVAILABLE"
  );
  section(
    "FEED DATA (from /rec/v2):",
    token.feedData ? JSON.stringify(token.feedData, null, 2) : "NOT AVAILABLE"
  );
  lines.push(HR, "");

  return lines.join("\n");
}

async function getRatingToken(subjectId: string): Promise<void> {
  console.log(`\n🔄 Fetching data for subject ID: ${subjectId}...`);

  // Lookups need the feed's viewToken, else the API answers 412.
  const viewToken = await fetchViewToken();
  const accounts = viewToken
    ? indexById(await hingeClient.getAccounts([subjectId], viewToken))
    : {};
  const content = viewToken
    ? indexById(await hingeClient.getAccountContent([subjectId], viewToken))
    : {};
  const accountData = accounts[subjectId] ?? firstValue(accounts);
  const contentData = content[subjectId] ?? firstValue(content);

  if (!viewToken) console.log("⚠️  No viewToken from feed — skipping profile lookup");

  console.log(accountData ? "✅ Got account data" : "❌ No account data");
  console.log(contentData ? "✅ Got content data" : "❌ No content data");

  // Prefer a token from CSV (no API call); fall back to the live feed.
  let token: TokenResult = {};
  const fromCsv = findRatingTokenInCsv(subjectId);
  if (fromCsv?.ratingToken) {
    console.log(`✅ Found rating token in CSV: ${fromCsv.csvFile}`);
    token = { ratingToken: fromCsv.ratingToken, likeSent: fromCsv.likeSent };
  } else {
    console.log("🔍 Not in CSV, fetching from feed API...");
    const fromFeed = await fetchRatingTokenFromFeed(subjectId);
    if (fromFeed) {
      token = {
        ratingToken: fromFeed.ratingToken,
        hcmRunId: fromFeed.hcmRunId,
        feedData: fromFeed.feedData,
      };
    }
    console.log(
      token.ratingToken ? "✅ Found rating token in feed" : "⚠️  Rating token not found"
    );
  }

  const text = formatData(subjectId, accountData, contentData, token);
  const filePath = join(process.cwd(), `rating_token_${subjectId}.txt`);
  writeFileSync(filePath, text, "utf-8");

  console.log(`\n📄 All data written to: ${filePath}`);
  console.log(text);
}

const subjectId = process.argv[2];

if (!subjectId) {
  console.error("Usage: bun run getRatingToken.ts <subjectId>");
  console.error('Example: bun run getRatingToken.ts "3809368442335659423"');
  process.exit(1);
}

getRatingToken(subjectId)
  .then(() => {
    console.log("\n✨ Done!");
    process.exit(0);
  })
  .catch((error: any) => {
    console.error(`\n❌ Fatal error: ${error.message || error}`);
    if (error.stack) console.error(error.stack);
    process.exit(1);
  });
