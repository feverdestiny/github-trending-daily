import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeBoard, buildBoardCatalog } from "../src/board-analysis.js";

const daily = {
  key: "typescript:daily",
  language: "TypeScript",
  period: "daily",
  source: "https://github.com/trending/typescript?since=daily",
};
const repo = (fullName, rank) => ({ fullName, rank });
const entry = (date, status, repos, extra = {}) => ({
  date, boards: [{ ...daily, status, repos, ...extra }],
});

describe("independent board observations", () => {
  it("compares the same language, source and period only, skipping errors and gaps", () => {
    const monthly = {
      ...daily, key: "typescript:monthly", period: "monthly",
      source: "https://github.com/trending/typescript?since=monthly",
    };
    const [catalog] = buildBoardCatalog([
      entry("2026-12-02", "ok", [repo("Org/KEEP", 7), repo("org/drop", 8)]),
      entry("2026-12-04", "error", []),
      entry("2026-12-03", "ok", [repo("other/source", 1)], {
        source: "https://example.org/other-source",
      }),
      entry("2026-12-05", "ok", [
        repo("org/keep", 9), repo("org/keep", 2), repo("org/new", 4),
      ], { lastAttempt: { status: "error" } }),
      { date: "2026-12-05", boards: [{
        ...monthly, status: "ok", repos: [repo("org/keep", 1), repo("other/cycle", 2)],
      }] },
    ], [daily, monthly]);

    const result = analyzeBoard(catalog, "2026-12-05");
    assert.equal(result.displayed.date, "2026-12-05");
    assert.equal(result.coverage, 2);
    assert.deepEqual(result.timeline.slice(-4), [
      { date: "2026-12-02", status: "ok", lastAttempt: undefined },
      { date: "2026-12-03", status: "missing", lastAttempt: undefined },
      { date: "2026-12-04", status: "error", lastAttempt: undefined },
      { date: "2026-12-05", status: "ok", lastAttempt: "error" },
    ]);
    assert.deepEqual(result.comparison, {
      date: "2026-12-02", elapsedDays: 3, added: 1, retained: 1, removed: [repo("org/drop", 8)],
    });
    assert.deepEqual(result.rows, [
      { repo: repo("org/keep", 2), previousRank: 7, recent: { days: 2, bestRank: 2 } },
      { repo: repo("org/new", 4), previousRank: null, recent: { days: 1, bestRank: 4 } },
    ]);
  });

  it("uses a confirmed empty observation but never substitutes failed or absent days", () => {
    const [catalog] = buildBoardCatalog([
      entry("2026-12-08", "ok", [repo("org/previous", 1)]),
      entry("2026-12-09", "empty", []),
      entry("2026-12-10", "error", []),
    ], [daily]);

    const result = analyzeBoard(catalog, "2026-12-11");
    assert.equal(result.current, null);
    assert.equal(result.displayed.status, "empty");
    assert.equal(result.coverage, 2);
    assert.deepEqual(result.rows, []);
    assert.deepEqual(result.comparison?.removed, [repo("org/previous", 1)]);
  });

  it("can display the last known board outside the window without giving it recent metrics", () => {
    const [catalog] = buildBoardCatalog([
      entry("2026-12-02", "ok", [repo("org/keep", 2)]),
      entry("2026-12-01", "ok", [repo("org/keep", 3)]),
    ]);
    const result = analyzeBoard(catalog, "2026-12-16");
    assert.equal(result.coverage, 0);
    assert.equal(result.comparison, null);
    assert.equal(result.displayed.date, "2026-12-02");
    assert.equal(result.rows[0].recent, null);
    assert.equal(result.timeline[0].date, "2026-12-03");
  });

  it("does not build filesystem routes from malformed archive keys", () => {
    assert.throws(() => buildBoardCatalog([
      entry("2026-12-01", "ok", [repo("org/keep", 2)], { key: "../escape:daily" }),
    ]), /Invalid board definition/);
  });
});
