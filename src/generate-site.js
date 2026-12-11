import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  languageBoards,
  monthly,
  rollingWindow,
  weekly,
} from "./aggregate.js";
import { buildTrendIndex, sortTrendLeaderboard } from "./trend-archive.js";
import { formatCount } from "./format.js";
import { escapeHtml } from "./html.js";
import { DEFAULT_BOARDS } from "./boards.js";
import { analyzeBoard, BOARD_PERIODS, buildBoardCatalog, loadBoardArchives } from "./board-analysis.js";
import { boardDetail, boardHref, boardLanguage, boardsIndex } from "./board-pages.js";
import { SITE_CSS } from "./site-css.js";
import { writeSiteLocales } from "./site-i18n.js";
import { renderDashboard } from "./dashboard.js";
import { collectDailyProjects, renderExplore } from "./daily-explore.js";
import { RANK_SEARCH, RANK_SEARCH_SCRIPT } from "./rank-search.js";
import { renderTopics } from "./topics-page.js";
import {
  FEED_PATH,
  generateAtomFeed,
  normalizeBaseUrl,
  SITE_URL,
} from "./rss.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

/** 归档分页大小：每页 30 天。 */
export const ARCHIVE_PAGE_SIZE = 30;

export { escapeHtml } from "./html.js";

/**
 * HN / Reddit 讨论搜索外链：纯 URL 模板，零抓取。
 * fullName 经 encodeURIComponent 编码后还需属性转义再进 HTML。
 * @param {string} fullName
 */
function hnSearchUrl(fullName) {
  return `https://news.ycombinator.com/search?query=${encodeURIComponent(String(fullName ?? ""))}`;
}

/**
 * @param {string} fullName
 */
function redditSearchUrl(fullName) {
  return `https://www.reddit.com/search/?q=${encodeURIComponent(String(fullName ?? ""))}`;
}

/**
 * 由语言名派生稳定的色相（0-359），用于语言圆点着色。
 * @param {string} language
 */
function languageHue(language) {
  const text = String(language ?? "");
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) % 360;
  }
  return hash;
}

/**
 * 语言圆点 chip：有语言时按稳定色相着色，缺失时显示「未标注语言」。
 * repoCard / aggregateCard / trendCard 三处共用，保证渲染逐字节一致。
 * @param {object} entry 携带 language 字段的仓库/榜单条目
 */
function languageChip(entry) {
  return entry.language
    ? `<span class="lang"><i class="dot" style="--hue:${languageHue(entry.language)}" aria-hidden="true"></i>${escapeHtml(entry.language)}</span>`
    : `<span class="lang muted">未标注语言</span>`;
}

/**
 * 读取 data 目录下全部日归档，按日期新到旧排序。
 * @param {string} dataDir
 */
export function loadSnapshots(dataDir) {
  const files = readdirSync(dataDir)
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name))
    .sort()
    .reverse();

  return files.map((name) => {
    const snapshot = JSON.parse(readFileSync(join(dataDir, name), "utf8"));
    return snapshot;
  });
}

/** 首屏主题引导：在样式表渲染前把 data-theme 写到 <html> 上，避免深色模式闪白。 */
const THEME_BOOTSTRAP = `<script>
  (function () {
    var stored = null;
    try { stored = localStorage.getItem("theme"); } catch (e) {}
    var theme = stored === "light" || stored === "dark" ? stored
      : (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
  })();
</script>`;

/** 手动切换按钮：翻转 data-theme 并写入 localStorage。 */
const THEME_TOGGLE_SCRIPT = `<script>
  (function () {
    var button = document.getElementById("theme-toggle");
    if (!button) return;
    button.addEventListener("click", function () {
      var root = document.documentElement;
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch (e) {}
    });
  })();
</script>`;

/** 主题切换按钮图标：浅色显示月亮（切到深色），深色显示太阳（切回浅色）。 */
const THEME_ICONS = `<svg class="icon-moon" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><path d="M20.8 13.1A8.5 8.5 0 0 1 10.9 3.2a8.5 8.5 0 1 0 9.9 9.9z" fill="currentColor"/></svg><svg class="icon-sun" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2.5v2m0 15v2M4.8 4.8l1.4 1.4m11.6 11.6 1.4 1.4M2.5 12h2m15 0h2M4.8 19.2l1.4-1.4M17.8 6.2l1.4-1.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>`;

/**
 * @param {string} title
 * @param {string} cssHref
 * @param {string} body
 * @param {string} feedHref 站点 feed 的绝对地址，作为每页 <head> 里的订阅发现链接。
 */
function page(title, cssHref, body, feedHref) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="data:,">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="GitHub 每日 Trending 归档：浏览每日热门项目、星标增长、语言子榜与历史趋势。">
  ${THEME_BOOTSTRAP}
  <link rel="stylesheet" href="${cssHref}">
  <link rel="alternate" type="application/atom+xml" title="GitHub 每日热门" href="${escapeHtml(feedHref)}">
