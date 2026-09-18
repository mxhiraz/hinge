/** Thin typed client for the Hinge private API. */

import { config } from "./config";

const BASE_URL = "https://prod-api.hingeaws.net";

type HingeGlobalConfig = {
  authorization: string;
  cookie: string;
  deviceId: string;
  sessionId: string;
  installId: string;
  playerId: string;
};

type FeedOptions = {
  activeToday?: boolean;
  newHere?: boolean;
  playerId?: string;
};

// Mirrors the headers the iOS app sends. Sourced from config so the build /
// device fingerprint always matches the credentials captured alongside it.
const COMMON_HEADERS = {
  Host: "prod-api.hingeaws.net",
  "User-Agent": config.device.userAgent,
  "X-Device-Model": "unknown",
  "X-App-Identifier": "co.hinge.mobile.ios",
  "X-OS-Version": config.device.osVersion,
  "X-Build-Number": config.device.buildNumber,
  Connection: "keep-alive",
  "X-App-Version": config.device.appVersion,
  "X-Device-Platform": "iOS",
  "Accept-Language": "en",
  "X-Device-Region": config.device.region,
  Accept: "*/*",
  "X-Device-Model-Code": config.device.modelCode,
  "Content-Type": "application/json",
} as const;

export class HingeApiClient {
  constructor(private config: HingeGlobalConfig) {}

  /** Swap in a fresh bearer token (e.g. after re-capturing it in Proxyman). */
  updateAuthorization(authorization: string): void {
    this.config.authorization = authorization;
  }

  private buildHeaders(sessionIdOverride?: string): Record<string, string> {
    return {
      ...COMMON_HEADERS,
      "X-Device-Id": this.config.deviceId,
      "X-Install-Id": this.config.installId,
      "X-Session-Id": sessionIdOverride || this.config.sessionId,
      Authorization: this.config.authorization,
      Cookie: this.config.cookie,
    };
  }

  private async request<T = any>(path: string, init: RequestInit): Promise<T> {
    const res = await fetch(`${BASE_URL}${path}`, init);
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Request failed ${res.status}: ${text}`);
    }
    return res.json() as Promise<T>;
  }

  /** GET /connection/v2 — inboxes. */
  getInboxes() {
    return this.request("/connection/v2", {
      method: "GET",
      headers: this.buildHeaders(),
    });
  }

  /** POST /rate/v2/initiate — send a rating / like. */
  sendRating(body: unknown, sessionIdOverride?: string) {
    return this.request("/rate/v2/initiate", {
      method: "POST",
      headers: this.buildHeaders(sessionIdOverride),
      body: JSON.stringify(body),
    });
  }

  /** POST /rec/v2 — recommendation feed. */
  getFeed(options: FeedOptions = {}) {
    return this.request("/rec/v2", {
      method: "POST",
      headers: this.buildHeaders(),
      body: JSON.stringify({
        activeToday: false,
        filterCircleMembers: false,
        playerId: this.config.playerId,
        newHere: false,
        ...options,
      }),
    });
  }

  /**
   * POST /user/v3/public — public account records.
   *
   * Two things changed in app 10.4.0, both verified against a HAR capture:
   * the endpoint stopped accepting `GET ?ids=` (`405 Allow: POST`), and it now
   * requires the `viewToken` issued by the feed that produced these ids.
   * Without it the server answers `412 Precondition Failed`.
   *
   * The token rotates on every feed fetch, so pass the one from the same
   * `getFeed` response the ids came from.
   */
  getAccounts(ids: string[], viewToken: string) {
    return this.request("/user/v3/public", {
      method: "POST",
      headers: this.buildHeaders(),
      body: JSON.stringify({ ids, viewToken }),
    });
  }

  /** POST /content/v2/public — public account photos / videos. Same contract. */
  getAccountContent(ids: string[], viewToken: string) {
    return this.request("/content/v2/public", {
      method: "POST",
      headers: this.buildHeaders(),
      body: JSON.stringify({ ids, viewToken }),
    });
  }
}

/** Shared client instance built from config. */
export const hingeClient = new HingeApiClient({
  authorization: config.hinge.authorization,
  cookie: config.hinge.cookie,
  deviceId: config.hinge.deviceId,
  sessionId: config.hinge.sessionId,
  installId: config.hinge.installId,
  playerId: config.hinge.playerId,
});
