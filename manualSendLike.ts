/**
 * Manual Like Sender with AI comment generation.
 *
 * Sends a like to one profile by subject ID. The rating token is taken from the
 * argument, else looked up in your CSV files, else fetched from the live feed.
 * AI analyzes the profile to generate a comment; the like is sent regardless of
 * the verdict (this is a manual override).
 *
 * Usage:
 *   bun run manualSendLike.ts <subjectId> [ratingToken] [hcmRunId]
 */

import { config } from "./config";
import { hingeClient } from "./hingeApi";
import { AIAnalyzer } from "./aiAnalyzer";
import { sendLike } from "./lib/like";
import { indexById, firstValue } from "./lib/normalize";
import { banner } from "./lib/logger";
import {
  extractBasicAccountFields,
  extractFirstPhotoInfo,
  extractImageAndVideoUrls,
} from "./lib/profile";
import {
  fetchRatingTokenFromFeed,
  fetchViewToken,
  findRatingTokenInCsv,
} from "./lib/ratingToken";

const FALLBACK_COMMENTS = [
  "You know who u look like",
  "love your vibe",
  "you're stunning",
  "so cute",
];

/** Resolve a rating token from CSV, then the live feed. */
async function resolveRatingToken(
  subjectId: string
): Promise<{ ratingToken?: string; hcmRunId?: string }> {
  console.log("🔄 Rating token not provided, searching CSV files...");
  const fromCsv = findRatingTokenInCsv(subjectId);
  if (fromCsv?.ratingToken) {
    console.log(`✅ Found rating token in CSV: ${fromCsv.csvFile}`);
    return { ratingToken: fromCsv.ratingToken };
  }

  console.log("🔍 Not in CSV, fetching from feed API...");
  const fromFeed = await fetchRatingTokenFromFeed(subjectId);
  if (fromFeed?.ratingToken) {
    console.log("✅ Found rating token in feed");
    return { ratingToken: fromFeed.ratingToken, hcmRunId: fromFeed.hcmRunId };
  }

  return {};
}

async function manualSendLike(
  subjectId: string,
  ratingToken?: string,
  hcmRunId?: string
): Promise<void> {
  banner("📋 Manual Like Sender", [`   Subject ID: ${subjectId}`]);

  if (!ratingToken) {
    const resolved = await resolveRatingToken(subjectId);
    ratingToken = resolved.ratingToken;
    hcmRunId = resolved.hcmRunId || hcmRunId;
  }

  if (!ratingToken) {
    console.error(
      "\n❌ Could not find a rating token. The profile must be in your current feed,"
    );
    console.error("   or pass the token: bun run manualSendLike.ts <subjectId> <ratingToken>");
    console.error(`   Tip: bun run getRatingToken.ts "${subjectId}"`);
    return;
  }

  console.log(`\n🔄 Fetching profile data for ${subjectId}...`);
  // Lookups need the feed's viewToken, else the API answers 412.
  const viewToken = await fetchViewToken();
  if (!viewToken) {
    console.error("❌ Could not get a viewToken from the feed. Is your login still valid?");
    return;
  }

  const accounts = indexById(await hingeClient.getAccounts([subjectId], viewToken));
  const content = indexById(
    await hingeClient.getAccountContent([subjectId], viewToken)
  );
  const accountData = accounts[subjectId] ?? firstValue(accounts);
  const contentData = content[subjectId] ?? firstValue(content);

  if (!accountData || !contentData) {
    console.error(`❌ Could not find account or content data for ${subjectId}`);
    return;
  }

  const { name, age } = extractBasicAccountFields(accountData);
  console.log(`✅ Found profile: ${name || "Unknown"}, Age: ${age || "?"}`);

  const { imageUrls, videoUrls } = extractImageAndVideoUrls(contentData);
  console.log(`📸 Found ${imageUrls.length} images, ${videoUrls.length} videos`);
  if (imageUrls.length === 0) {
    console.error("❌ No images found for this profile. Cannot analyze.");
    return;
  }

  const keys = config.gemini.apiKeys;
  if (keys.length === 0) {
    console.error("❌ No Gemini API key configured. Set GEMINI_API_KEYS in your .env file.");
    return;
  }

  console.log(`\n🤖 Analyzing ${imageUrls.length} image(s) with AI...`);
  const analyzer = new AIAnalyzer(keys[0]);
  const analysis = await analyzer.analyzeProfile(imageUrls, {
    subjectId,
    ...accountData,
    content: contentData,
  });

  console.log(
    `   date_eligible=${analysis.date_eligible} looks_cute=${analysis.looks_cute} — ${analysis.reason}`
  );

  const comment =
    analysis.suggested_comment?.trim() ||
    FALLBACK_COMMENTS[Math.floor(Math.random() * FALLBACK_COMMENTS.length)];
  const commentSource = analysis.suggested_comment?.trim() ? "AI Generated" : "Fallback";

  if (!analysis.date_eligible || !analysis.looks_cute) {
    console.log("\n⚠️  Profile does not meet AI criteria — sending anyway (manual override).");
  }

  const photoInfo = extractFirstPhotoInfo(contentData);
  if (!photoInfo?.url || !photoInfo.cdnId) {
    console.error("❌ Could not extract a usable photo (missing url or cdnId).");
    return;
  }

  banner("💌 SENDING LIKE", [
    `   Profile: ${name || "Unknown"} (Age: ${age || "?"})`,
    `   Comment: "${comment}" (${commentSource})`,
    `   Rating Token: ${ratingToken.substring(0, 30)}...`,
  ]);

  const success = await sendLike({
    subjectId,
    photo: photoInfo,
    comment,
    ratingToken,
    hcmRunId,
  });

  banner(success ? "✅ LIKE SENT" : "❌ LIKE FAILED", [
    `   Profile: ${name || "Unknown"} (Age: ${age || "?"})`,
    `   Comment: "${comment}"`,
  ]);
}

const [subjectId, ratingToken, hcmRunId] = process.argv.slice(2);

if (!subjectId) {
  console.log(`
Usage: bun run manualSendLike.ts <subjectId> [ratingToken] [hcmRunId]

  subjectId    Hinge profile subject ID (required)
  ratingToken  Optional. If omitted, looked up in CSV files, then the live feed.
  hcmRunId     Optional. If omitted, fetched from the feed when possible.

Examples:
  bun run manualSendLike.ts "123456789"
  bun run manualSendLike.ts "123456789" "token123" "runId456"
`);
  process.exit(1);
}

manualSendLike(subjectId, ratingToken, hcmRunId)
  .then(() => {
    console.log("\n✨ Done!");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n❌ Fatal error:", error);
    process.exit(1);
  });