</head>
<body>
  <a class="skip-link" href="#main-content">跳至正文</a>
  ${body}
  ${THEME_TOGGLE_SCRIPT}
  ${body.includes('id="rank-query"') ? RANK_SEARCH_SCRIPT : ""}
</body>
</html>
`;
}

/**
 * 站点页头。homeHref 恒为带尾斜杠的站点根相对路径（"./"、"../"、"../../"），
 * 周/月/语言/归档入口由它直接派生；趋势档案入口优先用 nav.trendsHref（归档深分页
 * 等目录层级更深的位置需显式传相对路径），未传时同样从 homeHref 派生。
 * 新增导航只需维护下面这一份 entries 清单。
 * @param {{ homeHref: string, trendsHref?: string, current: "home" | "boards" | "explore" | "topics" | "archive" | "day" | "weekly" | "monthly" | "languages" | "trends" }} nav
 */
function header(nav) {
  const rootHref = nav.homeHref.endsWith("/") ? nav.homeHref : `${nav.homeHref}/`;
  const entries = [
    { key: "home", href: nav.homeHref, label: "今日" },
    { key: "boards", href: `${rootHref}boards/`, label: "独立榜" },
    { key: "explore", href: `${rootHref}explore/`, label: "项目库" },
    { key: "topics", href: `${rootHref}topics/`, label: "项目主题" },
    { key: "archive", href: `${rootHref}archive/`, label: "归档" },
    { key: "trends", href: nav.trendsHref ?? `${rootHref}trends/`, label: "趋势档案" },
    { key: "weekly", href: `${rootHref}weekly/`, label: "周榜" },
    { key: "monthly", href: `${rootHref}monthly/`, label: "月榜" },
    { key: "languages", href: `${rootHref}languages/`, label: "语言" },
  ];

  return `
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="${nav.homeHref}">GitHub 每日热门</a>
      <nav class="nav" aria-label="站点导航">
        ${entries
          .map(
            (entry) =>
              `${entry.key === "weekly" ? '<span class="nav-caption">历史聚合</span>' : ""}<a href="${entry.href}"${nav.current === entry.key ? ' aria-current="page"' : ""}>${entry.label}</a>`,
          )
          .join("\n        ")}
      </nav>
      <div class="header-actions">
        <a class="feed-link" href="${rootHref}${FEED_PATH}">RSS</a>
        <button id="theme-toggle" class="theme-toggle" type="button" aria-label="切换深浅色模式">${THEME_ICONS}</button>
      </div>
    </div>
  </header>`;
}

function footer() {
  return `
  <footer class="site-footer">
    <div class="wrap">
      <p>数据来自非官方抓取 <a href="https://github.com/trending?since=daily" target="_blank" rel="noreferrer">github.com/trending</a>。GitHub 改版页面结构后，抓取可能失败。</p>
    </div>
  </footer>`;
}

/** 榜单行共用结构；上层按页面提供已转义的可选内容。 */
function rankingRow({ repo, rank, url, activity = "", avatar = "", details = "", note = "", links = "" }) {
  const position = Number(rank) || 0;
  return `
      <article class="card">
        <span class="rank" aria-label="排名 ${position}">${String(position).padStart(2, "0")}</span>
        <div class="card-content">
          <div class="card-head">
            ${avatar}<h2 class="repo"><a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(repo.fullName)}</a></h2>
          </div>
          <p class="desc"${repo.description ? "" : " data-ui-copy"}>${repo.description ? escapeHtml(repo.description) : "暂无简介"}</p>
          <div class="meta">
            ${languageChip(repo)}
            ${repo.stars == null ? "" : `<span class="stars">★ ${formatCount(repo.stars)}</span>`}
            ${note}
          </div>
          ${details}
        </div>
        ${activity || links ? `<div class="card-aside">${activity}${links}</div>` : ""}
      </article>`;
}

function discussionLinks(fullName) {
  return `<span class="discuss" aria-label="讨论">` +
    `<a href="${escapeHtml(hnSearchUrl(fullName))}" target="_blank" rel="noreferrer">HN</a> · ` +
    `<a href="${escapeHtml(redditSearchUrl(fullName))}" target="_blank" rel="noreferrer">Reddit</a></span>`;
}

function rankingHeader(activityLabel = "") {
  return `<div class="ranking-head" aria-hidden="true"><span>#</span><span>仓库（Owner / Repo）</span><span>${activityLabel}</span></div>`;
}

/**
 * 单个仓库榜单行：排名、全名外链、简介、语言圆点、总星标、
 * 当日增速、连续上榜徽标、话题标签、许可证、作者头像与 HN/Reddit 讨论外链。
 * v1 旧快照没有 topics/license/ownerAvatarUrl，对应区块直接省略。
 * @param {object} repo
 * @param {object|null} [trend] 该仓库截至当日的上榜档案（来自 buildTrendIndex 前缀计算）；
 *   currentStreak ≥ 2 时展示「连续上榜 N 天 · 峰值 #M」徽标
 */
