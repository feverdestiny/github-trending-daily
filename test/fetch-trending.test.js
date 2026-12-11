import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fetchTrendingHtml, runFetch } from "../src/fetch-trending.js";
import { tmpDataDir } from "./helpers.js";

/** 造一个 >=200 字符的合法趋势页（响应体过短会被视为失败）。 */
const validHtml = `<!DOCTYPE html><html><body><!-- ${"x".repeat(200)} -->
<article class="Box-row">
  <h2><a href="/acme/rocket">acme / rocket</a></h2>
  <a href="/acme/rocket/stargazers">10</a>
</article>
</body></html>`;

function okResponse(html) {
  return { ok: true, status: 200, statusText: "OK", text: async () => html };
}

function errorResponse(status, statusText, body = "") {
  return { ok: false, status, statusText, text: async () => body };
}

/** 依序回放预设响应/错误的假 fetch，并记录调用次数（耗尽后重复最后一项）。 */
function fakeFetch(script) {
  const calls = { count: 0 };
  const fetch = async () => {
    const step = script[Math.min(calls.count, script.length - 1)];
    calls.count += 1;
    if (step instanceof Error) throw step;
    return step;
  };
  return { fetch, calls };
}

/** 假 GitHub API 客户端（注入点）：记录调用并回放固定元数据或错误。 */
function fakeGithubClient(metadata = { topics: [], license: null, ownerAvatarUrl: null }) {
  const calls = [];
  const githubClient = async (fullName) => {
    calls.push(fullName);
    if (metadata instanceof Error) throw metadata;
    return metadata;
  };
  return { githubClient, calls };
}

describe("fetchTrendingHtml", () => {
  it("retries after a network failure and succeeds", async () => {
    const { fetch, calls } = fakeFetch([
      new Error("ECONNRESET"),
      okResponse(validHtml),
    ]);

    const html = await fetchTrendingHtml({ fetch, retryBaseMs: 1 });

    assert.equal(html, validHtml);
    assert.equal(calls.count, 2);
  });

  it("retries on non-200 and short bodies, then succeeds", async () => {
    const { fetch, calls } = fakeFetch([
      errorResponse(500, "Internal Server Error"),
      okResponse("too short"),
      okResponse(validHtml),
    ]);

    const html = await fetchTrendingHtml({ fetch, retryBaseMs: 1 });

    assert.equal(html, validHtml);
    assert.equal(calls.count, 3);
  });

  it("throws the last error after exhausting the default 3 attempts", async () => {
    const { fetch, calls } = fakeFetch([errorResponse(503, "Service Unavailable")]);

    await assert.rejects(
      fetchTrendingHtml({ fetch, retryBaseMs: 1 }),
      /HTTP 503/,
    );
    assert.equal(calls.count, 3);
  });

  it("honors a custom maxAttempts", async () => {
    const { fetch, calls } = fakeFetch([new Error("network down")]);

    await assert.rejects(
      fetchTrendingHtml({ fetch, retryBaseMs: 1, maxAttempts: 4 }),
      /network down/,
    );
    assert.equal(calls.count, 4);
  });
});

