/** CSV read/write helpers shared by the like-sending scripts. */

import { readdirSync, readFileSync } from "fs";

/** Reasonable upper bounds so every row has the same number of media columns. */
export const DEFAULT_MAX_IMAGES = 10;
export const DEFAULT_MAX_VIDEOS = 6;

/** Quote and escape a single value into a CSV cell. */
export function csvCell(value: unknown): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

/** Join values into a fully quoted CSV row. */
export function csvRow(values: unknown[]): string {
  return values.map(csvCell).join(",");
}

/** Parse one CSV line into raw cells, honoring quotes and escaped quotes. */
export function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
}

/** List `.csv` files in a directory (defaults to the current working dir). */
export function listCsvFiles(dir: string = process.cwd()): string[] {
  return readdirSync(dir).filter((file) => file.endsWith(".csv"));
}

/** True if the file exists, is non-empty, and already contains the header row. */
export function fileHasHeaders(path: string, marker = "Subject ID"): boolean {
  try {
    const content = readFileSync(path, "utf-8");
    return content.trim().length > 0 && content.includes(marker);
  } catch {
    return false;
  }
}

/** Header names for the dynamic media columns: `Image 1..N`, `Video 1..M`. */
export function mediaHeaderColumns(maxImages: number, maxVideos: number): string[] {
  const columns: string[] = [];
  for (let i = 1; i <= maxImages; i++) columns.push(`Image ${i}`);
  for (let i = 1; i <= maxVideos; i++) columns.push(`Video ${i}`);
  return columns;
}

/** URL values for the media columns, truncated / padded to a fixed width. */
export function mediaValueColumns(
  imageUrls: string[],
  videoUrls: string[],
  maxImages: number,
  maxVideos: number
): string[] {
  const pad = (urls: string[], max: number) => {
    const cells = urls.slice(0, max);
    while (cells.length < max) cells.push("");
    return cells;
  };
  return [...pad(imageUrls, maxImages), ...pad(videoUrls, maxVideos)];
}
