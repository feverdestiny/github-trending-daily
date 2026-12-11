import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { load } from "cheerio";
import { generateSite } from "../src/generate-site.js";
import { DEFAULT_BOARDS } from "../src/boards.js";

const date = "2026-12-11";
const previousDate = "2026-12-09";
const project = (fullName, rank, description = "原始仓库简介") => ({
  fullName, rank, description, url: "https://github.com/" + fullName, language: "Python",
  stars: 50, starsInPeriod: 5, starsToday: 5, topics: ["example"], tldr: "原文导读",
});
const weekly = DEFAULT_BOARDS.find((board) => board.key === "python:weekly");
const daily = DEFAULT_BOARDS.find((board) => board.key === "python:daily");

function setup() {
  const root = mkdtempSync(join(tmpdir(), "i18n-trending-"));
  const dataDir = join(root, "data");
  const siteDir = join(root, "site");
  mkdirSync(join(dataDir, "boards"), { recursive: true });
  const write = (f, value) => writeFileSync(join(dataDir, f), JSON.stringify(value));
  write(date + ".json", { date, repos: [project("org/real", 1), project("org/no-description", 2, "")] });
  write(previousDate + ".json", { date: previousDate, repos: [project("org/prev", 1)] });
  write("boards/" + date + ".json", {
    date, boards: [
      { ...weekly, status: "ok", fetchedAt: date + "T01:00:00Z", repos: [project("org/moves", 1), project("org/new", 2)] },
      { ...daily, status: "error", fetchedAt: date + "T01:00:00Z", repos: [] },
    ],
  });
  write("boards/" + previousDate + ".json", {
    date: previousDate, boards: [
      { ...weekly, status: "ok", fetchedAt: previousDate + "T01:00:00Z", repos: [project("org/dropped", 1), project("org/moves", 2)] },
      { ...daily, status: "ok", fetchedAt: previousDate + "T01:00:00Z", repos: [project("org/prev", 1)] },
    ],
  });
  generateSite({ dataDir, siteDir, siteUrl: "https://example.org/subdir/" });
  return {
    dataDir, siteDir,
    open: (url) => load(readFileSync(join(siteDir, url), "utf8")),
  };
}

test("keeps Chinese routes, links to the same English route, and shares RSS, CSS and raw data", () => {
  const { open, dataDir, siteDir } = setup();
  const zh = open("boards/python/weekly/index.html");
  const en = open("en/boards/python/weekly/index.html");
  assert.equal(zh("html").attr("lang"), "zh-CN");
  assert.equal(en("html").attr("lang"), "en");
  assert.equal(zh(".locale-switch").attr("href"), "../../../en/boards/python/weekly/");
  assert.equal(en(".locale-switch").attr("href"), "../../../../boards/python/weekly/");
  assert.equal(en('link[rel="stylesheet"]').attr("href"), "../../../../assets/style.css");
  assert.equal(en('.feed-link').attr("href"), "../../../../feed.xml");
  assert.equal(en('.board-tabs a[aria-current="page"]').text(), "Weekly");
  assert.equal(en("h1").text(), "Python · Weekly");
  assert.equal(en('link[rel="canonical"]').attr("href"), "https://example.org/subdir/en/boards/python/weekly/");
  assert.equal(en('link[hreflang="zh-CN"]').attr("href"), "https://example.org/subdir/boards/python/weekly/");
  assert.equal(zh('link[hreflang="en"]').attr("href"), "https://example.org/subdir/en/boards/python/weekly/");
  assert.equal(en('link[hreflang="x-default"]').attr("href"), "https://example.org/subdir/boards/python/weekly/");
  assert.equal(en('.data-line a').attr("href"), "../../../../data/boards/2026-12-11.json");
  assert.deepEqual(readFileSync(join(siteDir, "data", date + ".json")), readFileSync(join(dataDir, date + ".json")));
  assert.equal(open("en/index.html")(".locale-switch").attr("href"), "../");
  assert.equal(open("en/index.html")(".coverage a[href='./boards/python/daily/']").attr("title"), "Python Daily: Fetch failed");
});

test("translates trend and empty-state UI but preserves repository-supplied content", () => {
  const { open } = setup();
  const en = open("en/boards/python/weekly/index.html");
  assert.match(en(".board-insight").text(), /Comparing 2026-12-11 with 2026-12-09, 2 days apart/);
  assert.match(en(".rank-search label").text(), /Search this board/);
  assert.match(en(".streak").first().text(), /Up 1 from #2/);
  assert.match(en(".board-insight").text(), /#1 org\/dropped/);
  assert.equal(en(".repo").first().text(), "org/moves");
  assert.equal(en(".desc").first().text(), "原始仓库简介");
  const home = open("en/index.html");
  assert.equal(home(".tldr-tag").first().text(), "AI summary");
  assert.match(home(".tldr").first().text(), /原文导读/);
  assert.equal(home(".desc").last().text(), "No description");
  const failed = open("en/boards/python/daily/index.html");
  assert.match(failed(".banner").text(), /2026-12-11: fetch failed. The latest valid snapshot is shown below/);
  assert.equal(failed(".repo").first().text(), "org/prev");
  assert.match(open("en/boards/python/monthly/index.html")(".banner").text(), /no collection record/);
  assert.equal(open("en/404.html")("h1").text(), "Page not found");
});