function repoCard(repo, trend = null) {
  const streak =
    trend && trend.currentStreak >= 2
      ? `<span class="streak">连续上榜 ${escapeHtml(trend.currentStreak)} 天 · 峰值 #${trend.bestRank == null ? "?" : escapeHtml(trend.bestRank)}</span>`
      : "";
  const topicList = Array.isArray(repo.topics) && repo.topics.length
    ? `<ul class="topics">${repo.topics
        .map((topic) => `<li class="topic">${escapeHtml(topic)}</li>`)
        .join("")}</ul>`
    : "";
  const topics = topicList && repo.topics.length > 6
    ? `<details class="topic-details"><summary>话题标签（${repo.topics.length}）</summary>${topicList}</details>`
    : topicList;
  const license = repo.license
    ? `<span class="license">${escapeHtml(repo.license)} 许可证</span>`
    : "";
  const avatar = repo.ownerAvatarUrl
    ? ` <img class="avatar" src="${escapeHtml(repo.ownerAvatarUrl)}" alt="" width="36" height="36" loading="lazy" decoding="async">`
    : "";
  // AI 一句话导读：仅前 N 名且快照里已有 tldr 时显示；旧快照/未启用则整块省略。
  const tldr = repo.tldr
    ? `<p class="tldr"><span class="tldr-tag">AI 导读</span>${escapeHtml(repo.tldr)}</p>`
    : "";
  // v1 旧快照没有 starsToday：不渲染「今日新增 +0」的假增速；字段为 0 时仍显示 +0。
  const delta = repo.starsToday == null
    ? ""
    : `<span class="delta"><span class="delta-label">今日新增</span> +${formatCount(repo.starsToday)}</span>`;

  return rankingRow({
    repo, rank: repo.rank, url: repo.url, avatar, details: tldr + topics, note: license + streak,
    activity: delta, links: discussionLinks(repo.fullName),
  });
}

/**
 * @param {object} snapshot
 * @param {Map<string, object>|null} [trends] fullName → 截至当日的上榜档案
 */
function repoCards(snapshot, trends = null) {
  if (!snapshot.repos?.length) {
    return `<p class="empty">当日暂无数据。</p>`;
  }

  return snapshot.repos
    .map((repo) => repoCard(repo, trends ? trends.get(repo.fullName) ?? null : null))
    .join("\n");
}

/**
 * @param {object} snapshot
 * @param {string} heading
 * @param {{ homeHref: string, trendsHref: string, current: "home" | "day" }} nav
 * @param {string} extraBanner
 * @param {string} afterList
 * @param {Map<string, object>|null} [trends] 传入时为 currentStreak ≥ 2 的仓库渲染连续上榜徽标
 */
function listPage(snapshot, heading, nav, extraBanner = "", afterList = "", trends = null) {
  const sampleBanner = snapshot.sample
    ? `<p class="banner sample">当前为<strong>示例数据</strong>，不是当天的线上抓取结果。</p>`
    : "";
  const fetched = snapshot.fetchedAt
    ? new Date(snapshot.fetchedAt).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC")
    : "";

  return `
  ${header(nav)}
  <main class="wrap" id="main-content" tabindex="-1">
    <section class="hero hero-daily">
      <div>
        <h1>${escapeHtml(heading)}</h1>
        <p class="lede">共 ${snapshot.repos?.length ?? 0} 个仓库${fetched ? ` · 抓取于 ${escapeHtml(fetched)}` : ""}</p>
      </div>
      ${extraBanner}
      ${sampleBanner}
    </section>
    ${dailyRanking(snapshot, trends)}
    ${afterList}
  </main>
  ${footer()}`;
}

function dailyRanking(snapshot, trends) {
  return `${RANK_SEARCH}
    <section class="cards" id="rank-results" aria-label="仓库榜单">
      ${snapshot.repos?.length ? rankingHeader(snapshot.repos.some((repo) => repo.starsToday != null) ? "今日新增 Star" : "") : ""}
      ${repoCards(snapshot, trends)}
    </section>`;
}

/**
 * 周/月聚合榜单行：与日榜卡片同构，但增速为区间累计（+N (7天) / +N (30天)），
 * 附带窗口内上榜天数。
 * @param {object} entry src/aggregate.js 聚合榜条目
 * @param {number} windowDays
 */
function aggregateCard(entry, windowDays) {
  return rankingRow({
    repo: entry, rank: entry.rank, url: entry.url,
    activity: `<span class="delta"><span class="delta-label">区间新增</span> +${formatCount(entry.totalDelta)} (${windowDays}天)</span>`,
    note: `<span class="appear">${windowDays} 天中上榜 ${Number(entry.appearanceDays) || 0} 天</span>`,
    links: discussionLinks(entry.fullName),
  });
}

