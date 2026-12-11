import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { collectTrendingBoards, DEFAULT_BOARDS } from "../src/boards.js";
import { tmpDataDir } from "./helpers.js";

const date = "2026-12-11";
const now = new Date(`${date}T10:00:00Z`);
const loggedAt = `${date}T10:01:14.960Z`;
const clock = () => new Date(loggedAt);
const noWait = async () => {};
const boardOf = (key) => DEFAULT_BOARDS.find((board) => board.key === key);
const tsDay = boardOf("typescript:daily");
const tsWeek = boardOf("typescript:weekly");
const tsMonth = boardOf("typescript:monthly");
const pyDay = boardOf("python:daily");
const allWeek = boardOf("all:weekly");
const buildOptions = (dataDir, overrides) => ({
  now, clock, wait: noWait, dataDir, ...overrides,
});
const htmlResponse = (html, options) => new Response(html, {
  headers: { "Content-Type": "text/html; charset=utf-8" }, ...options,
});
const card = (repo, label) => `
<article class="Box-row">
  <h2><a href="/${repo}">${repo}</a></h2>
  <p>Demo repo</p>
  <span itemprop="programmingLanguage">TypeScript</span>
  <a href="/${repo}/stargazers">2,714</a>
  ${label ? `<span class="float-sm-right">${label}</span>` : ""}
</article>`;
const trendingHtml = (board, content, selected = board.source) => {
  const canonical = new URL(board.source);
  canonical.search = "";
  return `<!DOCTYPE html><html><head><link rel="canonical" href="${canonical}"></head><body>
    <main><div class="Box"><div class="Box-header"><details id="select-menu-date">
    <a role="menuitemradio" aria-checked="true" href="${selected}">Selected period</a>
    </details></div><div>${content}</div></div></main>
    </body></html>`;
};
const repoResponse = (board, repo, label) => htmlResponse(trendingHtml(board, card(repo, label)));
const emptyState = '<div class="blankslate"><h2 class="blankslate-heading">It looks like we don’t have any trending repositories for your choices.</h2></div>';

