import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { load } from "cheerio";
import { dashboardMetrics } from "../src/dashboard.js";
import { collectDailyProjects } from "../src/daily-explore.js";
import { DEFAULT_BOARDS } from "../src/boards.js";
import { generateSite } from "../src/generate-site.js";

test("explore combines only real daily observations and retains all unique source links", () => {
  const global = { repos: [{ fullName: "org/alpha", topics: [] }] };
  const boards = [
    { key: "python:daily", language: "Python", period: "daily", status: "ok", repos: [
      { fullName: "ORG/Alpha" }, { fullName: "org/beta" }, { fullName: "org/.." },
    ] },
    { key: "python:weekly", period: "weekly", status: "ok", repos: [{ fullName: "week/not-daily" }] },
    { key: "go:daily", period: "daily", status: "error", repos: [{ fullName: "fail/not-real" }] },
  ];
  const results = collectDailyProjects(global, boards);
  assert.deepEqual(results.map(({repo}) => repo.fullName), ["org/alpha", "org/beta"]);
  assert.deepEqual([...results[0].sources.keys()], ["../", "../boards/python/daily/"]);
  assert.equal(collectDailyProjects({ ...global, sample: true }, []).length, 0);
  const statuses = ["ok", "empty", "error", undefined].map((status) => ({ analysis: { current: status && { status } } }));
  assert.deepEqual(dashboardMetrics(global, statuses, boards),
    { available: 2, configured: 4, daily: 2, known: 1 });
});

test("dashboard links to independent statuses, searchable daily projects and preserved archives", () => {
  const root = mkdtempSync(join(tmpdir(), "trendscope-"));
  const dataDir = join(root, "data");
  const siteDir = join(root, "site");
  mkdirSync(join(dataDir, "boards"), { recursive: true });
  const date = "2026-12-11";
  const snapshot = { date, repos: [{ rank: 1, fullName: "org/first", url: "https://github.com/org/first", topics: ["cli"] }] };
  const native = { date, boards: [
    { ...DEFAULT_BOARDS.find((x) => x.key === "python:daily"), status: "ok", repos: [
      { rank: 1, fullName: "org/first" }, { rank: 2, fullName: "org/second" },
    ] },
    { ...DEFAULT_BOARDS.find((x) => x.key === "python:weekly"), status: "error", repos: [] },
  ] };
  writeFileSync(join(dataDir, date + ".json"), JSON.stringify(snapshot));
  writeFileSync(join(dataDir, "boards", date + ".json"), JSON.stringify(native));
  generateSite({ dataDir, siteDir });
  const read = (name) => load(readFileSync(join(siteDir, name, "index.html"), "utf8"));
  const home = read(".");
  assert.equal(home("h1").text(), "GitHub 热门雷达");
  assert.equal(home(".coverage [href='./boards/python/daily/']").attr("aria-label"), "Python 日榜：有数据");
  assert.equal(home(".coverage [href='./boards/python/weekly/']").attr("aria-label"), "Python 周榜：采集失败");
  assert.equal(home(".coverage [href='./boards/python/monthly/']").attr("aria-label"), "Python 月榜：未采集");
  assert.match(home(".signal-grid").text(), /日榜去重仓库2/);

  const projects = read("explore");
  assert.equal(projects(".card").length, 2);
  assert.equal(projects(".card").first().find(".project-sources a").length, 2);
  assert.equal(projects(".rank").length, 0);
  assert.equal(projects("#rank-query").attr("aria-controls"), "rank-results");
  assert.equal(read("boards/python/daily")(".coverage-strip i").length, 14);
  assert.equal(read("boards/python/daily")(".coverage-strip .is-ok").length, 1);
  assert.equal(read("days/" + date)(".card").length, 1);
  assert.equal(readFileSync(join(siteDir, "data", date + ".json"), "utf8"), JSON.stringify(snapshot));
});