/**
 * 周/月聚合榜页。窗口内快照不足 2 天、或没有仓库上榜 ≥2 天时渲染友好空状态。
 * @param {{ heading: string, entries: object[], windowDays: number,
 *    start: string, end: string, nav: object, emptyMessage: string, observedDays: number, independentHref?: string }} options
 */
function aggregatePage({
  heading,
  entries,
  windowDays,
  start,
  end,
  nav,
  emptyMessage,
  observedDays,
  independentHref,
}) {
  const cards = entries.length
    ? `
    <section class="cards" aria-label="聚合榜单">
      ${rankingHeader("区间累计新增 Star")}
      ${entries.map((entry) => aggregateCard(entry, windowDays)).join("\n")}
    </section>`
    : `
    <p class="empty">${escapeHtml(emptyMessage)}</p>`;

  return `
  ${header(nav)}
  <main class="wrap" id="main-content" tabindex="-1">
    <section class="hero">

      <h1>${escapeHtml(heading)}</h1>
      <p class="lede">${start ? `${escapeHtml(start)} 至 ${escapeHtml(end)}（${windowDays} 天）· ` : ""}总日榜归档聚合，非 GitHub 原生${escapeHtml(heading)}。窗口内有 ${observedDays} 天真实快照，仅累计仓库上榜当天记录的新增星标，并要求出现 ≥2 天。</p>
      ${independentHref ? `<p class="hero-links board-tabs"><a href="${independentHref}">查看独立采集的 GitHub ${escapeHtml(heading)}</a></p>` : ""}
    </section>
    ${cards}
  </main>
  ${footer()}`;
}

/**
 * 语言子榜索引：列出全部入选语言，相对链接到各自子榜页。
 * @param {object[]} boards src/aggregate.js languageBoards 的输出
 * @param {object} nav
 * @param {string} latestDate
 */
function languagesIndexPage(boards, nav, latestDate) {
  const featured = boards.filter((board) => board.featured);
  const others = boards.filter((board) => !board.featured);
  const list = (items) => `<ol class="archive-list">${items.map((board) => {
    const detail = board.latestCount
      ? `最新一天 ${board.latestCount} 个仓库`
      : `最近上榜 ${escapeHtml(board.lastSeen)}`;
    return `<li><a href="${escapeHtml(board.slug)}/"><span class="date">${escapeHtml(board.language)}</span><span class="count">${detail}</span></a></li>`;
  }).join("\n")}</ol>`;

  return `
  ${header(nav)}
  <main class="wrap" id="main-content" tabindex="-1">
    <section class="hero">
      <h1>语言子榜</h1>
      <p class="lede">从总日榜归档按语言筛选，不是 GitHub 原生语言榜。共 ${boards.length} 种语言${latestDate ? ` · 数据截至 ${escapeHtml(latestDate)}` : ""}。</p>
      <p class="hero-links board-tabs"><a href="../boards/">查看独立语言榜</a></p>
    </section>
    <section class="month-group">
      <h2 class="month-heading">精选语言</h2>
      ${featured.length ? list(featured) : '<p class="empty">暂无可分组的语言数据。</p>'}
    </section>
    ${others.length ? `<section class="month-group"><h2 class="month-heading">其他归档语言</h2>${list(others)}</section>` : ""}
  </main>
  ${footer()}`;
}

/**
 * 单个语言子榜页：最新一天该语言的仓库，按当日排名复用日榜卡片。
 * @param {object} board src/aggregate.js languageBoards 的输出项
 * @param {object} nav
 * @param {string} latestDate
 */
function languageBoardPage(board, nav, latestDate, independentHref) {
  const cards = board.repos.length
    ? `
    <section class="cards" aria-label="语言子榜">
      ${rankingHeader(board.repos.some((repo) => repo.starsToday != null) ? "今日新增 Star" : "")}
      ${board.repos.map((repo) => repoCard(repo)).join("\n")}
    </section>`
    : `
    <p class="empty">最新一天（${escapeHtml(latestDate)}）的总日榜没有 ${escapeHtml(board.language)} 仓库上榜。</p>
    <p class="hero-links"><a href="../../days/${escapeHtml(board.lastSeen)}/">查看最近上榜日：${escapeHtml(board.lastSeen)}</a></p>`;

  return `
  ${header(nav)}
  <main class="wrap" id="main-content" tabindex="-1">
    <section class="hero">
      <h1>${escapeHtml(board.language)}</h1>
      <p class="lede">${escapeHtml(latestDate)} · 总日榜按语言筛选${board.repos.length ? ` · ${board.repos.length} 个仓库` : ""}，非独立采集。</p>
      ${independentHref ? `<p class="hero-links board-tabs"><a href="${independentHref}">查看 GitHub 独立语言日榜</a></p>` : ""}
    </section>
    ${cards}
  </main>
  ${footer()}`;
}