describe("runFetch fallback", () => {
  const now = new Date("2026-09-06T00:00:00Z");

  it("falls back to sample data, explicitly annotated, once retries are exhausted", async () => {
    const { fetch, calls } = fakeFetch([new Error("network down")]);
    const github = fakeGithubClient();

    const { filePath, digest } = await runFetch({
      fetch,
      githubClient: github.githubClient,
      dataDir: tmpDataDir(),
      now,
      retryBaseMs: 1,
    });

    assert.equal(calls.count, 3);
    assert.equal(digest.sample, true);
    assert.equal(digest.repos.length, 2);
    assert.equal(digest.repos[0].fullName, "fmtlib/fmt");
    assert.match(readFileSync(filePath, "utf8"), /"sample": true/);
  });

  it("keeps the explicit sample path annotated as before", async () => {
    const github = fakeGithubClient();

    const { digest } = await runFetch({
      sample: true,
      githubClient: github.githubClient,
      dataDir: tmpDataDir(),
      now,
    });

    assert.equal(digest.sample, true);
    assert.equal(digest.repos.length, 2);
    // 示例路径不做富集：保持完全离线（降级正发生在网络不可用时）。
    assert.equal(github.calls.length, 0);
  });

  it("never replaces a real same-day snapshot after failure or with --sample", async () => {
    const dataDir = tmpDataDir();
    const { filePath, digest } = await runFetch({ html: validHtml, enrich: false, now, dataDir });
    const bytes = readFileSync(filePath);
    const later = new Date("2026-09-06T18:00:00Z");
    const failure = fakeFetch([new Error("offline")]);
    for (const fallback of [{ fetch: failure.fetch, maxAttempts: 1 }, { sample: true }]) {
      const result = await runFetch({ ...fallback, now: later, dataDir });

      assert.equal(result.preserved, true);
      assert.deepEqual(result.digest, digest);
      assert.deepEqual(readFileSync(filePath), bytes);
    }
    assert.deepEqual(readdirSync(dataDir), ["2026-09-06.json"]);
  });

  it("upgrades an earlier sample when a live fetch succeeds", async () => {
    const dataDir = tmpDataDir();
    await runFetch({ dataDir, now, sample: true });
    const { digest, filePath, preserved } = await runFetch({
      fetch: fakeFetch([okResponse(validHtml)]).fetch, enrich: false, dataDir, now,
    });

    assert.equal(preserved, false);
    assert.equal(digest.sample, undefined);
    assert.equal(digest.repos[0].fullName, "acme/rocket");
    assert.deepEqual(JSON.parse(readFileSync(filePath, "utf8")), digest);
    assert.deepEqual(readdirSync(dataDir), ["2026-09-06.json"]);
  });

  it("keeps a real snapshot on markup failure and never silently replaces a broken file with a sample", async () => {
    const dataDir = tmpDataDir();
    const { filePath } = await runFetch({ dataDir, now, html: validHtml, enrich: false });
    const bytes = readFileSync(filePath);
    await assert.rejects(runFetch({
      dataDir, now, fetch: fakeFetch([okResponse("<p>Sign in</p>".repeat(25))]).fetch,
    }), /no trending repo cards/i);
    assert.deepEqual(readFileSync(filePath), bytes);

    writeFileSync(filePath, "truncated");
    await assert.rejects(runFetch({ dataDir, now, sample: true }), SyntaxError);
    assert.equal(readFileSync(filePath, "utf8"), "truncated");
    assert.deepEqual(readdirSync(dataDir), ["2026-09-06.json"]);
  });

  it("does not annotate a successful live fetch", async () => {
    const { fetch, calls } = fakeFetch([okResponse(validHtml)]);
    const github = fakeGithubClient();

    const { digest } = await runFetch({
      fetch,
      githubClient: github.githubClient,
      dataDir: tmpDataDir(),
      now,
    });

    assert.equal(calls.count, 1);
    assert.equal("sample" in digest, false);
    assert.equal(digest.repos[0].fullName, "acme/rocket");
  });
});

