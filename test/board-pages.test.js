import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { load } from "cheerio";
import { generateSite } from "../src/generate-site.js";
import { DEFAULT_BOARDS } from "../src/boards.js";

const repo = (fullName, rank, language, starsInPeriod, starsToday) => ({
  fullName, rank, url: `https://github.com/${fullName}`, language,
  description: "Example project", stars: 1000, starsToday, starsInPeriod,
});

const byKey = (key) => DEFAULT_BOARDS.find((board) => board.key === key);
const board = (date, key, status, repos, extra = {}) => ({
  ...byKey(key), status, fetchedAt: `${date}T00:00:00.000Z`, repos, ...extra,
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "trending-native-pages-"));
  const dataDir = join(root, "data");
  const siteDir = join(root, "site");
  mkdirSync(dataDir);
  const write = (path, contents) => writeFileSync(join(dataDir, path), JSON.stringify(contents));
  const readPage = (path) => load(readFileSync(join(siteDir, path, "index.html"), "utf8"));
  const date = "2026-12-05";
  write(`${date}.json`, { date, repos: [repo("org/global", 1, "TypeScript", 49, 49)] });
  return { dataDir, siteDir, date, write, readPage };
}

it("links from existing home and aggregate pages to configured independent boards before collection", () => {
  const { dataDir, siteDir, readPage } = fixture();
  generateSite({ dataDir, siteDir });
  assert.equal(readPage(".")('nav a[href="./boards/"]').text(), "独立榜");
  const index = readPage("boards");
  assert.equal(index("h1").text(), "GitHub 独立榜单");
  assert.equal(index('a[href="typescript/weekly/"]').text(), "周榜无快照");
  assert.equal(index('a[href="all/monthly/"]').text(), "月榜无快照");
  assert.equal(index('a[href="../"]').filter((_, el) => index(el).text() === "日榜每日归档").length, 1);
  const before = readPage("boards/typescript/weekly");
  assert.match(before(".banner").text(), /没有该榜的抓取记录/);
  assert.doesNotMatch(before("main").text(), /org\/global|0 个仓库|较上次进入榜单/);
  assert.equal(before('.board-tabs a[aria-current="page"]').text(), "周榜");
  assert.equal(before('.board-tabs a[href="../monthly/"]').text(), "月榜");
  assert.match(readPage("weekly")(".lede").text(), /总日榜归档聚合，非 GitHub 原生周榜/);
  assert.equal(readPage("weekly")('a[href="../boards/all/weekly/"]').length, 1);
  assert.equal(readPage("languages/typescript")('a[href="../../boards/typescript/daily/"]').length, 1);
  assert.ok(!existsSync(join(siteDir, "data/boards")));
});

it("renders real local rank, native period stars, distinct statuses and downloadable history", () => {
  const { dataDir, siteDir, date, write, readPage } = fixture();
  mkdirSync(join(dataDir, "boards"));
  const earlier = "2026-12-02";
  const failure = "2026-12-04";
  write(`boards/${earlier}.json`, { date: earlier, boards: [
    board(earlier, "typescript:weekly", "ok", [
      repo("org/keep", 7, "TypeScript", 80), repo("org/drop", 9, "TypeScript", 10),
    ]),
    board(earlier, "python:weekly", "ok", [repo("org/old-python", 8, "Python", 10)]),
  ] });
  write(`boards/${failure}.json`, { date: failure, boards: [
    board(failure, "typescript:weekly", "error", []),
  ] });
  write(`boards/${date}.json`, { date, boards: [
    board(date, "typescript:weekly", "ok", [
      repo("org/keep", 2, "TypeScript", 80), repo("org/added", 4, "TypeScript", null, 123),
    ], { lastAttempt: { status: "error", error: "private transport details" } }),
    board(date, "typescript:daily", "ok", [
      repo("org/daily-only", 6, "TypeScript", null, 0), repo("org/known-zero", 7, "TypeScript", 0, 0),
    ]),
    board(date, "typescript:monthly", "empty", []),
    board(date, "python:weekly", "error", []),
  ] });

  generateSite({ dataDir, siteDir });
  const weekly = readPage("boards/typescript/weekly");
  assert.equal(weekly(".rank").first().text(), "02");
  assert.match(weekly(".card").first().text(), /近 1 周新增 \+80/);
  assert.match(weekly(".card").first().text(), /上升 5 位（原 #7）/);
  assert.match(weekly(".card").first().text(), /上榜 2 \/ 2 天 · 最好 #2/);
  assert.match(weekly(".card").last().text(), /较上次进入/);
  assert.doesNotMatch(weekly(".card").last().text(), /\+0|\+123/);
  assert.match(weekly(".board-insight").text(), /2026-12-05 快照与 2026-12-02 快照相隔 3 天/);
  assert.match(weekly(".board-insight").text(), /近 14 天采集覆盖2 \/ 14 天/);
  assert.match(weekly(".board-insight").text(), /#9 org\/drop/);
  assert.match(weekly(".board-timeline li").last().text(), /保留快照/);
  assert.match(weekly(".banner").text(), /保留该日先前的有效快照/);
  assert.equal(weekly('.lede a').attr("href"), "https://github.com/trending/typescript?since=weekly");
  assert.doesNotMatch(weekly("main").text(), /org\/global|org\/daily-only|private transport details/);

  const daily = readPage("boards/typescript/daily");
  assert.equal(daily(".card").first().find(".delta").length, 0);
  assert.match(daily(".card").last().find(".delta").text(), /\+0/);
  const empty = readPage("boards/typescript/monthly");
  assert.match(empty(".empty").text(), /有效快照.+为空/);
  const stale = readPage("boards/python/weekly");
  assert.match(stale(".banner").text(), /2026-12-05 抓取失败.+不代表最新归档日/);
  assert.match(stale(".lede").text(), /快照日 2026-12-02/);
  assert.equal(stale(".card .repo").text(), "org/old-python");
  for (const day of [date, earlier, failure]) {
    const file = `data/boards/${day}.json`;
    assert.equal(weekly(`[href="../../../${file}"]`).length > 0, true);
    assert.equal(readFileSync(join(siteDir, file), "utf8"),
      readFileSync(join(dataDir, `boards/${day}.json`), "utf8"));
  }
});

it("keeps legacy example snapshots out of analytical windows and cross-day trends", () => {
  const { dataDir, siteDir, write, readPage } = fixture();
  write("2026-12-04.json", { date: "2026-12-04", repos: [repo("org/global", 2, "TypeScript", 10, 10)] });
  const date = "2026-12-06";
  write(`${date}.json`, {
    date, sample: true, repos: [
      repo("org/global", 1, "TypeScript", 90, 90), repo("org/example-only", 2, "FixtureLang", 123, 123),
    ],
  });
  generateSite({ dataDir, siteDir });
  assert.match(readPage(".")(".banner").text(), /示例数据/);
  assert.doesNotMatch(readPage(".")(".card").text(), /连续上榜/);
  assert.match(readPage("weekly")(".card").text(), /\+59 \(7天\)/);
  assert.match(readPage("weekly")(".lede").text(), /有 2 天真实快照/);
  assert.doesNotMatch(readPage("languages")("main").text(), /FixtureLang/);
  assert.doesNotMatch(readPage("trends")("main").text(), /org\/example-only|累计上榜 3 天/);
  assert.match(readPage("boards")(".lede").text(), /2026-12-05/);
});
