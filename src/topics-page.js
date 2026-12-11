import { buildTopicIndex } from "./topic-index.js";
import { escapeHtml } from "./html.js";

/** 日期、仓库名和 topic 取自已校验的快照和主题索引。 */
export function renderTopics(snapshot, boards, date) {
  const { observed, known, labeled, topics } = buildTopicIndex(snapshot, boards);
  const groups = topics.map(({ topic, repos }) => `
    <details class="month-group">
      <summary class="month-heading">${topic} · ${repos.length} 个仓库</summary>
      <ul class="archive-list">
        ${repos.map((name) => `<li><a href="https://github.com/${name}" rel="noreferrer">
          <span class="date">${name}</span><span class="count">GitHub ↗</span>
        </a></li>`).join("")}
      </ul>
    </details>`).join("");

  return `<main class="wrap" id="main-content" tabindex="-1">
    <section class="hero">
      <h1>项目主题</h1>
      <p class="lede">${escapeHtml(date)}（UTC）· 按 GitHub 仓库自行填写的 Topics 浏览，不是 GitHub 原生主题榜，也不靠 AI 猜测分类。</p>
      <p class="lede">当天日榜样本中共观察到 ${observed} 个不同仓库，${known} 个已获取主题元数据，其中 ${labeled} 个有标签。未获取元数据的项目不参与主题统计。</p>
    </section>
    ${groups || '<p class="empty">当天暂无可用的 GitHub 主题标签数据。</p>'}
  </main>`;
}
