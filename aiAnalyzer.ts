/** Gemini-backed analyzer that judges a whole profile from its photos. */

import { GoogleGenAI } from "@google/genai";
import { config } from "./config";
import type { ProfileAnalysis } from "./types";

const DISQUALIFIED = (reason: string): ProfileAnalysis => ({
  date_eligible: false,
  looks_cute: false,
  reason,
  suggested_comment: "",
});

export class AIAnalyzer {
  private ai: GoogleGenAI;
  private lastRequestTime = 0;
  private readonly minDelayMs = config.ai.minDelayMs;

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /** Space out requests to stay under the model's rate limit. */
  private async rateLimit(): Promise<void> {
    const elapsed = Date.now() - this.lastRequestTime;
    if (elapsed < this.minDelayMs) {
      await this.sleep(this.minDelayMs - elapsed);
    }
    this.lastRequestTime = Date.now();
  }

  /** Download each image and turn it into an inline base64 part for the model. */
  private async buildImageParts(imageUrls: string[]) {
    const parts: Array<{ inlineData: { mimeType: string; data: string } }> = [];

    for (const imageUrl of imageUrls) {
      if (
        imageUrl.includes("/video/") ||
        imageUrl.endsWith(".mp4") ||
        imageUrl.endsWith(".mov")
      ) {
        continue;
      }

      const response = await fetch(imageUrl);
      if (!response.ok) {
        console.warn(
          `  ⚠️  Failed to fetch image (${response.status} ${response.statusText}), skipping: ${imageUrl}`
        );
        continue;
      }

      const mimeType = response.headers.get("content-type") || "image/jpeg";
      if (!mimeType.startsWith("image/")) {
        console.warn(`  ⚠️  Not an image (${mimeType}), skipping: ${imageUrl}`);
        continue;
      }

      const data = Buffer.from(await response.arrayBuffer()).toString("base64");
      parts.push({ inlineData: { mimeType, data } });
    }

    return parts;
  }

  /**
   * Send ALL of a profile's images to the model in one request and return a
   * single JSON verdict. On rate-limit errors it throws so the caller can
   * rotate API keys; on transient 503s it retries with the same key.
   */
  async analyzeProfile(
    imageUrls: string[],
    profileData?: any,
    retryCount = 0
  ): Promise<ProfileAnalysis> {
    try {
      await this.rateLimit();

      if (!imageUrls || imageUrls.length === 0) {
        return DISQUALIFIED("No images provided for this profile");
      }

      const imageParts = await this.buildImageParts(imageUrls);
      if (imageParts.length === 0) {
        return DISQUALIFIED("No valid images to analyze for this profile");
      }

      const profileContext = profileData
        ? `\n\nProfile context: ${JSON.stringify(profileData, null, 2)}`
        : "";

      const response = await this.ai.models.generateContentStream({
        model: config.ai.model,
        config: {
          temperature: config.ai.temperature,
          responseModalities: config.ai.responseModalities,
        },
        contents: [
          {
            role: "user" as const,
            parts: [
              { text: config.prompt.datingAppPrompt + profileContext },
              ...imageParts,
            ] as any[],
          },
        ],
      });

      let textResponse = "";
      for await (const chunk of response) {
        const text = chunk.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) textResponse += text;
      }

      const jsonMatch = textResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]) as ProfileAnalysis;
      }
      return DISQUALIFIED("Failed to parse AI response");
    } catch (error: any) {
      return this.handleError(error, imageUrls, profileData, retryCount);
    }
  }

  private async handleError(
    error: any,
    imageUrls: string[],
    profileData: any,
    retryCount: number
  ): Promise<ProfileAnalysis> {
    const message: string =
      error instanceof Error ? error.message : String(error);

    const isRateLimit =
      error?.code === 429 ||
      error?.status === 429 ||
      message.includes("429") ||
      message.includes("quota") ||
      message.includes("RESOURCE_EXHAUSTED");

    // Let the caller rotate API keys.
    if (isRateLimit) throw error;

    const isServiceUnavailable =
      error?.code === 503 ||
      error?.status === 503 ||
      message.includes("503") ||
      message.includes("overloaded") ||
      message.includes("UNAVAILABLE") ||
      message.includes("try again later");

    if (isServiceUnavailable && retryCount < config.ai.maxRetries) {
      const retryDelay = 5000 + retryCount * 2000; // 5s, 7s, 9s
      console.log(
        `  ⏳ Service overloaded (503). Waiting ${Math.ceil(
          retryDelay / 1000
        )}s before retry ${retryCount + 1}/${config.ai.maxRetries}...`
      );
      await this.sleep(retryDelay);
      return this.analyzeProfile(imageUrls, profileData, retryCount + 1);
    }

    console.error(`  ⚠️  Error analyzing profile: ${message.substring(0, 100)}`);
    return DISQUALIFIED(`Error: ${message.substring(0, 200)}`);
  }
}
