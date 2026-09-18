/**
 * AI Like Sender.
 *
 * Fetches the feed, sends every profile's photos to Gemini, and likes only the
 * ones the AI marks date-eligible and cute — with an AI-generated comment.
 * Loops until the target like count is reached. Rotates through multiple Gemini
 * API keys to dodge rate limits. Every profile (with all its image/video URLs)
 * is logged to CSV.
 *
 * Usage:
 *   bun run index.ts [targetLikes] [delay] [concurrency]
 *   bun run index.ts 500 30s
 *
 * `delay` is the pause between profiles (±15% jitter). AI analysis is still
 * sequential — Gemini rate limits, not Hinge, are the bottleneck here — so
 * `concurrency` is accepted for symmetry but only paces the like sends.
 */

import { appendFileSync, existsSync } from "fs";
import { AIAnalyzer } from "./aiAnalyzer";
import { config } from "./config";
import { hingeClient } from "./hingeApi";
import { sendLike } from "./lib/like";
import { jitterBetween, sleep } from "./lib/pool";
import { describeDelay, parseRunArgs, type RunArgs } from "./lib/cli";
import { indexById } from "./lib/normalize";
import { banner } from "./lib/logger";
import {
  extractBasicAccountFields,
  extractFirstPhotoInfo,
  extractImageAndVideoUrls,
} from "./lib/profile";
import {
  DEFAULT_MAX_IMAGES,
  DEFAULT_MAX_VIDEOS,
  csvRow,
  fileHasHeaders,
  mediaHeaderColumns,
  mediaValueColumns,
} from "./lib/csv";
import type { FeedResponse, ProfileAnalysis } from "./types";

const FIXED_HEADERS = [
  "Subject ID",
  "Name",
  "Age",
  "City",
  "Total Photos",
  "AI date_eligible",
  "AI looks_cute",
  "AI reason",
  "AI suggested_comment",
  "Like Sent",
  "Rating Token",
];

const FALLBACK_COMMENTS = [
  "you're so pretty",
  "love your vibe",
  "you're stunning",
  "so cute",
];

type PlayerRow = {
  subjectId: string;
  account: any;
  imageUrls: string[];
  videoUrls: string[];
  analysis: ProfileAnalysis | null;
  likeSent: boolean;
  ratingToken?: string;
};

function appendPlayer(csvFile: string, row: PlayerRow, writeHeader: boolean): void {
  if (writeHeader) {
    const header = csvRow([
      ...FIXED_HEADERS,
      ...mediaHeaderColumns(DEFAULT_MAX_IMAGES, DEFAULT_MAX_VIDEOS),
    ]);
    appendFileSync(csvFile, header + "\n", "utf-8");
  }

  const { name, age, city } = extractBasicAccountFields(row.account);
  const cells = [
    row.subjectId,
    name,
    age,
    city,
    row.imageUrls.length,
    row.analysis?.date_eligible ? "TRUE" : "FALSE",
    row.analysis?.looks_cute ? "TRUE" : "FALSE",
    row.analysis?.reason || "",
    row.analysis?.suggested_comment || "",
    row.likeSent ? "TRUE" : "FALSE",
    row.ratingToken || "",
    ...mediaValueColumns(
      row.imageUrls,
      row.videoUrls,
      DEFAULT_MAX_IMAGES,
      DEFAULT_MAX_VIDEOS
    ),
  ];
  appendFileSync(csvFile, csvRow(cells) + "\n", "utf-8");
}

/** Rotates Gemini API keys: on an interval and whenever a call fails. */
class KeyRotator {
  private index = 0;
  private processed = 0;

  constructor(private keys: string[]) {}

  async analyze(imageUrls: string[], profileData: any): Promise<ProfileAnalysis> {
    const interval = config.automation.apiKeyRotationInterval;
    if (this.processed > 0 && this.processed % interval === 0) {
      this.index = (this.index + 1) % this.keys.length;
      console.log(`\n🔄 Rotating Gemini key → ${this.index + 1}/${this.keys.length}`);
    }
    this.processed++;

    for (let attempt = 0; attempt < this.keys.length; attempt++) {
      try {
        const analyzer = new AIAnalyzer(this.keys[this.index]);
        return await analyzer.analyzeProfile(imageUrls, profileData);
      } catch (error: any) {
        console.error(
          `  ⚠️  Gemini key ${this.index + 1}/${this.keys.length} failed: ${
            error?.message || error
          }`
        );
        this.index = (this.index + 1) % this.keys.length;
      }
    }
    throw new Error("All Gemini API keys failed for this profile");
  }
}

