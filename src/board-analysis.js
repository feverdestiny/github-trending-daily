import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const BOARD_PERIODS = {
  daily: { name: "日榜", stars: "近 1 天新增" },
  weekly: { name: "周榜", stars: "近 1 周新增" },
  monthly: { name: "月榜", stars: "近 1 月新增" },
};

const BOARD_KEY = /^([a-z0-9]+(?:-[a-z0-9]+)*):(daily|weekly|monthly)$/;
const ARCHIVE_NAME = /^(\d{4}-\d{2}-\d{2})\.json$/;
const STATUSES = new Set(["ok", "empty", "error"]);
const DAY_MS = 86400000;
export const BOARD_WINDOW_DAYS = 14;

function dayBefore(date, days) {
  return new Date(Date.parse(date) - days * DAY_MS).toISOString().slice(0, 10);
}

export function loadBoardArchives(dataDir) {
  const dir = join(dataDir, "boards");
  let files;
  try {
    files = readdirSync(dir);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }

  return files.filter((name) => ARCHIVE_NAME.test(name)).sort().map((name) => {
    const date = name.match(ARCHIVE_NAME)[1];
    const archive = JSON.parse(readFileSync(join(dir, name), "utf8"));
    if (archive?.date !== date || !Array.isArray(archive.boards)) {
      throw new Error(`Invalid board archive: ${name}`);
    }
    return archive;
  });
}

/** 按 key 分组；配置与曾采集过的榜都保留。名次历史始终限定同一来源和周期。 */
export function buildBoardCatalog(archives, definitions = []) {
  const byKey = new Map();
  function add(definition, date) {
    const { key, language, period, source } = definition ?? {};
    const match = String(key).match(BOARD_KEY);
    if (!match || period !== match[2] || !language || !source) {
      throw new Error(`Invalid board definition: ${key}`);
    }
    if (!byKey.has(key)) {
      byKey.set(key, { key, language, period, languageSlug: match[1], source, observations: [] });
    }
    const board = byKey.get(key);
    if (date === undefined) return;
    if (!STATUSES.has(definition.status) || !Array.isArray(definition.repos)) {
      throw new Error(`Invalid board status or repos: ${date} ${key}`);
    }
    if (board.observations.at(-1)?.date === date) {
      throw new Error(`Duplicate board observation: ${date} ${key}`);
    }
    board.observations.push({ ...definition, date });
  }

  // 历史榜缺配置时，以最近一次记录的来源为准。
  for (const definition of definitions) add(definition);
  for (const archive of [...archives].sort((a, b) => b.date.localeCompare(a.date))) {
    for (const definition of archive.boards) add(definition, archive.date);
  }
  return [...byKey.values()];
}

function rankedRepos(observation) {
  const repos = new Map();
  if (observation?.status !== "ok") return repos;
  for (const repo of observation.repos) {
    if (typeof repo?.fullName !== "string" || !repo.fullName.trim() ||
        !Number.isInteger(repo.rank) || repo.rank < 1) continue;
    const key = repo.fullName.toLowerCase();
    if (!repos.has(key) || repo.rank < repos.get(key).rank) repos.set(key, repo);
  }
  return repos;
}

/**
 * 独立榜按实际快照日期看覆盖；同来源 14 天内比较最近两份有效结果。
 * 不用总榜补缺，不把采集失败当未上榜，不累加重叠周/月窗口的星标。
 */
export function analyzeBoard(board, asOf) {
  const history = board.observations.filter((item) => item.source === board.source && item.date <= asOf);
  const byDate = new Map(history.map((item) => [item.date, item]));
  const timeline = Array.from({ length: BOARD_WINDOW_DAYS }, (_, i) => {
    const date = dayBefore(asOf, BOARD_WINDOW_DAYS - 1 - i);
    const item = byDate.get(date);
    return { date, status: item?.status ?? "missing", lastAttempt: item?.lastAttempt?.status };
  });
  const isObserved = ({ status }) => status === "ok" || status === "empty";
  const observed = history.filter(isObserved);
  const displayed = observed[0] ?? null;
  const current = byDate.get(asOf) ?? null;
  const cutoff = timeline[0].date;
  const recent = observed.filter((item) => item.date >= cutoff);
  const previous = recent[1] ?? null;
  const previousRepos = rankedRepos(previous);
  const latestRepos = rankedRepos(displayed);
  const appearances = new Map();
  for (const item of recent) {
    for (const [key, { rank }] of rankedRepos(item)) {
      const stat = appearances.get(key) ?? { days: 0, bestRank: rank };
      appearances.set(key, { days: stat.days + 1, bestRank: Math.min(stat.bestRank, rank) });
    }
  }

  const rows = [...latestRepos].map(([key, repo]) => {
    const previousRank = previousRepos.get(key)?.rank ?? null;
    return { repo, previousRank, recent: appearances.get(key) ?? null };
  }).sort((a, b) => a.repo.rank - b.repo.rank);
  const comparison = previous ? {
    date: previous.date,
    elapsedDays: (Date.parse(displayed.date) - Date.parse(previous.date)) / DAY_MS,
    added: rows.filter((row) => row.previousRank === null).length,
    retained: rows.filter((row) => row.previousRank !== null).length,
    removed: [...previousRepos].filter(([key]) => !latestRepos.has(key)).map(([, repo]) => repo),
  } : null;

  return { current, displayed, timeline, coverage: recent.length, rows, comparison };
}
