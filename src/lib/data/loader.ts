import fs from "node:fs";
import path from "node:path";
import { normalizeDataset } from "@/lib/data/normalize";
import { DatasetValidationError } from "@/lib/data/validation";
import type { NormalizedDataset } from "@/types/usage";

interface DatasetCacheEntry {
  filePath: string;
  mtimeMs: number;
  dataset: NormalizedDataset;
}

let cachedEntry: DatasetCacheEntry | null = null;

export function getDefaultDatasetPath(): string {
  return path.join(process.cwd(), "data", "service-usage.json");
}

function getFileMtimeOrThrow(customPath?: string): {
  resolvedPath: string;
  mtimeMs: number;
} {
  if (customPath) {
    if (!fs.existsSync(/*turbopackIgnore: true*/ customPath)) {
      throw new DatasetValidationError(
        "DATASET_NOT_FOUND",
        "Service usage dataset file is unavailable on the server.",
      );
    }
    const stat = fs.statSync(/*turbopackIgnore: true*/ customPath);
    return { resolvedPath: customPath, mtimeMs: stat.mtimeMs };
  }

  const defaultPath = path.join(process.cwd(), "data", "service-usage.json");
  if (!fs.existsSync(defaultPath)) {
    throw new DatasetValidationError(
      "DATASET_NOT_FOUND",
      "Service usage dataset file is unavailable on the server.",
    );
  }
  const stat = fs.statSync(defaultPath);
  return { resolvedPath: defaultPath, mtimeMs: stat.mtimeMs };
}

function readTextFile(customPath?: string): string {
  if (customPath) {
    return fs.readFileSync(/*turbopackIgnore: true*/ customPath, "utf8");
  }
  return fs.readFileSync(
    path.join(process.cwd(), "data", "service-usage.json"),
    "utf8",
  );
}

/**
 * Loads, validates, and caches the local service-usage dataset on the server.
 * Automatically invalidates if file mtime changes or forceRefresh is requested.
 */
export function loadNormalizedDataset(options?: {
  filePath?: string;
  forceRefresh?: boolean;
}): NormalizedDataset {
  const customPath = options?.filePath;
  const forceRefresh = options?.forceRefresh ?? false;
  const { resolvedPath, mtimeMs } = getFileMtimeOrThrow(customPath);

  if (
    !forceRefresh &&
    cachedEntry &&
    cachedEntry.filePath === resolvedPath &&
    cachedEntry.mtimeMs === mtimeMs
  ) {
    return cachedEntry.dataset;
  }

  const rawText = readTextFile(customPath);
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new DatasetValidationError(
      "INVALID_JSON",
      `Failed to parse service-usage JSON: ${err instanceof Error ? err.message : "Unknown JSON parse error"}.`,
    );
  }

  const dataset = normalizeDataset(parsed, new Date().toISOString());
  cachedEntry = {
    filePath: resolvedPath,
    mtimeMs,
    dataset,
  };
  return dataset;
}

export function clearDatasetCache(): void {
  cachedEntry = null;
}
