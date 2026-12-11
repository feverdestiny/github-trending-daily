import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { utcDate } from "./fetch-trending.js";
import { parseTrendingBoardHtml } from "./parse-trending.js";
import { sleep, updateLockedJson } from "./locked-json.js";
import { pauseUntilForResponse, readTrendingPause, saveTrendingPause } from "./trending-pause.js";

export { pauseUntilForResponse, readTrendingPause, saveTrendingPause } from "./trending-pause.js";

const LANGUAGES = [
  ["all", "All languages", ""],
  ["javascript", "JavaScript", "javascript"],
  ["typescript", "TypeScript", "typescript"],
  ["python", "Python", "python"],
  ["go", "Go", "go"],
  ["rust", "Rust", "rust"],
  ["java", "Java", "java"],
  ["c-plus-plus", "C++", "c++"],
  ["shell", "Shell", "shell"],
];
const PERIODS = ["daily", "weekly", "monthly"];

export const DEFAULT_BOARDS = Object.freeze(LANGUAGES.flatMap(([languageSlug, language, githubSlug]) =>
  PERIODS.filter((period) => languageSlug !== "all" || period !== "daily").map((period) => Object.freeze({
    key: `${languageSlug}:${period}`,
    language,
    languageSlug,
    period,
    source: `https://github.com/trending${githubSlug ? `/${githubSlug}` : ""}?since=${period}`,
  })),
));

const BOARD_ORIGIN = "https://github.com";
const DEFAULT_DATA_DIR = fileURLToPath(new URL("../data", import.meta.url));
const REQUEST_INTERVAL_MS = 1_250;
const REQUEST_RETRY_MS = 2_500;
const REQUEST_TIMEOUT_MS = 10_000;
const FAILURE_LIMIT = 3;
const USER_AGENT = "github-trending-daily (+https://github.com/feverdestiny/github-trending-daily)";

function validateDefinitions(boards) {
  const seen = new Set();
  for (const { key, language, languageSlug, period, source } of boards) {
    const url = new URL(source);
    if (url.origin !== BOARD_ORIGIN || url.username || url.password || url.hash
      || !/^\/trending(?:\/[a-z0-9+#-]+)?$/.test(decodeURIComponent(url.pathname))
      || !PERIODS.includes(period) || url.search !== `?since=${period}`
      || !language || !/^[a-z0-9-]+$/.test(languageSlug)
      || key !== `${languageSlug}:${period}` || seen.has(key)) {
      throw new Error(`Invalid or duplicate trending board: ${key}`);
    }
    seen.add(key);
  }
}

function readArchive(filePath, date) {
  let archive;
  try {
    archive = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return { date, boards: [] };
    throw new Error(`Cannot read trending boards archive: ${filePath}`, { cause: error });
  }

  if (archive?.date !== date || !Array.isArray(archive.boards)
    || new Set(archive.boards.map((board) => board?.key)).size !== archive.boards.length
    || archive.boards.some((board) => !board?.key || !board.source
      || !Number.isFinite(Date.parse(board.fetchedAt)) || !Array.isArray(board.repos)
      || (board.status === "ok" ? !board.repos.length
        : !["empty", "error"].includes(board.status) || board.repos.length > 0))) {
    throw new Error(`Invalid trending boards archive: ${filePath}`);
  }
  return archive;
}

function saveArchive(filePath, date, updates, wait) {
  // 重新读盘，合并同日并发重跑写入的有效板块。
  return updateLockedJson(filePath, () => {
    const previous = readArchive(filePath, date);
    const byKey = new Map(previous.boards.map((board) => [board.key, board]));
    for (const board of updates) {
      const stored = byKey.get(board.key);
      if (stored?.status === "ok" || (stored && board.status !== "ok"
        && Date.parse(stored.fetchedAt) > Date.parse(board.fetchedAt))) continue;
      byKey.set(board.key, board);
    }
    return { date, boards: [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key, "en")) };
  }, wait);
}

async function requestBoard(board, { fetch, wait, dataDir, clock }) {
  let error;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    // 串行请求；若瞬时网络失败或 5xx，只额外重试一次并延长等待。
    await wait(attempt ? REQUEST_RETRY_MS : REQUEST_INTERVAL_MS);
    const pausedUntil = readTrendingPause({ dataDir, now: clock() });
    if (pausedUntil) return { error, pausedUntil };
    let response;
    let html;
    try {
      response = await fetch(board.source, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html",
          "Accept-Language": "en-US,en;q=0.9",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.status === 200) html = await response.text();
    } catch (cause) {
      error = cause?.name === "TimeoutError" || cause?.name === "AbortError"
        ? "GitHub request timed out" : "GitHub network request failed";
      continue;
    }

    if (response.status !== 200) {
      await response.body?.cancel().catch(() => {});
      error = `GitHub returned HTTP ${response.status}`;
      // 不换代理、不拿其他身份绕过 GitHub 的限流/拒绝，也不在指示等待期间继续请求。
      const until = pauseUntilForResponse(response, clock());
      if (until) return { error, pausedUntil: await saveTrendingPause({ dataDir, until }) };
      if (response.status >= 500) continue;
      break;
    }

    try {
      const contentType = response.headers?.get("content-type");
      if (contentType && !contentType.toLowerCase().startsWith("text/html")) {
        return { error: "GitHub response was not HTML" };
      }
      return { repos: parseTrendingBoardHtml(html, board) };
    } catch (cause) {
      return { error: cause.message };
    }
  }
  return { error };
}

