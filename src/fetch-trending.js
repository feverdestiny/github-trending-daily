import { randomUUID } from "node:crypto";
import { linkSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { enrichRepos } from "./enrich.js";
import { ParseError, parseTrendingHtml } from "./parse-trending.js";
import { enrichWithTldr } from "./tldr.js";
import { pauseUntilForResponse, readTrendingPause, saveTrendingPause } from "./trending-pause.js";

export const TRENDING_URL = "https://github.com/trending?since=daily";

const USER_AGENT = "github-trending-daily/1.0 (+https://github.com/feverdestiny/github-trending-daily)";

class SourcePausedError extends Error {
  constructor(message, until) {
    super(message);
    this.until = until;
  }
}
class TrendingLayoutError extends Error {}

/** 单次抓取最多尝试的次数（含首次）。 */
export const FETCH_MAX_ATTEMPTS = 3;

/** 首次重试前的基础等待毫秒数，之后按指数退避（base、base*2、base*4…）。 */
export const FETCH_RETRY_BASE_MS = 500;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const sampleFixturePath = join(repoRoot, "test/fixtures/trending-sample.html");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 读取当日已有的旧快照（若存在），作为 AI 导读的同日缓存来源。
 * 文件不存在/损坏一律返回 null，绝不影响主流程。
 * @param {string} dataDir
 * @param {string} date
 */
function readSameDayDigest(dataDir, date) {
  try {
    return JSON.parse(readFileSync(join(dataDir, `${date}.json`), "utf8"));
  } catch {
    return null;
  }
}

/**
 * 写完再发布：真实快照用同目录 rename 原子替换；示例只允许创建新日期，
 * 用 link 的 EEXIST 而非「先判断再覆盖」，避免并发重跑以示例覆盖实抓。
 */
function saveSnapshot(dataDir, digest) {
  mkdirSync(dataDir, { recursive: true });
  const filePath = join(dataDir, `${digest.date}.json`);
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tempPath, `${JSON.stringify(digest, null, 2)}\n`, { flag: "wx" });
    if (digest.sample) {
      try {
        linkSync(tempPath, filePath);
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
        const existing = JSON.parse(readFileSync(filePath, "utf8"));
        if (existing?.date !== digest.date || !Array.isArray(existing.repos) || !existing.repos.length) {
          throw new Error(`Cannot reuse invalid snapshot: ${filePath}`);
        }
        return { filePath, digest: existing, preserved: true };
      }
    } else {
      renameSync(tempPath, filePath);
    }
    return { filePath, digest, preserved: false };
  } finally {
    rmSync(tempPath, { force: true });
  }
}

/**
 * @param {Date} [now]
 * @returns {string} UTC 日历日，YYYY-MM-DD
 */