/**
 * "2026-08" → "2026年8月"
 * @param {string} month
 */
function monthLabel(month) {
  const [year, m] = String(month).split("-");
  return `${year}年${Number(m)}月`;
}

/**
 * 归档页里指向某一分页的相对链接（分页间链接全部相对）。
 * 第 1 页固定是 archive/index.html；第 n(n≥2) 页在 archive/page/n/。
 * @param {number} targetPage
 * @param {number} fromPage
 */
function archivePageHref(targetPage, fromPage) {
  if (targetPage === fromPage) return null;
  if (fromPage === 1) return `page/${targetPage}/`;
  return targetPage === 1 ? `../../` : `../${targetPage}/`;
}

/**
 * @param {object} item
 * @param {number} fromPage
 */
function archiveItem(item, fromPage) {
  // 第 1 页在 site/archive/ 下（两级），第 n(n≥2) 页在 site/archive/page/n/ 下（三级）。
  const base = fromPage === 1 ? "../days/" : "../../../days/";
  return `<li><a href="${base}${escapeHtml(item.date)}/"><span class="date">${escapeHtml(item.date)}${item.sample ? "（示例）" : ""}</span><span class="count">${item.repos?.length ?? 0} 个仓库</span></a></li>`;
}

/**
 * 单个归档分页：按月分组的日期列表 + 上一页/下一页 + 页码指示。
 * @param {object[]} snapshots 新到旧排序的全部日归档
 * @param {number} pageNum
 * @param {number} pageCount
 */
function archiveBody(snapshots, pageNum, pageCount) {
  const start = (pageNum - 1) * ARCHIVE_PAGE_SIZE;
  const pageDays = snapshots.slice(start, start + ARCHIVE_PAGE_SIZE);

  const groups = [];
  for (const item of pageDays) {
    const month = String(item.date).slice(0, 7);
    if (!groups.length || groups[groups.length - 1].month !== month) {
      groups.push({ month, days: [] });
    }
    groups[groups.length - 1].days.push(item);
  }

  const groupHtml = groups
    .map(
      (group) => `
        <section class="month-group">
          <h2 class="month-heading">${escapeHtml(monthLabel(group.month))}</h2>
          <ol class="archive-list">
            ${group.days.map((item) => archiveItem(item, pageNum)).join("\n")}
          </ol>
        </section>`,
    )
    .join("\n");

  const prevHref = pageNum > 1 ? archivePageHref(pageNum - 1, pageNum) : null;
  const nextHref = pageNum < pageCount ? archivePageHref(pageNum + 1, pageNum) : null;
  const pager =
    pageCount > 1
      ? `
        <nav class="pager" aria-label="归档分页">
          <span class="pager-slot">${prevHref ? `<a href="${prevHref}" rel="prev">← 上一页</a>` : ""}</span>
          <span class="pager-status">第 ${pageNum} / ${pageCount} 页</span>
          <span class="pager-slot">${nextHref ? `<a href="${nextHref}" rel="next">下一页 →</a>` : ""}</span>
        </nav>`
      : "";

  return `
      ${header({ homeHref: pageNum === 1 ? "../" : "../../../", trendsHref: pageNum === 1 ? "../trends/" : "../../../trends/", current: "archive" })}
      <main class="wrap" id="main-content" tabindex="-1">
        <section class="hero">
          <h1>全部日报</h1>
          <p class="lede">共 ${snapshots.length} 天，最新在上。</p>
        </section>
        ${groupHtml}
        ${pager}
      </main>
      ${footer()}`;
}

/**
 * "历史最热"总榜单个卡片：榜单名次 + 仓库身份 + 跨日趋势统计行。
 * 复用日榜的行结构。
 * @param {object} entry buildTrendIndex 产出的上榜档案
 * @param {number} position 榜单位次（0 起）
 */
function trendCard(entry, position) {
  const peak =
    entry.bestRank == null ? "峰值未知" : `峰值 #${escapeHtml(entry.bestRank)}`;
  const stats = `累计上榜 ${escapeHtml(entry.totalDays)} 天 · ${peak} · 最长连续 ${escapeHtml(entry.longestStreak)} 天 · 最近上榜 ${escapeHtml(entry.lastSeen)}`;
  return rankingRow({
    repo: entry, rank: position + 1, url: entry.url || `https://github.com/${entry.fullName}`,
    note: `<span class="trend-stats">${stats}</span>`,
  });
}

/**
 * 趋势档案页（/trends/）：全部历史快照聚合出的"历史最热"总榜。
 * 历史不足 2 天时给出友好的积累中提示（一天的快照算不出趋势）。
 * @param {Map<string, object>} trendIndex buildTrendIndex 的全部历史档案
 * @param {number} historyDays 已收录的历史天数
 */
