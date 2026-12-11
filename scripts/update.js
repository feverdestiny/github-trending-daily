#!/usr/bin/env node
/** 采集全语言日榜及独立分榜，再用归档重新生成整站。 */
import { collectTrendingBoards } from "../src/boards.js";
import { runFetch } from "../src/fetch-trending.js";
import { generateSite } from "../src/generate-site.js";

const now = new Date();
const sample = process.argv.includes("--sample") || process.env.SAMPLE === "1";
const dailyOnly = process.argv.includes("--daily-only");

try {
  const { filePath, digest: snapshot, preserved, sourcePaused, pausedUntil } = await runFetch({
    now,
    sample,
    tldrApiKey: process.env.TLDR_API_KEY,
  });
  if (sourcePaused) {
    console.warn(`Trending requests paused until ${pausedUntil.toISOString()}; no daily snapshot was written.`);
  } else {
    const tag = snapshot.sample ? " sample" : "";
    console.log(`${preserved ? "Kept" : "Wrote"} ${filePath} (${snapshot.repos.length} repos${tag})`);
  }

  if (!sample && !dailyOnly && !sourcePaused) {
    try {
      const { filePath: boardFile, archive, warnings } = await collectTrendingBoards({ now });
      const counts = Object.fromEntries(["ok", "empty", "error"].map((status) =>
        [status, archive.boards.filter((board) => board.status === status).length]));
      console.log(`Boards ${boardFile}: ${counts.ok} OK, ${counts.empty} empty, ${counts.error} failed`);
      for (const warning of warnings) console.warn(warning);
    } catch (error) {
      // 分榜失败只降低覆盖率；不阻断全榜的发布，即使输出目录写入失败也保留全榜。
      console.warn("Independent board collection failed:", error instanceof Error ? error.message : String(error));
    }
  }

  const { latestDate, dates, siteDir } = generateSite();
  console.log(`Generated ${siteDir} (${dates.length} days, latest ${latestDate})`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
