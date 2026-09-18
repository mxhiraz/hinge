/** Building and sending a Hinge like ("note" rating) with a comment. */

import { config } from "../config";
import { hingeClient } from "../hingeApi";
import type { PhotoInfo } from "../types";

export type SendLikeParams = {
  subjectId: string;
  photo: PhotoInfo;
  comment: string;
  ratingToken?: string;
  /**
   * Still collected from the feed by the runners, but deliberately NOT sent:
   * a captured app-10.4.0 like omits it, and unknown fields are a plausible
   * cause of 4xx on this API. Kept so callers don't need changing if it
   * turns out to matter.
   */
  hcmRunId?: string;
};

/**
 * A real uppercase UUID, matching what the iOS app sends.
 *
 * The previous implementation stitched together `Date.now()` in hex and some
 * base36 slices, which produced neither UUID-shaped segments nor hex-only
 * characters (e.g. `199A2F...-K3M9-...`). A captured request shows a standard
 * uppercase UUID: `"ratingId":"XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"`.
 */
export function generateRatingId(): string {
  return crypto.randomUUID().toUpperCase();
}

/**
 * Hinge sends whole-second timestamps — `2026-09-18T19:05:38Z`, not the
 * `.123Z` that `toISOString()` produces.
 */
function hingeTimestamp(date = new Date()): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

/**
 * Build the request body for POST /rate/v2/initiate.
 *
 * Field order and shape mirror a captured request from app 10.4.0. `comment`
 * is only included when non-empty: a plain like sends `content.photo` alone.
 */
export function buildRatingBody(params: SendLikeParams): Record<string, any> {
  const comment = params.comment?.trim() || "";

  const body: Record<string, any> = {
    created: hingeTimestamp(),
    subjectId: params.subjectId,
    initiatedWith: "standard",
    ratingId: generateRatingId(),
    origin: "compatibles",
    hasPairing: false,
    sessionId: config.hinge.sessionId,
    content: {
      photo: {
        contentId: params.photo.contentId,
        selfieVerified: false,
        cdnId: params.photo.cdnId,
        boundingBox: {
          bottomRight: { x: 1, y: 1 },
          topLeft: { y: 0, x: 0 },
        },
        url: params.photo.url,
      },
      ...(comment ? { comment } : {}),
    },
    rating: "like",
  };

  if (params.ratingToken) body.ratingToken = params.ratingToken;

  return body;
}

/** Send a like. Returns true on success; logs and returns false on failure. */
export async function sendLike(params: SendLikeParams): Promise<boolean> {
  try {
    await hingeClient.sendRating(buildRatingBody(params));
    return true;
  } catch (error: any) {
    console.error(`  ❌ Failed to send like: ${error.message || error}`);
    return false;
  }
}
