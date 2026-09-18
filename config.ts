/**
 * Central configuration, sourced entirely from environment variables.
 *
 * Secrets live in a local `.env` file (git-ignored), NOT in source. Copy
 * `.env.example` to `.env` and fill in the values captured with Proxyman.
 * See README.md for the full walkthrough.
 */

import { DATING_APP_PROMPT } from "./prompts";
import { envFloat, envInt, envList, envStr, requireEnv } from "./lib/env";

export const config = {
  // Hinge API credentials (captured from the app via an HTTPS proxy).
  hinge: {
    authorization: requireEnv("HINGE_AUTHORIZATION"),
    cookie: requireEnv("HINGE_COOKIE"),
    deviceId: requireEnv("HINGE_DEVICE_ID"),
    sessionId: requireEnv("HINGE_SESSION_ID"),
    installId: requireEnv("HINGE_INSTALL_ID"),
    playerId: requireEnv("HINGE_PLAYER_ID"),
  },

  // Device / app fingerprint sent on every request. Must match the app build
  // the credentials were captured from, or Hinge flags the mismatch.
  device: {
    userAgent: envStr(
      "HINGE_USER_AGENT",
      "Hinge/11695 CFNetwork/3860.600.12 Darwin/25.5.0"
    ),
    appVersion: envStr("HINGE_APP_VERSION", "10.4.0"),
    buildNumber: envStr("HINGE_BUILD_NUMBER", "11695"),
    osVersion: envStr("HINGE_OS_VERSION", "26.5"),
    modelCode: envStr("HINGE_DEVICE_MODEL_CODE", "iPhone17,1"),
    region: envStr("HINGE_DEVICE_REGION", "US"),
  },

  // Gemini API keys — comma-separated list, rotated to dodge rate limits.
  // Only required by the AI runners (index.ts, manualSendLike.ts).
  gemini: {
    apiKeys: envList("GEMINI_API_KEYS"),
  },

  // AI model settings.
  ai: {
    model: envStr("GEMINI_MODEL", "gemini-2.5-flash"),
    temperature: envFloat("AI_TEMPERATURE", 0),
    responseModalities: ["TEXT"], // Currently only TEXT is supported.
    // Minimum delay between AI calls. 3100ms ≈ 19 req/min (under the 20 limit).
    minDelayMs: envInt("AI_MIN_DELAY_MS", 3100),
    maxRetries: envInt("AI_MAX_RETRIES", 3),
    defaultRetryDelayMs: envInt("AI_DEFAULT_RETRY_DELAY_MS", 35000),
  },

  // Prompt sent to the AI. Override with DATING_APP_PROMPT if desired.
  prompt: {
    datingAppPrompt: envStr("DATING_APP_PROMPT", DATING_APP_PROMPT),
  },

  // Automation behavior.
  automation: {
    targetTotalLikes: envInt("TARGET_TOTAL_LIKES", 200),
    apiKeyRotationInterval: envInt("API_KEY_ROTATION_INTERVAL", 10),
    feedFetchDelay: envInt("FEED_FETCH_DELAY", 4000),

    // Pacing. `likeDelay` is a range ("15-20s") or a single value ("30s",
    // applied ±15%); either way a 10s floor is enforced in lib/cli.ts.
    // Concurrency defaults to 1 — sequential sends, no bursts. Raising it
    // staggers worker starts, but more parallelism still means more requests
    // per minute, which is the thing that gets noticed.
    // Both are overridable on the CLI:  bun run simple 5000 15-20s
    likeConcurrency: envInt("LIKE_CONCURRENCY", 1),
    likeDelay: envStr("LIKE_DELAY", "15-20s"),
  },
};