describe("collectTrendingBoards", () => {
  it("configures independent daily/weekly/monthly language boards and all-language week/month", () => {
    assert.equal(DEFAULT_BOARDS.length, 26);
    assert.equal(new Set(DEFAULT_BOARDS.map(({ source }) => source)).size, DEFAULT_BOARDS.length);
    assert.equal(boardOf("all:daily"), undefined);
    assert.equal(boardOf("c-plus-plus:weekly").source, "https://github.com/trending/c++?since=weekly");
  });

  it("archives real direct-source observations without mixing period counts or altering the legacy snapshot", async () => {
    const dataDir = tmpDataDir();
    const oldFile = join(dataDir, `${date}.json`);
    const oldSnapshot = '{"legacy":true}\n';
    mkdirSync(dataDir);
    writeFileSync(oldFile, oldSnapshot);
    const calls = [];
    const { filePath, archive, warnings } = await collectTrendingBoards(buildOptions(dataDir, {
      boards: [tsDay, tsWeek, tsMonth, allWeek],
      fetch: async (url, options) => {
        calls.push(url);
        assert.equal(options.redirect, "manual");
        assert.match(options.headers["User-Agent"], /^github-trending-daily /);
        if (url === tsDay.source) return repoResponse(tsDay, "acme/today", "7 stars today");
        if (url === tsWeek.source) return repoResponse(tsWeek, "acme/this-week", "4,693 stars this week");
        if (url === tsMonth.source) return repoResponse(tsMonth, "acme/this-month");
        return repoResponse(allWeek, "acme/all", "0 stars this week");
      },
    }));
    assert.deepEqual(calls, [tsDay.source, tsWeek.source, tsMonth.source, allWeek.source]);
    assert.deepEqual(warnings, []);
    assert.equal(filePath, join(dataDir, "boards", `${date}.json`));
    assert.equal(archive.date, date);
    const [all, day, month, week] = archive.boards;
    assert.ok(archive.boards.every((board) => board.fetchedAt === loggedAt && board.status === "ok"));
    assert.equal(day.repos[0].starsInPeriod, 7);
    assert.equal(day.repos[0].starsToday, 7);
    assert.equal(week.repos[0].starsInPeriod, 4693);
    assert.equal(week.repos[0].stars, 2714);
    assert.equal(week.repos[0].starsToday, undefined);
    assert.equal(month.repos[0].starsInPeriod, null);
    assert.equal(month.repos[0].starsToday, undefined);
    assert.equal(all.repos[0].starsInPeriod, 0);
    assert.equal(readFileSync(oldFile, "utf8"), oldSnapshot);
    assert.deepEqual(JSON.parse(readFileSync(filePath, "utf8")), archive);
  });

  it("distinguishes confirmed zero rows, unparseable responses, and wrong source variants", async () => {
    const result = await collectTrendingBoards(buildOptions(tmpDataDir(), {
      boards: [tsDay, tsWeek, tsMonth, allWeek],
      fetch: async (url) => {
        if (url === tsDay.source) return htmlResponse(trendingHtml(tsDay, emptyState));
        if (url === tsWeek.source) return htmlResponse(trendingHtml(tsWeek, '<h2>Sign in</h2>'));
        if (url === tsMonth.source) return htmlResponse(trendingHtml(tsMonth, card("acme/one"), tsWeek.source));
        return htmlResponse(trendingHtml(tsWeek, card("acme/two"), allWeek.source));
      },
    }));
    const [all, day, month, week] = result.archive.boards;
    assert.deepEqual(day, { ...tsDay, fetchedAt: loggedAt, status: "empty", repos: [] });
    assert.equal(week.status, "error");
    assert.match(week.error, /neither repository cards nor GitHub's empty state/);
    assert.equal(month.status, "error");
    assert.equal(all.status, "error");
    assert.match(month.error, /did not confirm the requested language and period/);
    assert.match(all.error, /did not confirm the requested language and period/);
    assert.equal(result.warnings.length, 3);
  });

  it("uses a bounded retry and stops on Retry-After without logging never-attempted boards", async () => {
    const waits = [];
    const calls = [];
    const { archive, warnings } = await collectTrendingBoards(buildOptions(tmpDataDir(), {
      boards: [tsDay, tsWeek, tsMonth, pyDay],
      wait: async (duration) => { waits.push(duration); },
      fetch: async (url) => {
        calls.push(url);
        if (calls.length === 1) throw new Error("temporary network issue");
        if (url === tsDay.source) return repoResponse(tsDay, "acme/retried", "5 stars today");
        return new Response(null, { status: 503, headers: { "Retry-After": "120" } });
      },
    }));
    assert.deepEqual(calls, [tsDay.source, tsDay.source, tsWeek.source]);
    assert.deepEqual(waits, [1250, 2500, 1250]);
    assert.deepEqual(archive.boards.map(({ key, status }) => [key, status]), [
      [tsDay.key, "ok"], [tsWeek.key, "error"],
    ]);
    assert.match(warnings.join("\n"), /HTTP 503/);
    assert.match(warnings.join("\n"), /2 board\(s\) not requested/);
  });

  it("does not retry Forbidden, Too Many Requests, or redirects off the allowed source", async () => {
    for (const status of [403, 429, 302]) {
      const calls = [];
      const result = await collectTrendingBoards(buildOptions(tmpDataDir(), {
        boards: [tsDay, tsWeek],
        fetch: async (url) => {
          calls.push(url);
          return new Response(null, { status, headers: { Location: "https://example.org/" } });
        },
      }));
      assert.deepEqual(calls, status === 302 ? [tsDay.source, tsWeek.source] : [tsDay.source]);
      assert.match(result.warnings[0], new RegExp(`HTTP ${status}`));
    }
  });

  it("retains good data and prevents any request on same-day or next-UTC-day restarts until cooldown ends", async () => {
    const dataDir = tmpDataDir();
    const attempt = new Date(`${date}T23:59:20Z`);
    const calls = [];
    const fetch = async (url) => {
      calls.push(url);
      if (url === tsDay.source) return repoResponse(tsDay, "acme/saved", "3 stars today");
      return new Response(null, { status: 429, headers: { "retry-after": "120" } });
    };
    const options = buildOptions(dataDir, { boards: [tsDay, tsWeek], now: attempt, clock: () => attempt, fetch });
    const first = await collectTrendingBoards(options);
    const unchanged = readFileSync(first.filePath, "utf8");
    const pausePath = join(dataDir, "trending-pause.json");
    assert.deepEqual(JSON.parse(readFileSync(pausePath, "utf8")), { pausedUntil: "2026-12-12T00:01:20.000Z" });
    const sameDay = await collectTrendingBoards(options);
    const nextDay = new Date("2026-12-12T00:01:00Z");
    const paused = await collectTrendingBoards({ ...options, now: nextDay, clock: () => nextDay });
    assert.equal(paused.filePath, null);
    assert.deepEqual(paused.archive.boards, []);
    assert.deepEqual(sameDay.archive.boards, first.archive.boards);
    assert.match(paused.warnings.join("\n"), /no board requests made/);
    assert.deepEqual(calls, [tsDay.source, tsWeek.source]);
    assert.equal(readFileSync(first.filePath, "utf8"), unchanged);

    const resumed = new Date("2026-12-12T00:01:20Z");
    const result = await collectTrendingBoards({
      ...options, now: resumed, clock: () => resumed, boards: [tsDay],
    });
    assert.equal(result.archive.date, "2026-12-12");
    assert.equal(result.archive.boards[0].status, "ok");
    assert.deepEqual(calls, [tsDay.source, tsWeek.source, tsDay.source]);
  });

  it("stops after three consecutive failing boards and never records unsent requests", async () => {
    const calls = [];
    const { archive, warnings } = await collectTrendingBoards(buildOptions(tmpDataDir(), {
      boards: [tsDay, tsWeek, tsMonth, pyDay],
      fetch: async (url) => {
        calls.push(url);
        return new Response(null, { status: 502 });
      },
    }));
    assert.deepEqual(calls, [tsDay.source, tsDay.source, tsWeek.source, tsWeek.source, tsMonth.source, tsMonth.source]);
    assert.equal(archive.boards.length, 3);
    assert.ok(archive.boards.every(({ status }) => status === "error"));
    assert.match(warnings.at(-1), /consecutive errors; 1 board\(s\) not requested/);
  });

  it("leaves sample runs offline and retries only missing/non-ok boards later that day", async () => {
    const dataDir = tmpDataDir();
    const calls = [];
    const fetch = async (url) => {
      calls.push(url);
      return url === tsDay.source ? repoResponse(tsDay, "acme/day", "12 stars today")
        : htmlResponse(trendingHtml(tsWeek, emptyState));
    };
    const options = buildOptions(dataDir, { boards: [tsDay, tsWeek], fetch });
    await collectTrendingBoards({ ...options, sample: true });
    assert.deepEqual(calls, []);
    assert.equal(existsSync(dataDir), false);

    const first = await collectTrendingBoards(options);
    const originalDay = first.archive.boards[0];
    const next = await collectTrendingBoards({
      ...options,
      clock: () => new Date(`${date}T23:30:44.100Z`),
      fetch: async (url) => {
        calls.push(url);
        return repoResponse(tsWeek, "acme/recovered-week", "1,812 stars this week");
      },
    });
    assert.deepEqual(calls, [tsDay.source, tsWeek.source, tsWeek.source]);
    assert.deepEqual(next.archive.boards[0], originalDay);
    assert.equal(next.archive.boards[1].status, "ok");
    assert.equal(next.archive.boards[1].repos[0].starsInPeriod, 1812);

    const bytes = readFileSync(first.filePath, "utf8");
    await collectTrendingBoards(options);
    assert.deepEqual(calls, [tsDay.source, tsWeek.source, tsWeek.source]);
    assert.equal(readFileSync(first.filePath, "utf8"), bytes);
  });

  it("merges a concurrent failed attempt and saves other boards without overwriting a successful observation", async () => {
    const dataDir = tmpDataDir();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const slow = collectTrendingBoards(buildOptions(dataDir, {
      boards: [tsDay, tsWeek],
      fetch: async (url) => {
        if (url === tsDay.source) {
          await gate;
          return new Response(null, { status: 404 });
        }
        return repoResponse(tsWeek, "acme/second", "17 stars this week");
      },
    }));
    const fast = await collectTrendingBoards(buildOptions(dataDir, {
      boards: [tsDay, tsMonth],
      fetch: async (url) => url === tsDay.source ? repoResponse(tsDay, "acme/first", "7 stars today")
        : repoResponse(tsMonth, "acme/third", "36 stars this month"),
    }));
    release();
    const combined = await slow;
    assert.equal(combined.archive.boards.length, 3);
    assert.deepEqual(combined.archive.boards[0], fast.archive.boards[0]);
    assert.ok(combined.archive.boards.every(({ status }) => status === "ok"));
    assert.deepEqual(readdirSync(join(dataDir, "boards")), [`${date}.json`]);
  });

  it("does not overwrite corrupt state or accept an unknown source", async () => {
    const dataDir = tmpDataDir();
    const options = buildOptions(dataDir, { boards: [tsDay], fetch: async () => repoResponse(tsDay, "acme/one", "9 stars today") });
    const { filePath } = await collectTrendingBoards(options);
    writeFileSync(filePath, "truncated");
    await assert.rejects(collectTrendingBoards(options), /Cannot read trending boards archive/);
    assert.equal(readFileSync(filePath, "utf8"), "truncated");
    await assert.rejects(collectTrendingBoards({
      ...options, boards: [{ ...tsDay, source: "https://example.org/trending/typescript?since=daily" }],
    }), /Invalid or duplicate trending board/);
  });
});