function trendsBody(trendIndex, historyDays) {
  const entries = sortTrendLeaderboard([...trendIndex.values()]);
  const lede =
    historyDays < 2
      ? `已收录 ${historyDays} 天快照。`
      : `已收录 ${historyDays} 天快照 · ${entries.length} 个仓库曾上榜，按累计上榜天数排序。`;
  const leaderboard =
    historyDays < 2
      ? `<p class="empty">档案还在积累中：趋势统计至少需要两天的历史快照。可以先到 <a href="../archive/">归档</a> 看看已收录的日报。</p>`
      : `<section class="cards" aria-label="历史最热榜单">
          ${rankingHeader()}
          ${entries.map((entry, position) => trendCard(entry, position)).join("\n")}
        </section>`;

  return `
  ${header({ homeHref: "../", trendsHref: "./", current: "trends" })}
  <main class="wrap" id="main-content" tabindex="-1">
    <section class="hero">
      <h1>趋势档案</h1>
      <p class="lede">${lede} 这里只统计总日榜历史，不代表全站热度。</p>
      <p class="hero-links board-tabs"><a href="../boards/">查看各独立榜的进出与名次变化</a></p>
    </section>
    ${leaderboard}
  </main>
  ${footer()}`;
}

/**
 * 根据 data/*.json 生成静态站点。
 * 站内链接全部使用相对路径，这样在 GitHub Pages 项目站
 * （https://user.github.io/github-trending-daily/）和本地预览都能工作。
 * 唯一例外是 feed：Atom 需要绝对地址，来自 siteUrl 选项（默认 SITE_URL，
 * fork 后覆盖成自己的 Pages 地址），feed 同时写入 site/feed.xml 并以
 * <link rel="alternate"> 出现在每一页的 <head> 里。
 *
 * @param {{ dataDir?: string, siteDir?: string, siteUrl?: string, boardDefinitions?: object[] }} [options]
 */
