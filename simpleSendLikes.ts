/**
 * Simple Like Sender (no AI).
 *
 * Fetches the feed, sends a like with a random Gen Z comment to every profile,
 * then fetches the next feed until the target like count is reached. Every
 * profile — including its full list of image and video URLs — is logged to CSV.
 *
 * Likes run through a small concurrent worker pool, each worker pausing a
 * jittered delay between sends so the traffic isn't a burst.
 *
 * Usage:
 *   bun run simpleSendLikes.ts [targetLikes] [delay] [concurrency]
 *   bun run simpleSendLikes.ts 5000 30s 3
 */

import { appendFileSync, existsSync } from "fs";
import { config } from "./config";
import { hingeClient } from "./hingeApi";
import { sendLike } from "./lib/like";
import { jitterBetween, pool, sleep } from "./lib/pool";
import { createCommentPicker } from "./lib/comments";
import {
  describeDelay,
  estimateRuntime,
  parseRunArgs,
  type RunArgs,
} from "./lib/cli";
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
import type { FeedResponse } from "./types";

const FIXED_HEADERS = [
  "Subject ID",
  "Name",
  "Age",
  "City",
  "Comment",
  "Like Sent",
  "Rating Token",
  "Timestamp",
];

// Walks a shuffled pool from comments.json — no repeats until it's exhausted.
const comments = createCommentPicker();

type LikeRow = {
  subjectId: string;
  name: string;
  age: string;
  city: string;
  imageUrls: string[];
  videoUrls: string[];
  comment: string;
  likeSent: boolean;
  ratingToken: string;
};

function appendRow(csvFile: string, row: LikeRow, writeHeader: boolean): void {
  if (writeHeader) {
    const header = csvRow([
      ...FIXED_HEADERS,
      ...mediaHeaderColumns(DEFAULT_MAX_IMAGES, DEFAULT_MAX_VIDEOS),
    ]);
    appendFileSync(csvFile, header + "\n", "utf-8");
  }

  const cells = [
    row.subjectId,
    row.name,
    row.age,
    row.city,
    row.comment,
    row.likeSent ? "TRUE" : "FALSE",
    row.ratingToken,
    new Date().toISOString(),
    ...mediaValueColumns(
      row.imageUrls,
      row.videoUrls,
      DEFAULT_MAX_IMAGES,
      DEFAULT_MAX_VIDEOS
    ),
  ];
  appendFileSync(csvFile, csvRow(cells) + "\n", "utf-8");
}

