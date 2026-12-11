import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { updateLockedJson } from "./locked-json.js";

const DEFAULT_DATA_DIR = fileURLToPath(new URL("../data", import.meta.url));
const FALLBACK_PAUSE_MS = 30 * 60 * 1_000;
const HTTP_DATE = /^(?:[a-z]{3}, \d{2} [a-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT|[a-z]+, \d{2}-[a-z]{3}-\d{2} \d{2}:\d{2}:\d{2} GMT|[a-z]{3} [a-z]{3} {1,2}\d{1,2} \d{2}:\d{2}:\d{2} \d{4})$/i;

function pausePath(dataDir) {
  return join(dataDir, "trending-pause.json");
}

function readPause(filePath) {
  try {
    const saved = JSON.parse(readFileSync(filePath, "utf8"));
    const parsed = new Date(saved?.pausedUntil);
    if (typeof saved?.pausedUntil !== "string" || !Number.isFinite(parsed.getTime())
      || parsed.toISOString() !== saved.pausedUntil) {
      throw new Error("Expected UTC pausedUntil");
    }
    return parsed;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error(`Cannot read GitHub Trending cooldown: ${filePath}`, { cause: error });
  }
}

/** 读取跨 UTC 日的主动暂停；没有记录或已到期则返回 null。 */
export function readTrendingPause({ dataDir = DEFAULT_DATA_DIR, now = new Date() } = {}) {
  const until = readPause(pausePath(dataDir));
  return until && until > now ? until : null;
}

/** 采用 GitHub Retry-After（秒数或 HTTP-date）；没有有效提示时保守等待半小时。 */
export function pauseUntilForResponse(response, now = new Date()) {
  const retryAfter = response.headers?.get("retry-after")?.trim();
  const { status } = response;
  if (status !== 403 && status !== 429 && !(status >= 300 && retryAfter != null)) {
    return null;
  }

  let until;
  if (retryAfter && /^\d+$/.test(retryAfter)) {
    until = now.getTime() + Number(retryAfter) * 1_000;
  } else if (retryAfter && HTTP_DATE.test(retryAfter)) {
    // HTTP-date 的 asctime 旧格式省略 GMT；按 UTC 读取而不是主机时区。
    until = Date.parse(/gmt$/i.test(retryAfter) ? retryAfter : `${retryAfter} GMT`);
  }
  if (!Number.isFinite(new Date(until).getTime())) return new Date(now.getTime() + FALLBACK_PAUSE_MS);
  return new Date(Math.max(now.getTime(), until));
}

/** 持久化较晚的时间，避免并发重跑缩短 GitHub 已要求的等待。 */
export async function saveTrendingPause({ dataDir = DEFAULT_DATA_DIR, until } = {}) {
  if (!(until instanceof Date) || !Number.isFinite(until.getTime())) {
    throw new TypeError("GitHub Trending cooldown requires a valid Date");
  }
  const filePath = pausePath(dataDir);
  const result = await updateLockedJson(filePath, () => {
    const previous = readPause(filePath);
    return { pausedUntil: (previous && previous > until ? previous : until).toISOString() };
  });
  return new Date(result.pausedUntil);
}