export function generateSite(options = {}) {
  const dataDir = options.dataDir ?? join(repoRoot, "data");
  const siteDir = options.siteDir ?? join(repoRoot, "site");
  const siteUrl = normalizeBaseUrl(options.siteUrl ?? SITE_URL);
  const feedHref = `${siteUrl}${FEED_PATH}`;
  const snapshots = loadSnapshots(dataDir);

  if (snapshots.length === 0) {
    throw new Error(`No daily JSON files found in ${dataDir}`);
  }

  const boardArchives = loadBoardArchives(dataDir);
  const realSnapshots = snapshots.filter((snapshot) => !snapshot.sample);
  const boardAsOf = [realSnapshots[0]?.date, boardArchives.at(-1)?.date]
    .filter(Boolean).sort().at(-1) ?? snapshots[0].date;
  const dashboardSnapshot = realSnapshots.find((snapshot) => snapshot.date === boardAsOf);
  const dashboardBoards = boardArchives.find((archive) => archive.date === boardAsOf)?.boards;
  const independentBoards = buildBoardCatalog(boardArchives, options.boardDefinitions ?? DEFAULT_BOARDS)
    .map((board) => ({ ...board, analysis: analyzeBoard(board, boardAsOf) }));
  const boardByKey = new Map(independentBoards.map((board) => [board.key, board]));
  const independentHref = (key, homeHref) => {
    const board = boardByKey.get(key);
    return board ? `${homeHref}boards/${boardHref(board)}` : null;
  };

  rmSync(siteDir, { recursive: true, force: true });
  mkdirSync(join(siteDir, "assets"), { recursive: true });
  mkdirSync(join(siteDir, "archive"), { recursive: true });
  mkdirSync(join(siteDir, "days"), { recursive: true });
  mkdirSync(join(siteDir, "trends"), { recursive: true });

  // 数据直出：每个 data/YYYY-MM-DD.json 原样复制为可直接访问的站点 URL。
  mkdirSync(join(siteDir, "data"), { recursive: true });
  for (const name of readdirSync(dataDir).filter((name) =>
    /^\d{4}-\d{2}-\d{2}\.json$/.test(name),
  )) {
    copyFileSync(join(dataDir, name), join(siteDir, "data", name));
  }

  if (boardArchives.length) {
    mkdirSync(join(siteDir, "data/boards"), { recursive: true });
    for (const { date } of boardArchives) {
      const file = `boards/${date}.json`;
      copyFileSync(join(dataDir, file), join(siteDir, "data", file));
    }
  }

  writeFileSync(join(siteDir, ".nojekyll"), "");
  writeFileSync(join(siteDir, "assets/style.css"), SITE_CSS);
  writeFileSync(
    join(siteDir, FEED_PATH),
    generateAtomFeed({ days: snapshots, siteUrl }),
  );

  const latest = snapshots[0];
  const dates = snapshots.map((item) => item.date);

  // 上榜档案：全部历史快照聚合（供总榜页与首页徽标使用）。
  const trendIndex = buildTrendIndex(realSnapshots);

  writeFileSync(
    join(siteDir, "index.html"),
    page(
      `${latest.date} · GitHub 每日热门`,
      "./assets/style.css",
      header({ homeHref: "./", trendsHref: "./trends/", current: "home" }) +
        renderDashboard({
          latest, asOf: boardAsOf, boards: independentBoards,
          snapshot: dashboardSnapshot, archive: dashboardBoards,
          ranking: dailyRanking(latest, latest.sample ? null : trendIndex),
        }) + footer(),
      feedHref,
    ),
  );

  // 趋势档案："历史最热"总榜页。
  writeFileSync(
    join(siteDir, "trends/index.html"),
    page(
      "趋势档案 · GitHub 每日热门",
      "../assets/style.css",
      trendsBody(trendIndex, realSnapshots.length),
      feedHref,
    ),
  );

  // 归档分页：第 1 页 = archive/index.html（最新），其余在 archive/page/N/。
  const pageCount = Math.max(1, Math.ceil(snapshots.length / ARCHIVE_PAGE_SIZE));
  for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
    const isRootPage = pageNum === 1;
    const dir = isRootPage
      ? join(siteDir, "archive")
      : join(siteDir, "archive", "page", String(pageNum));
    mkdirSync(dir, { recursive: true });

    writeFileSync(
      join(dir, "index.html"),
      page(
        `归档${isRootPage ? "" : ` · 第 ${pageNum} 页`} · GitHub 每日热门`,
        isRootPage ? "../assets/style.css" : "../../../assets/style.css",
        archiveBody(snapshots, pageNum, pageCount),
        feedHref,
      ),
    );
  }

  for (let i = 0; i < snapshots.length; i += 1) {
    const snapshot = snapshots[i];
    const newer = snapshots[i - 1];
    const older = snapshots[i + 1];
    const dayDir = join(siteDir, "days", snapshot.date);
    mkdirSync(dayDir, { recursive: true });

    const navLinks = `
      <nav class="day-nav">
        <span>${newer ? `<a href="../${newer.date}/">← ${escapeHtml(newer.date)}</a>` : ""}</span>
        <span>${older ? `<a href="../${older.date}/">${escapeHtml(older.date)} →</a>` : ""}</span>
      </nav>
      <p class="data-line">本日数据 JSON：<a href="../../data/${escapeHtml(snapshot.date)}.json">${escapeHtml(snapshot.date)}.json</a></p>`;

    // 单日页徽标用"截至当日"的前缀档案：snapshots 新到旧排序，slice(i) 即当日及更早的全部快照。
    const prefixTrends = snapshot.sample ? null : buildTrendIndex(snapshots.slice(i).filter((day) => !day.sample));

    writeFileSync(
      join(dayDir, "index.html"),
      page(
        `${snapshot.date} · GitHub 每日热门`,
        "../../assets/style.css",
        listPage(
          snapshot,
          snapshot.date,
          {
            homeHref: "../../",
            trendsHref: "../../trends/",
            current: "day",
          },
          "",
          navLinks,
          prefixTrends,
        ),
        feedHref,
      ),
    );
  }

  writeIndependentBoards(siteDir, feedHref, independentBoards, boardAsOf);
  const projects = collectDailyProjects(dashboardSnapshot, dashboardBoards);
  mkdirSync(join(siteDir, "explore"), { recursive: true });
  writeFileSync(join(siteDir, "explore/index.html"), page(
    "日榜项目库 · GitHub 每日热门",
    "../assets/style.css",
    header({ homeHref: "../", current: "explore" }) + renderExplore(projects, boardAsOf) + footer(),
    feedHref,
  ));
  mkdirSync(join(siteDir, "topics"), { recursive: true });
  writeFileSync(join(siteDir, "topics/index.html"), page(
    "项目主题 · GitHub 每日热门",
    "../assets/style.css",
    `${header({ homeHref: "../", current: "topics" })}${renderTopics(dashboardSnapshot, dashboardBoards, boardAsOf)}${footer()}`,
    feedHref,
  ));

  // 周/月滚动聚合与总日榜语言筛选（聚合逻辑见 src/aggregate.js）。
  const periodBoards = [
    { key: "weekly", heading: "周榜", windowDays: 7, entries: weekly(realSnapshots), window: rollingWindow(realSnapshots, 7) },
    { key: "monthly", heading: "月榜", windowDays: 30, entries: monthly(realSnapshots), window: rollingWindow(realSnapshots, 30) },
  ];
  for (const { key, heading, windowDays, entries, window } of periodBoards) {
    const emptyMessage =
      window.days.length < 2
        ? `数据不足：${heading}至少需要 2 天快照，当前窗口内只有 ${window.days.length} 天。`
        : "窗口内没有仓库上榜 ≥2 天，暂时无法生成榜单。";
    mkdirSync(join(siteDir, key), { recursive: true });
    writeFileSync(
      join(siteDir, key, "index.html"),
      page(
        `${heading} · GitHub 每日热门`,
        "../assets/style.css",
        aggregatePage({
          heading,
          entries,
          windowDays,
          start: window.start,
          end: window.end,
          nav: { homeHref: "../", current: key },
          emptyMessage,
          observedDays: window.days.length,
          independentHref: independentHref(`all:${key}`, "../"),
        }),
        feedHref,
      ),
    );
  }

  // 展示顺序可以变动，但每个已归档语言的书签始终可用。
  const boards = languageBoards(realSnapshots, { includeUnfeatured: true });
  const languageDate = realSnapshots[0]?.date ?? "";
  mkdirSync(join(siteDir, "languages"), { recursive: true });
  writeFileSync(
    join(siteDir, "languages/index.html"),
    page(
      "语言子榜 · GitHub 每日热门",
      "../assets/style.css",
      languagesIndexPage(
        boards,
        { homeHref: "../", current: "languages" },
        languageDate,
      ),
      feedHref,
    ),
  );
  for (const board of boards) {
    const boardDir = join(siteDir, "languages", board.slug);
    mkdirSync(boardDir, { recursive: true });
    writeFileSync(
      join(boardDir, "index.html"),
      page(
        `${board.language} · 语言子榜 · GitHub 每日热门`,
        "../../assets/style.css",
        languageBoardPage(
          board,
          { homeHref: "../../", current: "languages" },
          languageDate,
          independentHref(`${board.slug}:daily`, "../../"),
        ),
        feedHref,
      ),
    );
  }

  writeFileSync(
    join(siteDir, "404.html"),
    page(
      "未找到 · GitHub 每日热门",
      "./assets/style.css",
      `
      ${header({ homeHref: "./", trendsHref: "./trends/", current: "home" })}
      <main class="wrap" id="main-content" tabindex="-1">
        <section class="hero">
          <h1>页面不存在</h1>
          <p class="lede"><a href="./">回到今日热门</a> · <a href="./archive/">查看归档</a> · <a href="./trends/">趋势档案</a></p>
        </section>
      </main>
      ${footer()}`,
      feedHref,
    ),
  );

  writeSiteLocales(siteDir, siteUrl);
  return { latestDate: latest.date, dates, siteDir, siteUrl };
}

