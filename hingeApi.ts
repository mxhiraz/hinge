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

const COMMON_HEADERS = {
  Host: "prod-api.hingeaws.net",
  "User-Agent": "Hinge/11681 CFNetwork/3860.300.31 Darwin/25.2.0",
  "X-Device-Model": "unknown",
  "X-App-Identifier": "co.hinge.mobile.ios",
  "X-OS-Version": "26.2.1",
  "X-Build-Number": "11681",
  Connection: "keep-alive",
  "X-App-Version": "9.119.1",
  "X-Device-Platform": "iOS",
  "Accept-Language": "en",
  "X-Device-Region": "US",
  Accept: "*/*",
  "X-Device-Model-Code": "iPhone17,3",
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
        newHere: false,
        playerId: this.config.playerId,
        ...options,
      }),
    });
  }

  /** GET /user/v3/public — public account records. */
  getAccounts(ids: string[]) {
    const query = encodeURIComponent(ids.join(","));
    return this.request(`/user/v3/public?ids=${query}`, {
      method: "GET",
      headers: this.buildHeaders(),
    });
  }

  /** GET /content/v2/public — public account photos / videos. */
  getAccountContent(ids: string[]) {
    const query = encodeURIComponent(ids.join(","));
    return this.request(`/content/v2/public?ids=${query}`, {
      method: "GET",
      headers: this.buildHeaders(),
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
