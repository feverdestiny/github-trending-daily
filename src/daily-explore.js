import { escapeHtml } from "./html.js";
import { formatCount } from "./format.js";
import { RANK_SEARCH } from "./rank-search.js";

export function collectDailyProjects(snapshot, boards = []) {
  const byRepo = new Map();
  const add = (repo, source) => {
    if (typeof repo?.fullName !== "string" || !/^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(repo.fullName)
        || /\/\.{1,2}$/.test(repo.fullName)) return;
    const key = repo.fullName.toLowerCase();
    if (!byRepo.has(key)) byRepo.set(key, { repo, sources: new Map() });
    byRepo.get(key).sources.set(source.href, source);
  };
  if (!snapshot?.sample) {
    for (const repo of snapshot?.repos ?? []) add(repo, { label: "全语言日榜", href: "../" });
  }
  for (const board of boards) {
    if (board.status !== "ok" || board.period !== "daily" ||
        typeof board.key !== "string" || !/^[a-z0-9-]+:daily$/.test(board.key)) continue;
    const source = { label: board.language, href: `../boards/${board.key.split(":")[0]}/daily/` };
    for (const repo of board.repos ?? []) add(repo, source);
  }
  return [...byRepo.values()].sort((a, b) =>
    a.repo.fullName.localeCompare(b.repo.fullName, "en", { sensitivity: "base" }));
}

export function renderExplore(projects, asOf) {
  return `<main class="wrap" id="main-content" tabindex="-1">
    <section class="hero">
      <h1>日榜项目库</h1>
      <p class="lede"><time>${escapeHtml(asOf)}</time>（UTC）· ${projects.length} 个仓库 · 按名称排序，不跨榜合并名次或星标增量。</p>
    </section>
    ${RANK_SEARCH}
    <section class="project-list panel" id="rank-results" aria-label="日榜项目库">
      ${projects.map(({ repo, sources }) => `<article class="card project-row">
        <div>
          <h2 class="repo"><a href="https://github.com/${repo.fullName}" target="_blank" rel="noreferrer">${escapeHtml(repo.fullName)}</a></h2>
          <p class="desc"${repo.description ? "" : " data-ui-copy"}>${escapeHtml(repo.description || "暂无简介")}</p>
          <div class="meta"><span class="lang${repo.language ? "" : " muted"}">${escapeHtml(repo.language || "未标注语言")}</span>
            ${Number.isInteger(repo.stars) ? `<span class="stars">★ ${formatCount(repo.stars)}</span>` : ""}
          </div>
        </div>
        <ul class="project-sources" aria-label="出现的日榜">
          ${[...sources.values()].map(({ href, label }) => `<li><a href="${href}">${escapeHtml(label)}</a></li>`).join("")}
        </ul>
      </article>`).join("") || '<p class="empty">这个归档日没有真实日榜记录。</p>'}
    </section>
  </main>`;
}
