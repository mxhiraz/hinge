/** Building and sending a Hinge like ("note" rating) with a comment. */

import { config } from "../config";
import { hingeClient } from "../hingeApi";
import type { PhotoInfo } from "../types";

export type SendLikeParams = {
  subjectId: string;
  photo: PhotoInfo;
  comment: string;
  ratingToken?: string;
  hcmRunId?: string;
};

/** Generate a random uppercase, dash-segmented rating id (UUID-ish). */
export function generateRatingId(): string {
  const segment = (len: number) =>
    Math.random()
      .toString(36)
      .substring(2, 2 + len)
      .toUpperCase();
  return [
    Date.now().toString(16).toUpperCase(),
    segment(4),
    segment(4),
    segment(4),
    segment(12),
  ].join("-");
}

/** Build the request body for POST /rate/v2/initiate. */
export function buildRatingBody(params: SendLikeParams): Record<string, any> {
  const body: Record<string, any> = {
    subjectId: params.subjectId,
    initiatedWith: "standard",
    origin: "compatibles",
    content: {
      photo: {
        cdnId: params.photo.cdnId,
        url: params.photo.url,
        contentId: params.photo.contentId,
        selfieVerified: false,
        boundingBox: {
          topLeft: { x: 0, y: 0 },
          bottomRight: { x: 1, y: 1 },
        },
      },
      comment: params.comment || "",
    },
    hasPairing: false,
    rating: "note",
    created: new Date().toISOString(),
    ratingId: generateRatingId(),
    sessionId: config.hinge.sessionId,
  };

  if (params.ratingToken) body.ratingToken = params.ratingToken;
  if (params.hcmRunId) body.hcmRunId = params.hcmRunId;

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
