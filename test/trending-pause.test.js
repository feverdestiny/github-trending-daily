import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pauseUntilForResponse, readTrendingPause, saveTrendingPause } from "../src/trending-pause.js";
import { tmpDataDir } from "./helpers.js";

const now = new Date("2026-12-11T23:59:40Z");
const response = (status, retryAfter) => new Response(null, {
  status,
  headers: retryAfter === undefined ? undefined : { "Retry-After": retryAfter },
});

describe("GitHub Trending cooldown", () => {
  it("uses valid Retry-After seconds and HTTP dates as UTC times", () => {
    assert.equal(pauseUntilForResponse(response(429, " 120 "), now).toISOString(), "2026-12-12T00:01:40.000Z");
    for (const date of [
      "Sat, 12 Dec 2026 00:06:00 GMT",
      "Saturday, 12-Dec-26 00:06:00 GMT",
      "Sat Dec 12 00:06:00 2026",
    ]) {
      assert.equal(pauseUntilForResponse(response(503, date), now).toISOString(), "2026-12-12T00:06:00.000Z");
    }
    assert.deepEqual(pauseUntilForResponse(response(403, "0"), now), now);
    assert.deepEqual(pauseUntilForResponse(response(429, "Fri, 11 Dec 2026 23:30:00 GMT"), now), now);
  });

  it("waits a safe default on restrictions without a usable hint but not on ordinary transient failures", () => {
    for (const [status, header] of [[403], [429], [429, "-4"], [403, "not a date"], [503, "3.5"]]) {
      assert.equal(pauseUntilForResponse(response(status, header), now).toISOString(), "2026-12-12T00:29:40.000Z");
    }
    assert.equal(pauseUntilForResponse(response(503), now), null);
    assert.equal(pauseUntilForResponse(response(404), now), null);
    assert.equal(pauseUntilForResponse(response(200, "120"), now), null);
  });

  it("persists the longest deadline across process calls and UTC rollover, then expires", async () => {
    const dataDir = tmpDataDir();
    assert.equal(readTrendingPause({ dataDir, now }), null);
    const until = new Date("2026-12-12T00:08:00Z");
    await Promise.all([
      saveTrendingPause({ dataDir, until }),
      saveTrendingPause({ dataDir, until: new Date("2026-12-12T00:03:00Z") }),
    ]);
    assert.deepEqual(readTrendingPause({ dataDir, now: new Date("2026-12-12T00:00:00Z") }), until);
    assert.equal(readTrendingPause({ dataDir, now: until }), null);
    assert.deepEqual(readdirSync(dataDir), ["trending-pause.json"]);
  });

  it("fails closed when saved pause state cannot be read", async () => {
    const dataDir = tmpDataDir();
    mkdirSync(dataDir);
    const fileName = join(dataDir, "trending-pause.json");
    writeFileSync(fileName, '{"pausedUntil":"broken"}');
    assert.throws(() => readTrendingPause({ dataDir, now }), /Cannot read GitHub Trending cooldown/);
    await assert.rejects(saveTrendingPause({ dataDir, until: now }), /Cannot read GitHub Trending cooldown/);
    assert.equal(readFileSync(fileName, "utf8"), '{"pausedUntil":"broken"}');
    assert.deepEqual(readdirSync(dataDir), ["trending-pause.json"]);
  });
});