describe("runFetch enrichment (schema v2)", () => {
  const now = new Date("2026-09-06T00:00:00Z");

  it("populates topics/license/ownerAvatarUrl and writes them into the snapshot", async () => {
    const { fetch } = fakeFetch([okResponse(validHtml)]);
    const github = fakeGithubClient({
      topics: ["space", "cli"],
      license: "MIT",
      ownerAvatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
    });

    const { filePath, digest } = await runFetch({
      fetch,
      githubClient: github.githubClient,
      dataDir: tmpDataDir(),
      now,
    });

    assert.deepEqual(github.calls, ["acme/rocket"]);
    assert.deepEqual(digest.repos[0].topics, ["space", "cli"]);
    assert.equal(digest.repos[0].license, "MIT");
    assert.equal(
      digest.repos[0].ownerAvatarUrl,
      "https://avatars.githubusercontent.com/u/1?v=4",
    );

    const stored = JSON.parse(readFileSync(filePath, "utf8"));
    assert.deepEqual(stored.repos[0].topics, ["space", "cli"]);
    assert.equal(stored.repos[0].license, "MIT");
    assert.equal(
      stored.repos[0].ownerAvatarUrl,
      "https://avatars.githubusercontent.com/u/1?v=4",
    );
  });

  it("leaves a 404 repo unenriched but still writes the snapshot", async () => {
    const { fetch } = fakeFetch([okResponse(validHtml)]);
    const github = {
      calls: [],
      githubClient: async (fullName) => {
        github.calls.push(fullName);
        throw new Error("GitHub API returned HTTP 404 Not Found for acme/rocket");
      },
    };

    const { filePath, digest } = await runFetch({
      fetch,
      githubClient: github.githubClient,
      dataDir: tmpDataDir(),
      now,
    });

    assert.equal(github.calls.length, 1);
    assert.equal("topics" in digest.repos[0], false);
    assert.equal("license" in digest.repos[0], false);
    assert.equal("ownerAvatarUrl" in digest.repos[0], false);
    assert.equal(digest.repos[0].stars, 10);

    const stored = JSON.parse(readFileSync(filePath, "utf8"));
    assert.equal(stored.repos.length, 1);
    assert.equal("topics" in stored.repos[0], false);
  });

  it("survives a fully rate-limited (403) client and still writes the snapshot", async () => {
    const { fetch } = fakeFetch([okResponse(validHtml)]);
    const github = fakeGithubClient(
      new Error("GitHub API returned HTTP 403 Forbidden for acme/rocket"),
    );

    const { filePath, digest } = await runFetch({
      fetch,
      githubClient: github.githubClient,
      dataDir: tmpDataDir(),
      now,
    });

    assert.equal("topics" in digest.repos[0], false);
    const stored = JSON.parse(readFileSync(filePath, "utf8"));
    assert.equal(stored.repos[0].fullName, "acme/rocket");
  });

  it("skips enrichment entirely when enrich: false", async () => {
    const { fetch } = fakeFetch([okResponse(validHtml)]);
    const github = fakeGithubClient();

    const { digest } = await runFetch({
      fetch,
      githubClient: github.githubClient,
      enrich: false,
      dataDir: tmpDataDir(),
      now,
    });

    assert.equal(github.calls.length, 0);
    assert.equal("topics" in digest.repos[0], false);
  });
});

describe("runFetch upstream validation", () => {
  const now = new Date("2026-09-06T00:00:00Z");
  const invalidHtml = `<!DOCTYPE html><html lang="en"><body>${"no ranking entries ".repeat(20)}</body></html>`;

  it("retries structurally incomplete 200 responses before accepting live data", async () => {
    const { fetch, calls } = fakeFetch([okResponse(invalidHtml), okResponse(validHtml)]);
    const result = await runFetch({ fetch, now, dataDir: tmpDataDir(), retryBaseMs: 1, enrich: false });
    assert.equal(calls.count, 2);
    assert.equal(result.digest.sample, undefined);
    assert.equal(result.digest.repos[0].fullName, "acme/rocket");
  });

  it("retains the existing snapshot when all retries have unexpected markup", async () => {
    const dataDir = tmpDataDir();
    const { filePath } = await runFetch({ html: validHtml, now, dataDir, enrich: false });
    const stored = readFileSync(filePath, "utf8");
    const { fetch, calls } = fakeFetch([okResponse(invalidHtml)]);
    await assert.rejects(runFetch({ fetch, now, dataDir, retryBaseMs: 1, maxAttempts: 2 }));
    assert.equal(calls.count, 2);
    assert.equal(readFileSync(filePath, "utf8"), stored);
  });

  it("stops on rejection or a rate limit without writing sample data, including across midnight", async () => {
    for (const status of [403, 429]) {
      const dataDir = tmpDataDir();
      const clock = () => new Date("2026-09-06T23:58:00Z");
      const { fetch, calls } = fakeFetch([errorResponse(status, "Stop"), okResponse(validHtml)]);
      const result = await runFetch({ fetch, now: clock(), clock, dataDir, retryBaseMs: 1, enrich: false });
      assert.equal(calls.count, 1);
      assert.equal(result.sourcePaused, true);
      assert.equal(result.digest, undefined);
      assert.ok(result.pausedUntil >= new Date("2026-09-07T00:28:00Z"));
      assert.deepEqual(readdirSync(dataDir), ["trending-pause.json"]);

      const rerun = await runFetch({ fetch, now: new Date("2026-09-07T00:10:00Z"), dataDir, enrich: false });
      assert.equal(rerun.sourcePaused, true);
      assert.equal(calls.count, 1);

      const resumed = await runFetch({ fetch, now: new Date("2026-09-07T01:00:00Z"), dataDir, enrich: false });
      assert.equal(resumed.digest.repos[0].fullName, "acme/rocket");
      assert.equal(calls.count, 2);
    }
  });
});
