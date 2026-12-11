import { BOARD_PERIODS } from "./board-analysis.js";
import { boardHref, boardLanguage } from "./board-pages.js";
import { escapeHtml } from "./html.js";
import { buildTopicIndex } from "./topic-index.js";

const states = {
  ok: ["✓", "有数据"],
  empty: ["○", "确认空榜"],
  error: ["!", "采集失败"],
  missing: ["–", "未采集"],
  retained: ["↺", "保留有效快照"],
};

function stateOf({ analysis: { current } }) {
  if (current?.lastAttempt && current.lastAttempt.status !== "ok") return "retained";
  return current?.status ?? "missing";
}

export function dashboardMetrics(snapshot, boards, archives) {
  const topicIndex = buildTopicIndex(snapshot, archives);
  const statesNow = boards.map(stateOf);
  const available = statesNow.filter((state) => ["ok", "empty", "retained"].includes(state)).length;
  return { available, configured: boards.length, daily: topicIndex.observed, known: topicIndex.known };
}

function coveragePanel(boards) {
  const groups = new Map();
  for (const board of boards) {
    const group = groups.get(board.languageSlug) ?? { label: boardLanguage(board), periods: {} };
    group.periods[board.period] = board;
    groups.set(board.languageSlug, group);
  }
  const columns = Object.entries(BOARD_PERIODS);
  return `<section class="panel coverage" aria-labelledby="coverage-title">
    <div class="panel-heading"><h2 id="coverage-title">采集覆盖</h2><a href="./boards/">全部榜单 ↗</a></div>
    <table>
      <thead><tr><th scope="col">语言</th>${columns.map(([, {name}]) => `<th scope="col">${name}</th>`).join("")}</tr></thead>
      <tbody>
      ${[...groups.values()].map(({ label, periods }) => `<tr>
        <th scope="row">${escapeHtml(label)}</th>
        ${columns.map(([period, {name}]) => {
          const board = periods[period];
          if (!board) return `<td>${period === "daily" && label === "全部语言"
            ? '<a class="coverage-cell" href="#daily-board" aria-label="打开全语言日榜">↘</a>'
            : "–"}</td>`;
          const state = stateOf(board);
          const [glyph, text] = states[state];
          const title = `${label} ${name}：${text}`;
          return `<td><a class="coverage-cell is-${state}" href="./boards/${boardHref(board)}" aria-label="${escapeHtml(title)}" title="${escapeHtml(title)}">${glyph}</a></td>`;
        }).join("")}
      </tr>`).join("")}
      </tbody>
    </table>
    <p class="coverage-legend">${Object.entries(states).map(([key, [glyph, label]]) =>
      `<span class="is-${key}"><b aria-hidden="true">${glyph}</b> ${label}</span>`).join("")}</p>
  </section>`;
}

export function renderDashboard({ latest, asOf, snapshot, boards, archive, ranking }) {
  const stats = dashboardMetrics(snapshot, boards, archive);
  const metric = (label, value, note, href) => `
    <a class="signal" href="${href}"><span>${label}</span><strong>${value}</strong><small>${note}</small></a>`;
  return `<main class="wrap dashboard" id="main-content" tabindex="-1">
    <section class="radar-hero">
      <div class="radar-art" aria-hidden="true"></div>
      <div class="radar-hero-content">
        <div class="snapshot-date"><span aria-hidden="true"></span> 归档日 <time>${escapeHtml(asOf)}</time> UTC</div>
        <h1>GitHub 热门雷达</h1>
        <p>从公开 Trending 榜单发现项目，查看各榜的真实采集覆盖。</p>
        <div class="hero-links"><a href="./boards/">探索独立榜 <span aria-hidden="true">↗</span></a><a href="./archive/">浏览历史</a></div>
      </div>
    </section>
    <section class="signal-grid" aria-label="归档日数据概览">
      ${metric("独立榜有效采集", `${stats.available} <i>/ ${stats.configured}</i>`, "含确认空榜；失败与未采集不计入", "./boards/")}
      ${metric("日榜去重仓库", stats.daily, "总日榜与独立日榜合并去重", "./explore/")}
      ${metric("主题元数据覆盖", `${stats.known} <i>/ ${stats.daily || "—"}</i>`, "统计有元数据的日榜仓库", "./topics/")}
    </section>
    <div class="dashboard-grid">
      <section class="panel dashboard-list" id="daily-board">
        <div class="panel-heading">
          <div><h2>全语言日榜</h2><p><time>${escapeHtml(latest.date)}</time> · 按 GitHub 原榜排序</p></div>
          <a href="./days/${escapeHtml(latest.date)}/">日报 ↗</a>
        </div>
        ${latest.sample ? '<p class="banner sample">当前为<strong>示例数据</strong>，不是当天的线上抓取结果，不计入概览统计。</p>' : ""}
        ${ranking}
        <p class="panel-foot"><a href="./data/${escapeHtml(latest.date)}.json">下载本日 JSON</a> · <a href="https://github.com/trending?since=daily">GitHub 原榜</a></p>
      </section>
      <aside class="dashboard-aside" aria-label="数据来源和覆盖">
        ${coveragePanel(boards)}
        <section class="panel source-note">
          <div class="panel-heading"><h2>数据怎么读</h2></div>
          <p>这里记录的是 GitHub Trending 可见榜单，不是全站项目数据库。原生周/月榜不与本地历史聚合混算。</p>
          <a href="./trends/">查看历史上榜趋势 ↗</a>
        </section>
      </aside>
    </div>
  </main>`;
}
