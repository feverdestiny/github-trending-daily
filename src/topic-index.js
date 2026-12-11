/**
 * 从当天观察到的仓库建立主题索引。只使用仓库公开标注的 GitHub Topics，
 * 不靠项目名称猜测分类，也不把没有元数据的仓库视为没有主题。
 */
export function buildTopicIndex(snapshot, boards = []) {
  const repos = new Map();
  const observe = (repo) => {
    const name = typeof repo?.fullName === "string" ? repo.fullName : "";
    if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(name) || /\/\.{1,2}$/.test(name)) return;
    const key = name.toLowerCase();
    const seen = repos.get(key) ?? { name, topics: null };
    if (seen.topics === null && Array.isArray(repo.topics)) {
      seen.topics = [...new Set(repo.topics.filter((topic) =>
        typeof topic === "string" && /^[a-z0-9][a-z0-9-]{0,49}$/.test(topic)))];
    }
    repos.set(key, seen);
  };

  if (!snapshot?.sample) (snapshot?.repos ?? []).forEach(observe);
  for (const board of boards) {
    // 原生周/月榜不是当日样本，不能混入主题分布的分母。
    if (board.status === "ok" && board.period === "daily") {
      (board.repos ?? []).forEach(observe);
    }
  }

  const groups = new Map();
  let known = 0;
  let labeled = 0;
  for (const repo of repos.values()) {
    if (repo.topics === null) continue;
    known += 1;
    if (repo.topics.length) labeled += 1;
    for (const topic of repo.topics) {
      const entries = groups.get(topic) ?? [];
      entries.push(repo.name);
      groups.set(topic, entries);
    }
  }
  const topics = [...groups].map(([topic, names]) => ({
    topic, repos: names.sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })),
  })).sort((a, b) => b.repos.length - a.repos.length || a.topic.localeCompare(b.topic, "en"));
  return { observed: repos.size, known, labeled, topics };
}
