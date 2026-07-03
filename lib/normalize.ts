/** Helpers for normalizing Hinge API responses that may be an array or a map. */

export type ById<T> = Record<string, T>;

/**
 * The `/user/v3/public` and `/content/v2/public` endpoints sometimes return an
 * array of records and sometimes an object keyed by id. Normalize both into a
 * `{ [id]: record }` map keyed by id / userId / subjectId.
 */
export function indexById<T extends Record<string, any>>(
  response: T[] | ById<T>
): ById<T> {
  if (Array.isArray(response)) {
    return Object.fromEntries(
      response.map((item) => [item.id ?? item.userId ?? item.subjectId, item])
    );
  }
  return response;
}

/** First value in a map, or undefined when empty. */
export function firstValue<T>(map: ById<T>): T | undefined {
  const keys = Object.keys(map);
  return keys.length > 0 ? map[keys[0]] : undefined;
}