function renderIndependentRankings(rows, period, comparison, coverage) {
  return `
    <section class="panel detail-rank-panel">
    <div class="panel-heading"><h2>仓库榜单</h2>${RANK_SEARCH}</div>
    <section class="cards" id="rank-results" aria-label="GitHub 独立榜单">
      ${rankingHeader(`${BOARD_PERIODS[period].stars} Star`)}
      ${rows.map(({ repo, previousRank, recent }) => {
        const stars = period === "daily" && !Object.hasOwn(repo, "starsInPeriod")
          ? repo.starsToday
          : repo.starsInPeriod;
        const activity = Number.isInteger(stars) && stars >= 0
          ? `<span class="delta"><span class="delta-label">${BOARD_PERIODS[period].stars}</span> +${formatCount(stars)}</span>`
          : "";
        let movement = "";
        if (comparison) {
          const delta = previousRank === null ? null : previousRank - repo.rank;
          const text = delta === null ? "较上次进入"
            : delta > 0 ? `上升 ${delta} 位（原 #${previousRank}）`
            : delta < 0 ? `下降 ${-delta} 位（原 #${previousRank}）`
            : `排名不变（#${previousRank}）`;
          movement = `<span class="streak">${text}</span>`;
        }
        const appearances = recent
          ? `<span class="appear">近期有效快照上榜 ${recent.days} / ${coverage} 天 · 最好 #${recent.bestRank}</span>`
          : "";
        const url = `https://github.com/${repo.fullName.split("/").map(encodeURIComponent).join("/")}`;
        return rankingRow({ repo, rank: repo.rank, url, activity, note: movement + appearances });
      }).join("")}
    </section></section>`;
}

function writeIndependentBoards(siteDir, feedHref, boards, asOf) {
  function write(path, title, homeHref, body) {
    const dir = join(siteDir, "boards", path);
    const nav = header({ homeHref, current: "boards" });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), page(
      `${title} · GitHub 每日热门`,
      `${homeHref}assets/style.css`,
      `${nav}<main class="wrap" id="main-content" tabindex="-1">${body}</main>${footer()}`,
      feedHref,
    ));
  }

  write(".", "GitHub 独立榜单", "../", boardsIndex(boards, asOf));
  for (const board of boards) {
    const siblings = boards.filter((item) => item.languageSlug === board.languageSlug);
    write(
      boardHref(board),
      `${boardLanguage(board)} · ${BOARD_PERIODS[board.period].name}`,
      "../../../",
      boardDetail(board, siblings, asOf, renderIndependentRankings),
    );
  }
}