export function utcDate(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

/**
 * 拉取趋势页并可在重试边界内验证 HTML。主动限流或拒绝时结束本轮，
 * 不在同一轮继续请求其他榜单。
 * 通过 options.fetch 注入便于测试。
 * @param {{
 *   fetch?: typeof fetch,
 *   timeoutMs?: number,
 *   maxAttempts?: number,
 *   retryBaseMs?: number,
 *   validateHtml?: (html: string) => void,
 *   clock?: () => Date
 * }} [options]
 * @returns {Promise<string>}
 */
export async function fetchTrendingHtml(options = {}) {
  const fetchFn = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const maxAttempts = Math.max(1, options.maxAttempts ?? FETCH_MAX_ATTEMPTS);
  const retryBaseMs = options.retryBaseMs ?? FETCH_RETRY_BASE_MS;

  let lastError;
  let layoutError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (attempt > 1) {
      await sleep(retryBaseMs * 2 ** (attempt - 2));
    }

    try {
      let response;
      try {
        response = await fetchFn(TRENDING_URL, {
          headers: {
            "User-Agent": USER_AGENT,
            Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
          },
          redirect: "follow",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`Failed to request ${TRENDING_URL}: ${reason}`);
      }

      if (!response.ok) {
        const message = `GitHub trending returned HTTP ${response.status} ${response.statusText}`;
        const until = pauseUntilForResponse(response, options.clock?.() ?? new Date());
        if (until) throw new SourcePausedError(message, until);
        throw new Error(message);
      }
      const html = await response.text();
      if (html.trim().length < 200) {
        throw new ParseError(
          `Trending HTML is unexpectedly short (${html.length} bytes). The response may be partial or blocked.`,
        );
      }
      try {
        options.validateHtml?.(html);
      } catch (error) {
        if (!(error instanceof ParseError)) throw error;
        throw new TrendingLayoutError(error.message, { cause: error });
      }
      return html;
    } catch (error) {
      if (error instanceof SourcePausedError) throw error;
      if (error instanceof TrendingLayoutError) layoutError = error;
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  throw layoutError ?? lastError;
}

/**
 * 抓取并写入 data/YYYY-MM-DD.json。
 * 实抓失败（重试耗尽）时降级为仓库内置的示例数据，并在快照中显式标注
 * `sample: true`（站点据此显示「示例数据」，不会当成真实榜单发布）。
 * 同日已存在快照时，降级和显式示例模式都保留原文件，不刷新其抓取时间。
 *
 * 快照 Schema v2：解析完成后通过 GitHub REST API 为每个仓库就地补齐可选字段
 * `topics: string[]`、`license: string | null`（SPDX id）、`ownerAvatarUrl: string | null`。
 * 单仓库富集失败（404/限流/网络）只警告不抛出，该仓库不写入这三个字段——
 * 字段缺省即「富集不可用」，因此 v1 旧快照（无这些字段）与 v2 永远兼容。
 * 示例数据路径（显式 `--sample` 或实抓失败降级）不做富集：样本并非真实榜单，
 * 且降级恰恰发生在网络不可用时，保持该路径完全离线。
 *
 * AI 一句话导读（可选）：配置了 TLDR_API_KEY（任意 OpenAI 兼容端点）时，
 * 在富集之后对前 N 名（默认 5）生成一句中文导读，就地写入 `tldr` 字段并随
 * 快照永久缓存。同日重跑会先按 fullName 从旧快照搬回已缓存的 tldr，因此
 * 重跑不重复调用；未配置 key、示例路径、调用失败都静默跳过，绝不阻断发布。
 *
 * @param {{
 *   dataDir?: string,
 *   now?: Date,
 *   clock?: () => Date,
 *   fetch?: typeof fetch,
 *   html?: string,
 *   sample?: boolean,
 *   timeoutMs?: number,
 *   maxAttempts?: number,
 *   retryBaseMs?: number,
 *   enrich?: boolean,
 *   githubClient?: (fullName: string) => Promise<import("./enrich.js").RepoMetadata>,
 *   token?: string,
 *   enrichTimeoutMs?: number,
 *   tldr?: boolean,
 *   tldrClient?: (repos: import("./tldr.js").TldrRepoFacts[]) => Promise<unknown>,
 *   tldrApiKey?: string
 * }} [options] `githubClient` 注入 GitHub API 假客户端便于测试（票 02 的
 *   注入点模式）；缺省时使用基于 fetch 的真实实现，鉴权取 `token` 或环境变量
 *   GITHUB_TOKEN。`enrich: false` 可整体跳过富集。`tldrClient` 注入 LLM 假
 *   客户端（票 08 注入点模式）；导读的启用以显式传参为准——`tldrApiKey`
 *   由调用方传入（scripts/fetch.js、scripts/update.js 从 TLDR_API_KEY 环境变量
 *   读取后传入），runFetch 自身不读该环境变量，保证测试在任何环境下零 LLM
 *   网络。`tldr: false` 可整体跳过导读。
 */
export async function runFetch(options = {}) {
  const dataDir = options.dataDir ?? join(repoRoot, "data");
  const now = options.now ?? new Date();
  const date = utcDate(now);
  const explicitSample = options.sample === true;

  let repos;
  let useSample = explicitSample;
  if (options.html !== undefined) {
    repos = parseTrendingHtml(options.html);
  } else if (!explicitSample) {
    const pausedUntil = readTrendingPause({ dataDir, now });
    if (pausedUntil) return { sourcePaused: true, pausedUntil };
    try {
      await fetchTrendingHtml({
        fetch: options.fetch,
        timeoutMs: options.timeoutMs,
        maxAttempts: options.maxAttempts,
        retryBaseMs: options.retryBaseMs,
        clock: options.clock,
        validateHtml: (html) => { repos = parseTrendingHtml(html); },
      });
    } catch (error) {
      if (error instanceof TrendingLayoutError) throw error;
      if (error instanceof SourcePausedError) {
        await saveTrendingPause({ dataDir, until: error.until });
        return { sourcePaused: true, pausedUntil: error.until };
      }
      console.warn(`[fetch] Live fetch failed: ${error.message}. Keeping today's snapshot or using labeled sample data.`);
      useSample = true;
    }
  }
  repos ??= parseTrendingHtml(readFileSync(sampleFixturePath, "utf8"));

  const digest = {
    date,
    fetchedAt: now.toISOString(),
    source: TRENDING_URL,
    repos,
    ...(useSample ? { sample: true } : {}),
  };

  if (!useSample) {
    if (options.enrich !== false) {
      await enrichRepos(repos, {
        client: options.githubClient,
        token: options.token,
        timeoutMs: options.enrichTimeoutMs,
        fetch: options.fetch,
      });
    }

    if (options.tldr !== false) {
      // 仅实抓路径生成导读；同日旧快照作为永久缓存传入（缓存优先，零重复调用）。
      // apiKey 显式传 "" 封住 tldr.js 里的环境变量回落：是否启用只取决于
      // 调用方（scripts 从 TLDR_API_KEY 读入后传 tldrApiKey）或注入的 tldrClient，
      // 因此任何环境下跑 runFetch 的测试都不会发起 LLM 请求。
      await enrichWithTldr(digest, {
        client: options.tldrClient,
        apiKey: options.tldrApiKey ?? "",
        previous: readSameDayDigest(dataDir, date),
        fetch: options.fetch,
      });
    }
  }

  return saveSnapshot(dataDir, digest);
}
