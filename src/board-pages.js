import { BOARD_PERIODS, BOARD_WINDOW_DAYS } from "./board-analysis.js";
import { escapeHtml } from "./html.js";

const PERIODS = Object.keys(BOARD_PERIODS);
const STATUS = { ok: "有榜", empty: "确认空榜", error: "抓取失败", missing: "无快照" };

export function boardHref({ languageSlug, period }) {
  return `${languageSlug}/${period}/`;
}

export function boardLanguage(board) {
  return board.languageSlug === "all" ? "全部语言" : board.language;
}

function boardStatus({ current, rows }) {
  if (current?.lastAttempt && current.lastAttempt.status !== "ok") return "保留旧快照";
  if (current?.status === "ok") return `${rows.length} 个仓库`;
  return STATUS[current?.status ?? "missing"];
}

export function boardsIndex(boards, asOf) {
  const groups = new Map();
  for (const board of boards) {
    const group = groups.get(board.languageSlug) ?? [];
    group.push(board);
    groups.set(board.languageSlug, group);
  }
  return `
    <section class="hero">
      <h1>GitHub 独立榜单</h1>
      <p class="lede">分别采集 GitHub Trending 的语言和周期榜，不是从总日榜筛选。站点最新归档日：<time>${escapeHtml(asOf)}</time>。</p>
    </section>
    <section class="month-group">
      <h2 class="month-heading">选择语言与周期</h2>
      ${[...groups.values()].map((group) => `
        <section class="board-group">
          <h3>${escapeHtml(boardLanguage(group[0]))}</h3>
          <ul>
          ${group[0].languageSlug === "all" && !group.some((board) => board.period === "daily")
            ? '<li><a href="../"><strong>日榜</strong><small>每日归档</small></a></li>'
            : ""}
          ${[...group].sort((a, b) => PERIODS.indexOf(a.period) - PERIODS.indexOf(b.period)).map((board) => `
            <li><a href="${boardHref(board)}"><strong>${BOARD_PERIODS[board.period].name}</strong><small>${boardStatus(board.analysis)}</small></a></li>`).join("")}
          </ul>
        </section>`).join("")}
    </section>
    <p class="data-line">独立榜不回填未抓取的历史。如需查旧数据，请看<a href="../languages/">总日榜的语言筛选</a>或<a href="../archive/">日报归档</a>。也可按仓库自行填写的 <a href="../topics/">项目主题</a> 浏览。</p>`;
}

function stateMessage({ current, displayed }, asOf) {
  if (current?.lastAttempt && current.lastAttempt.status !== "ok") {
    return "同日重试未取得可用结果，已保留该日先前的有效快照。";
  }
  if (current?.status === "ok" || current?.status === "empty") return "";
  const status = current?.status === "error" ? "抓取失败" : "没有该榜的抓取记录";
  return `${escapeHtml(asOf)} ${status}。${displayed ? "下方为最近有效快照，不代表最新归档日的榜单。" : "目前没有可用的独立榜快照。"}`;
}

function boardObservations({ timeline }, homeHref) {
  const marks = timeline.map(({ status, lastAttempt }) =>
    lastAttempt && lastAttempt !== "ok" ? "retained" : status);
  return `<div class="observation-window">
    <h3>近 ${BOARD_WINDOW_DAYS} 天采集覆盖</h3>
    <span>从 ${escapeHtml(timeline[0].date)} 到 ${escapeHtml(timeline.at(-1).date)}（UTC）</span>
    <div class="coverage-strip" aria-hidden="true">${marks.map((state) => `<i class="is-${state}"></i>`).join("")}</div>
  <details class="board-method">
    <summary>查看日期、采集状态与分析口径</summary>
    <p>有榜和确认空榜均计入覆盖。失败和无快照不计入；保留快照代表有旧结果，但重试未更新。只与近 ${BOARD_WINDOW_DAYS} 天内同语言、同周期、同来源的上一有效快照比较。名次变化和进出榜不代表全 GitHub 的排名或增长；相邻周榜、月榜窗口可能重叠，星标不相加。</p>
    <ol class="board-timeline">${timeline.map(({ date, status, lastAttempt }) => `
      <li><time>${escapeHtml(date)}</time><span>${status === "missing" ? STATUS.missing : `<a href="${homeHref}data/boards/${date}.json">${lastAttempt && lastAttempt !== "ok" ? "保留快照" : STATUS[status]}</a>`}</span></li>`).join("")}
    </ol>
  </details></div>`;
}

