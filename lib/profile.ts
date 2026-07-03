/** Helpers for pulling photos, videos, and basic fields out of Hinge records. */

import type { BasicAccountFields, PhotoInfo, ProfileMedia } from "../types";

function isVideoUrl(url: string): boolean {
  return url.includes("/video/") || url.endsWith(".mp4") || url.endsWith(".mov");
}

/**
 * Collect every image and video URL from a content record. Reads the known
 * `content.photos[]` shape first, then falls back to a recursive scan for any
 * other `url` / `videoUrl` fields. Results are de-duplicated.
 */
export function extractImageAndVideoUrls(contentData: any): ProfileMedia {
  const imageUrls: string[] = [];
  const videoUrls: string[] = [];

  if (!contentData) return { imageUrls, videoUrls };

  const pushUrl = (url: unknown) => {
    if (typeof url !== "string" || !url.startsWith("http")) return;
    (isVideoUrl(url) ? videoUrls : imageUrls).push(url);
  };

  // Known shape: content.photos[] (or photos[]).
  const photos = contentData?.content?.photos || contentData?.photos || [];
  if (Array.isArray(photos)) {
    for (const photo of photos) {
      pushUrl(photo?.url);
      if (typeof photo?.videoUrl === "string" && photo.videoUrl.startsWith("http")) {
        videoUrls.push(photo.videoUrl);
      }
    }
  }

  // Fallback: recursively scan for any url / videoUrl fields.
  const scan = (obj: any) => {
    if (typeof obj !== "object" || obj === null) return;
    pushUrl(obj.url);
    if (typeof obj.videoUrl === "string" && obj.videoUrl.startsWith("http")) {
      videoUrls.push(obj.videoUrl);
    }
    for (const key in obj) {
      const value = obj[key];
      if (Array.isArray(value)) value.forEach(scan);
      else if (typeof value === "object") scan(value);
    }
  };
  scan(contentData);

  return {
    imageUrls: [...new Set(imageUrls)],
    videoUrls: [...new Set(videoUrls)],
  };
}

/** The first photo of a content record, shaped for a like payload. */
export function extractFirstPhotoInfo(contentData: any): PhotoInfo | null {
  if (!contentData) return null;

  const photos = contentData?.content?.photos || contentData?.photos || [];
  if (!Array.isArray(photos) || photos.length === 0) return null;

  const firstPhoto = photos[0];
  if (!firstPhoto) return null;

  // cdnId format: https://media.hingenexus.com/image/upload/{cdnId}.jpg
  let cdnId = firstPhoto.cdnId || "";
  if (!cdnId && firstPhoto.url) {
    const match = firstPhoto.url.match(/\/([^\/]+)\.(jpg|jpeg|png|webp)$/i);
    if (match) cdnId = match[1];
  }

  const url = firstPhoto.url || "";
  if (!url) return null;

  return { cdnId, url, contentId: firstPhoto.contentId || firstPhoto.id || "" };
}

/** Best-effort name / age / city from an account record. */
export function extractBasicAccountFields(account: any): BasicAccountFields {
  if (!account) return { name: "", age: "", city: "" };

  const profile = account.profile || account;

  const name =
    profile.firstName || profile.name || account.firstName || account.name || "";

  const age =
    (profile.age && String(profile.age)) ||
    (account.age && String(account.age)) ||
    (profile.age_range?.min ? String(profile.age_range.min) : "") ||
    (account.age_range?.min ? String(account.age_range.min) : "");

  const city =
    profile.location?.name ||
    profile.location?.city ||
    profile.city?.name ||
    profile.city ||
    account.location?.name ||
    account.location?.city ||
    account.city?.name ||
    account.city ||
    "";

  return { name, age, city };
}
