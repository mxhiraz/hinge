/**
 * Fetch one profile's account + content data, print it, and save it to a
 * `profile_<id>.txt` file.
 *
 * Usage:
 *   bun run getProfile.ts <subjectId>
 */

import { writeFileSync } from "fs";
import { join } from "path";
import { hingeClient } from "./hingeApi";
import { indexById, firstValue } from "./lib/normalize";
import { fetchViewToken } from "./lib/ratingToken";
import { HR } from "./lib/logger";
import { extractBasicAccountFields, extractImageAndVideoUrls } from "./lib/profile";

function formatProfile(accountData: any, contentData: any): string {
  const { name, age, city } = extractBasicAccountFields(accountData);
  const subjectId =
    accountData.id || accountData.userId || accountData.subjectId || "Unknown";
  const profile = accountData.profile || accountData;
  const { imageUrls, videoUrls } = extractImageAndVideoUrls(contentData);

  const lines: string[] = [];
  const optional = (label: string, value: unknown) => {
    if (value) lines.push(`${label.padEnd(24)} : ${value}`);
  };

  lines.push("", HR, "PROFILE DATA", HR, "");
  lines.push("BASIC INFORMATION:", "-".repeat(80));
  lines.push(`${"Subject ID".padEnd(24)} : ${subjectId}`);
  lines.push(`${"Name".padEnd(24)} : ${name || "Unknown"}`);
  lines.push(`${"Age".padEnd(24)} : ${age || "?"}`);
  lines.push(`${"City".padEnd(24)} : ${city || "Unknown"}`);
  lines.push(`${"Total Photos".padEnd(24)} : ${imageUrls.length}`);
  lines.push(`${"Total Videos".padEnd(24)} : ${videoUrls.length}`);

  optional("Bio", profile.bio || accountData.bio);
  optional("Job Title", profile.jobTitle || accountData.jobTitle);
  optional("School", profile.school || accountData.school);
  optional("Height", profile.height || accountData.height);
  optional("Religion", profile.religion || accountData.religion);
  optional("Ethnicity", profile.ethnicity || accountData.ethnicity);

  if (imageUrls.length > 0) {
    lines.push("", "IMAGES:", "-".repeat(80));
    imageUrls.forEach((url, i) => lines.push(`Image ${i + 1}: ${url}`));
  }
  if (videoUrls.length > 0) {
    lines.push("", "VIDEOS:", "-".repeat(80));
    videoUrls.forEach((url, i) => lines.push(`Video ${i + 1}: ${url}`));
  }

  lines.push("", "FULL ACCOUNT DATA (JSON):", "-".repeat(80));
  lines.push(JSON.stringify(accountData, null, 2));
  lines.push("", "FULL CONTENT DATA (JSON):", "-".repeat(80));
  lines.push(JSON.stringify(contentData, null, 2));
  lines.push("", HR, "");

  return lines.join("\n");
}

async function getProfileById(subjectId: string): Promise<void> {
  console.log(`\n🔄 Fetching profile data for subject ID: ${subjectId}...`);

  // Lookups need the feed's viewToken, else the API answers 412.
  const viewToken = await fetchViewToken();
  if (!viewToken) {
    console.error("❌ Could not get a viewToken from the feed. Is your login still valid?");
    process.exit(1);
  }

  const accounts = indexById(await hingeClient.getAccounts([subjectId], viewToken));
  const content = indexById(
    await hingeClient.getAccountContent([subjectId], viewToken)
  );
  const accountData = accounts[subjectId] ?? firstValue(accounts);
  const contentData = content[subjectId] ?? firstValue(content);

  if (!accountData) {
    console.error(`❌ Could not find account data for subject ID: ${subjectId}`);
    process.exit(1);
  }
  if (!contentData) {
    console.log(`⚠️  No content data found; showing account data only.`);
  }

  const text = formatProfile(accountData, contentData);
  const filePath = join(__dirname, `profile_${subjectId}.txt`);
  writeFileSync(filePath, text, "utf-8");

  console.log(`✅ Fetched profile. Written to: ${filePath}`);
  console.log(text);
}

const subjectId = process.argv[2];

if (!subjectId) {
  console.error("Usage: bun run getProfile.ts <subjectId>");
  console.error('Example: bun run getProfile.ts "3808535261185311795"');
  process.exit(1);
}

getProfileById(subjectId).catch((error: any) => {
  console.error(`\n❌ Error fetching profile data: ${error.message || error}`);
  if (error.stack) console.error(error.stack);
  process.exit(1);
});