function trendSummary(analysis, homeHref) {
  const { coverage, comparison, displayed, rows } = analysis;
  const comparisonNote = comparison
    ? `展示的 ${escapeHtml(displayed.date)} 快照与 ${escapeHtml(comparison.date)} 快照相隔 ${comparison.elapsedDays} 天。`
    : `近 ${BOARD_WINDOW_DAYS} 天内不足两次有效采集，暂不判断名次或进出榜变化。`;
  return `
    <section class="board-insight" aria-label="同榜走势">
      <h2>同榜走势</h2>
      <p>${comparisonNote}</p>
      <dl class="board-metrics">
        ${displayed ? `<div><dt>该快照上榜仓库</dt><dd>${rows.length}</dd></div>` : ""}
        <div><dt>近 ${BOARD_WINDOW_DAYS} 天采集覆盖</dt><dd>${coverage} / ${BOARD_WINDOW_DAYS} 天</dd></div>
        ${comparison ? `
          <div><dt>较上次进入榜单</dt><dd>${comparison.added}</dd></div>
          <div><dt>留在榜单</dt><dd>${comparison.retained}</dd></div>
          <div><dt>较上次离开榜单</dt><dd>${comparison.removed.length}</dd></div>` : ""}
      </dl>
      ${comparison?.removed.length ? `<details class="board-method">
        <summary>查看离榜仓库（${comparison.removed.length}）</summary>
        <ul>${comparison.removed.map((repo) => `<li>#${repo.rank} ${escapeHtml(repo.fullName)}</li>`).join("")}</ul>
      </details>` : ""}
      ${boardObservations(analysis, homeHref)}
    </section>`;
}

function fetchedTime(value) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return "";
  const timestamp = new Date(value).toISOString();
  return ` · 抓取时间 <time datetime="${timestamp}">${timestamp.slice(0, 16).replace("T", " ")} UTC</time>`;
}

function githubSource(source) {
  try {
    const url = new URL(source);
    if (url.origin === "https://github.com" &&
        (url.pathname === "/trending" || url.pathname.startsWith("/trending/"))) {
      return `<a href="${escapeHtml(url.href)}" target="_blank" rel="noreferrer">GitHub Trending 原榜</a>`;
    }
  } catch {
    // 非标准来源只展示文本，不生成外链。
  }
  return escapeHtml(source);
}

export function boardDetail(board, siblings, asOf, renderRankings) {
  const { analysis } = board;
  const { displayed, rows, comparison } = analysis;
  const state = stateMessage(analysis, asOf);
  const homeHref = "../../../";
  const heading = `${boardLanguage(board)} · ${BOARD_PERIODS[board.period].name}`;
  return `
    <section class="hero">
      <p class="board-kicker"><a href="../../">独立榜单</a> / 独立采集</p>
      <h1>${escapeHtml(heading)}</h1>
      <p class="lede">${githubSource(board.source)}${displayed ? ` · 快照日 <time>${escapeHtml(displayed.date)}</time>` : ""}${fetchedTime(displayed?.fetchedAt)}</p>
      ${state ? `<p class="banner">${state}</p>` : ""}
      <nav class="board-tabs" aria-label="这个语言的独立榜周期">${siblings.map((sibling) => `
        <a href="../${sibling.period}/"${sibling.key === board.key ? ' aria-current="page"' : ""}>${BOARD_PERIODS[sibling.period].name}</a>`).join("")}</nav>
    </section>
    ${trendSummary(analysis, homeHref)}
    ${displayed?.status === "empty" ? '<p class="empty">本次有有效快照，GitHub 该独立榜为空。</p>' : ""}
    ${rows.length ? renderRankings(rows, board.period, comparison, analysis.coverage) : ""}
    ${displayed ? `<p class="data-line"><a href="${homeHref}data/boards/${displayed.date}.json">本次独立榜归档 JSON</a></p>` : ""}`;
}
