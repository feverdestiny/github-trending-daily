import { randomUUID } from "node:crypto";
import { mkdirSync, renameSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 只锁同步的读-合并-写过程；同目录原子发布，读者不会看到未写完的 JSON。 */
export async function updateLockedJson(filePath, build, wait = sleep) {
  const directory = dirname(filePath);
  const stagingPrefix = join(directory, `.${basename(filePath)}`);
  mkdirSync(directory, { recursive: true });
  const lockPath = `${stagingPrefix}.lock`;
  for (let attempt = 1; ; attempt += 1) {
    try {
      mkdirSync(lockPath);
      break;
    } catch (error) {
      if (error.code !== "EEXIST" || attempt === 5) throw error;
      await wait(50);
    }
  }

  const tempPath = `${stagingPrefix}.${randomUUID()}.tmp`;
  try {
    const result = build();
    writeFileSync(tempPath, `${JSON.stringify(result, null, 2)}\n`, { flag: "wx" });
    renameSync(tempPath, filePath);
    return result;
  } finally {
    try {
      rmSync(tempPath, { force: true });
    } finally {
      rmdirSync(lockPath);
    }
  }
}