/**
 * 采集并归档 GitHub 独立榜，不写旧的 data/YYYY-MM-DD.json。
 * now 决定批次的 UTC 日期，clock 则记录每个请求完成的 UTC 时间。
 * options.boards 可挑选/配置子榜，fetch / wait / clock 可注入以便离线验证。
 */
export async function collectTrendingBoards(options = {}) {
  if (options.sample) return { filePath: null, archive: null, warnings: [] };
  const boards = options.boards ?? DEFAULT_BOARDS;
  validateDefinitions(boards);

  const date = utcDate(options.now);
  const dataDir = options.dataDir ?? DEFAULT_DATA_DIR;
  const filePath = join(dataDir, "boards", `${date}.json`);
  const previous = readArchive(filePath, date);
  const completed = new Set(previous.boards.filter(({ status }) => status === "ok").map(({ key }) => key));
  const pending = boards.filter(({ key }) => !completed.has(key));
  const fetch = options.fetch ?? globalThis.fetch;
  const wait = options.wait ?? sleep;
  const clock = options.clock ?? (() => new Date());

  const result = { filePath: previous.boards.length ? filePath : null, archive: previous, warnings: [] };
  if (!pending.length) return result;
  let pausedUntil = readTrendingPause({ dataDir, now: clock() });
  if (pausedUntil) {
    result.warnings.push(`GitHub Trending cooldown until ${pausedUntil.toISOString()}; no board requests made.`);
    return result;
  }

  const updates = [];
  const warnings = result.warnings;
  let failedInARow = 0;
  for (const board of pending) {
    const request = await requestBoard(board, { fetch, wait, dataDir, clock });
    const { repos, error } = request;
    pausedUntil = request.pausedUntil;
    // 另一个进程可能在等待期间进入冷却；未发出的请求没有观察时间，也不写归档。
    if (pausedUntil && !error) {
      warnings.push(`GitHub Trending cooldown until ${pausedUntil.toISOString()}; ${pending.length - updates.length} board(s) not requested.`);
      break;
    }
    const fetchedAt = clock().toISOString();
    if (error) {
      updates.push({ ...board, fetchedAt, status: "error", repos: [], error });
      warnings.push(`${board.key}: ${error}`);
      failedInARow += 1;
    } else {
      updates.push({ ...board, fetchedAt, status: repos.length ? "ok" : "empty", repos });
      failedInARow = 0;
    }
    if (pausedUntil || failedInARow >= FAILURE_LIMIT) {
      const skipped = pending.length - updates.length;
      if (pausedUntil) {
        warnings.push(`GitHub Trending cooldown until ${pausedUntil.toISOString()}; ${skipped} board(s) not requested.`);
      } else if (skipped) {
        warnings.push(`Stopped after consecutive errors; ${skipped} board(s) not requested.`);
      }
      break;
    }
  }

  // GitHub 返回的成功榜（包括并发期间可能写入的）不会被空榜或错误替换。
  if (!updates.length) return result;
  const archive = await saveArchive(filePath, date, updates, wait);
  return { filePath, archive, warnings };
}
