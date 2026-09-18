/** Shared types used across the Hinge automation scripts. */

export type FeedSubject = {
  subjectId: string;
  ratingToken?: string;
  hcmRunId?: string;
  [key: string]: any;
};

export type Feed = {
  subjects?: FeedSubject[];
  hcmRunId?: string;
  /**
   * Required by /user/v3/public and /content/v2/public. Rotates on every feed
   * fetch — always use the one from the response the ids came from.
   */
  viewToken?: string;
  [key: string]: any;
};

export type FeedResponse = {
  feeds?: Feed[];
  [key: string]: any;
};

export type PhotoInfo = {
  cdnId: string;
  url: string;
  contentId: string;
};

export type ProfileMedia = {
  imageUrls: string[];
  videoUrls: string[];
};

export type BasicAccountFields = {
  name: string;
  age: string;
  city: string;
};

export type ProfileAnalysis = {
  date_eligible: boolean;
  looks_cute: boolean;
  reason: string;
  suggested_comment: string;
};