async function processFeedBatch(
  csvFile: string,
  headersWritten: { value: boolean },
  rotator: KeyRotator,
  delay: () => number
): Promise<number> {
  console.log("🔄 Fetching Hinge feed...");
  const feed = (await hingeClient.getFeed({ activeToday: true })) as FeedResponse;
  const feeds = feed.feeds ?? [];
  if (feeds.length === 0) {
    console.log("⚠️  No feeds found in response");
    return 0;
  }

  // The lookup endpoints reject ids without the feed's viewToken (412).
  const viewToken = feeds.find((f) => f.viewToken)?.viewToken;
  if (!viewToken) {
    console.log("⚠️  Feed returned no viewToken — cannot look up profiles.");
    return 0;
  }

  const subjects = feeds.flatMap((feedItem) =>
    (feedItem.subjects ?? [])
      .filter((s) => s.subjectId)
      .map((s) => ({
        subjectId: s.subjectId,
        ratingToken: s.ratingToken,
        hcmRunId: s.hcmRunId || feedItem.hcmRunId,
      }))
  );
  console.log(`📋 Collected ${subjects.length} subjects from ${feeds.length} feed(s)`);
  if (subjects.length === 0) return 0;

  const subjectIds = subjects.map((s) => s.subjectId);
  console.log("🔄 Fetching account + content data...");
  const accounts = indexById(await hingeClient.getAccounts(subjectIds, viewToken));
  const content = indexById(
    await hingeClient.getAccountContent(subjectIds, viewToken)
  );

  let likesSent = 0;

  for (let i = 0; i < subjects.length; i++) {
    const subject = subjects[i];
    const accountData = accounts[subject.subjectId] ?? null;
    const contentData = content[subject.subjectId] ?? null;

    banner(`👤 Player ${i + 1}/${subjects.length} — ${subject.subjectId}`);

    const { imageUrls, videoUrls } = extractImageAndVideoUrls(contentData);
    console.log(`📸 Found ${imageUrls.length} images, ${videoUrls.length} videos`);

    let analysis: ProfileAnalysis | null = null;
    let likeSent = false;

    if (imageUrls.length === 0) {
      console.log("⚠️  No images found for this profile");
    } else {
      console.log("  🤖 Sending all profile images to AI...");
      analysis = await rotator.analyze(imageUrls, {
        subjectId: subject.subjectId,
        ...(accountData || {}),
        content: contentData,
      });

      console.log(
        `✅ date_eligible=${analysis.date_eligible} looks_cute=${analysis.looks_cute} — ${analysis.reason}`
      );

      if (analysis.date_eligible && analysis.looks_cute) {
        const photoInfo = extractFirstPhotoInfo(contentData);
        if (photoInfo) {
          const comment =
            analysis.suggested_comment?.trim() ||
            FALLBACK_COMMENTS[Math.floor(Math.random() * FALLBACK_COMMENTS.length)];
          console.log(`  💌 Sending like with comment: "${comment}"`);
          likeSent = await sendLike({
            subjectId: subject.subjectId,
            photo: photoInfo,
            comment,
            ratingToken: subject.ratingToken,
            hcmRunId: subject.hcmRunId,
          });
          if (likeSent) {
            likesSent++;
            console.log("  ✅ Like sent!");
          }
        } else {
          console.log("  ⚠️  Cannot send like: missing photo info");
        }
      }
    }

    appendPlayer(
      csvFile,
      {
        subjectId: subject.subjectId,
        account: accountData,
        imageUrls,
        videoUrls,
        analysis,
        likeSent,
        ratingToken: subject.ratingToken,
      },
      !headersWritten.value
    );
    headersWritten.value = true;
    console.log("   💾 Profile logged to CSV");

    // Pace the next profile so likes don't go out back-to-back.
    if (i < subjects.length - 1) await sleep(delay());
  }

  return likesSent;
}

async function run(args: RunArgs) {
  const { targetLikes: targetTotalLikes, delay: delayRange } = args;
  const delay = jitterBetween(delayRange.minMs, delayRange.maxMs);
  const keys = config.gemini.apiKeys;
  if (keys.length === 0) {
    throw new Error(
      "At least one Gemini API key is required. Set GEMINI_API_KEYS in your .env file."
    );
  }

  const csvFile = `hinge_analysis_${new Date().toISOString().split("T")[0]}.csv`;
  const headersWritten = { value: existsSync(csvFile) && fileHasHeaders(csvFile) };
  const rotator = new KeyRotator(keys);

  banner("🤖 AI LIKE SENDER", [
    `   Target Likes: ${targetTotalLikes}`,
    `   Delay:        ${describeDelay(delayRange)} between profiles`,
    `   Gemini keys: ${keys.length} (rotate every ${config.automation.apiKeyRotationInterval} profiles)`,
  ]);

  let totalLikesSent = 0;
  let iteration = 0;

  while (totalLikesSent < targetTotalLikes) {
    iteration++;
    banner(
      `🔄 ITERATION ${iteration} - Target: ${targetTotalLikes}, Sent: ${totalLikesSent}`
    );

    try {
      const batchLikes = await processFeedBatch(
        csvFile,
        headersWritten,
        rotator,
        delay
      );
      totalLikesSent += batchLikes;
      console.log(
        `\n📊 Batch: ${batchLikes} likes. Total: ${totalLikesSent}/${targetTotalLikes}`
      );

      if (totalLikesSent < targetTotalLikes) {
        await sleep(config.automation.feedFetchDelay);
      }
    } catch (error) {
      console.error(`❌ Error in iteration ${iteration}:`, error);
      await sleep(5000);
    }
  }

  banner("🎯 FINAL SUMMARY", [
    `   Total Iterations: ${iteration}`,
    `   Total Likes Sent: ${totalLikesSent}/${targetTotalLikes}`,
    `   CSV File: ${csvFile}`,
  ]);
}

let runArgs: RunArgs;
try {
  runArgs = parseRunArgs(process.argv.slice(2), "index.ts");
} catch (error: any) {
  console.error(error.message || error);
  process.exit(1);
}

run(runArgs)
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ Fatal error:", error);
    process.exit(1);
  });