async function simpleSendLikes(args: RunArgs): Promise<void> {
  const { targetLikes, delay: delayRange, concurrency } = args;
  const delay = jitterBetween(delayRange.minMs, delayRange.maxMs);

  banner("🚀 SIMPLE LIKE SENDER", [
    `   Target Likes: ${targetLikes}`,
    `   Concurrency:  ${concurrency} worker${concurrency === 1 ? " (sequential)" : "s, staggered"}`,
    `   Delay:        ${describeDelay(delayRange)} between sends`,
    `   Comments:     ${comments.size} in rotation`,
    `   Est. runtime: ${estimateRuntime(args)}`,
  ]);

  const csvFile = `simple_likes_${new Date().toISOString().split("T")[0]}.csv`;
  let headersWritten = existsSync(csvFile) && fileHasHeaders(csvFile);

  let totalLikesSent = 0;
  let iteration = 0;

  while (totalLikesSent < targetLikes) {
    iteration++;
    banner(
      `🔄 ITERATION ${iteration} - Target: ${targetLikes}, Sent: ${totalLikesSent}`
    );

    try {
      console.log("📥 Fetching feed...");
      const feed = (await hingeClient.getFeed({ activeToday: false })) as FeedResponse;
      const feeds = feed.feeds ?? [];

      if (feeds.length === 0) {
        console.log("⚠️  No feeds found. Waiting before retry...");
        await sleep(5000);
        continue;
      }

      // The lookup endpoints reject ids without the feed's viewToken (412).
      const viewToken = feeds.find((f) => f.viewToken)?.viewToken;
      if (!viewToken) {
        console.log("⚠️  Feed returned no viewToken — cannot look up profiles.");
        await sleep(5000);
        continue;
      }

      // Collect subjects that carry a rating token.
      const subjects = feeds.flatMap((feedItem) =>
        (feedItem.subjects ?? [])
          .filter((s) => s.subjectId && s.ratingToken)
          .map((s) => ({
            subjectId: s.subjectId,
            ratingToken: s.ratingToken,
            hcmRunId: s.hcmRunId || feedItem.hcmRunId,
          }))
      );

      console.log(`📊 Found ${subjects.length} profiles with rating tokens`);
      if (subjects.length === 0) {
        await sleep(2000);
        continue;
      }

      // Never claim more profiles than we still need likes for, so the pool
      // cannot overshoot the target while requests are in flight.
      const batch = subjects.slice(0, targetLikes - totalLikesSent);

      const subjectIds = batch.map((s) => s.subjectId);
      console.log(`📋 Fetching account + content for ${subjectIds.length} profiles...`);
      const accounts = indexById(
        await hingeClient.getAccounts(subjectIds, viewToken)
      );
      const content = indexById(
        await hingeClient.getAccountContent(subjectIds, viewToken)
      );

      await pool(batch, concurrency, async (subject, i) => {
        console.log(
          `\n[${i + 1}/${batch.length}] Processing: ${subject.subjectId.substring(0, 20)}...`
        );

        const accountData = accounts[subject.subjectId];
        const contentData = content[subject.subjectId];
        const { name, age, city } = extractBasicAccountFields(accountData);
        const { imageUrls, videoUrls } = extractImageAndVideoUrls(contentData);
        const photoInfo = extractFirstPhotoInfo(contentData);

        if (!photoInfo) {
          console.log("  ⚠️  No photo found, skipping (still logged)");
          appendRow(
            csvFile,
            {
              subjectId: subject.subjectId,
              name,
              age,
              city,
              imageUrls,
              videoUrls,
              comment: "",
              likeSent: false,
              ratingToken: subject.ratingToken || "",
            },
            !headersWritten
          );
          headersWritten = true;
          return;
        }

        const comment = comments.next();
        console.log(`  💌 Sending like with comment: "${comment}"`);
        const likeSent = await sendLike({
          subjectId: subject.subjectId,
          photo: photoInfo,
          comment,
          ratingToken: subject.ratingToken,
          hcmRunId: subject.hcmRunId,
        });

        appendRow(
          csvFile,
          {
            subjectId: subject.subjectId,
            name,
            age,
            city,
            imageUrls,
            videoUrls,
            comment,
            likeSent,
            ratingToken: subject.ratingToken || "",
          },
          !headersWritten
        );
        if (!headersWritten) {
          console.log(`   💾 CSV file created: ${csvFile}`);
          headersWritten = true;
        }

        if (likeSent) {
          totalLikesSent++;
          console.log(`  ✅ Like sent! (${totalLikesSent}/${targetLikes})`);
        }
      }, delay);

      if (totalLikesSent < targetLikes) {
        console.log("\n⏳ Waiting before fetching next feed...");
        await sleep(config.automation.feedFetchDelay);
      }
    } catch (error: any) {
      console.error(`❌ Error in iteration ${iteration}:`, error.message || error);
      await sleep(5000);
    }
  }

  banner("✨ FINAL SUMMARY", [
    `   Total Iterations: ${iteration}`,
    `   Total Likes Sent: ${totalLikesSent}/${targetLikes}`,
    `   CSV File: ${csvFile}`,
  ]);
}

let runArgs: RunArgs;
try {
  runArgs = parseRunArgs(process.argv.slice(2), "simpleSendLikes.ts");
} catch (error: any) {
  console.error(error.message || error);
  process.exit(1);
}

simpleSendLikes(runArgs)
  .then(() => {
    console.log("\n✨ Done!");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n❌ Fatal error:", error);
    process.exit(1);
  });
