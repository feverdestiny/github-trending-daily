import { load } from "cheerio";

/**
 * GitHub 趋势页 HTML 解析失败。
 * 用于把「空页面 / 结构变更 / 登录墙」等和网络错误区分开。
 */
export class ParseError extends Error {
  /**
   * @param {string} message
   */
  constructor(message) {
    super(message);
    this.name = "ParseError";
  }
}

/**
 * 把 "25,151" / "963 位用户今天星标了该仓库" 这类文案里的第一个整数解析出来。
 * 只取数字、无视周边文案,因此对界面语言不敏感。
 * @param {string} text
 * @returns {number}
 */
export function parseCount(text) {
  const match = String(text ?? "")
    .replace(/,/g, "")
    .match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

/**
 * 从仓库相对路径解析 owner/name。忽略登录、话题等非仓库链接。
 * @param {string | undefined} href
 * @returns {{ owner: string, name: string, fullName: string, url: string } | null}
 */
function parseRepoHref(href) {
  if (!href) return null;
  const path = href.split("?")[0].replace(/\/$/, "");
  const match = path.match(/^\/([^/]+)\/([^/]+)$/);
  if (!match) return null;

  const [, owner, name] = match;
  const reserved = new Set([
    "login",
    "signup",
    "topics",
    "explore",
    "settings",
    "orgs",
    "features",
    "enterprise",
    "pricing",
    "marketplace",
    "sponsors",
    "about",
    "site",
  ]);
  if (reserved.has(owner.toLowerCase())) return null;
  return {
    owner,
    name,
    fullName: `${owner}/${name}`,
    url: `https://github.com/${owner}/${name}`,
  };
}

/**
 * 在单张卡片里找仓库主链接。
 * 脆弱点：GitHub 历史上用过 h2 / h3，类名也会变；因此同时试标题链接和「看起来像 owner/repo」的 href。
 * @param {import("cheerio").CheerioAPI} $
 * @param {import("cheerio").Element} article
 */
function findRepoIdentity($, article) {
  const $article = $(article);
  // 并集选择器按 DOM 顺序返回，不能保证标题排在推广或赞助链接前。
  for (const selector of ["h2 a[href], h3 a[href]", "a[href]"]) {
    for (const el of $article.find(selector).toArray()) {
      const identity = parseRepoHref($(el).attr("href"));
      if (identity) return identity;
    }
  }
  return null;
}

/**
 * 选择趋势卡片节点。优先官方长期使用的 article.Box-row，再逐级回退。
 * 这些选择器会随 GitHub 改版失效，修改时请对照真实 HTML。
 * @param {import("cheerio").CheerioAPI} $
 */
function selectRepoCards($) {
  const selectors = [
    "article.Box-row",
    'article[class*="Box-row"]',
    "article",
  ];

  for (const selector of selectors) {
    const nodes = $(selector).toArray();
    if (nodes.length > 0) return nodes;
  }
  return [];
}

/**
 * 结构化提取「当前榜单周期新增星标」，不依赖本地化文案。
 * 按可靠度依次尝试,命中即返回:
 *   1. class 含 float-sm-right 的元素——GitHub 现行把日增量放在这个右浮动
 *      元素里(span 或链接都兼容),属性比文案稳定;
 *   2. 卡片里第二个指向 /stargazers 的链接——若日增量改成链接形态(与总星标
 *      相同的 href 模式、不同类名),按文档顺序总星标在前、日增量在后。
 * 文案只用于取数字(parseCount),本地化语言不影响结果。
 * 缺失或无法解析返回 null；旧日榜在写入时继续缺省为 0。
 * @param {import("cheerio").CheerioAPI} $
 * @param {import("cheerio").Element} card
 * @returns {number | null}
 */
function extractPeriodStars($, card) {
  const $card = $(card);

  const candidates = [
    ...$card.find('[class*="float-sm-right"]').toArray(),
    ...$card.find('a[href*="/stargazers"]').toArray().slice(1),
  ];

  for (const el of candidates) {
    const value = $(el).text();
    if (/\d/.test(value)) return parseCount(value);
  }
  return null;
}

/**
 * 解析 github.com/trending 的 HTML，返回稳定 schema 的仓库列表。
 * 残缺卡片会被跳过；若整页都解析不出有效仓库则抛出 ParseError。
 *
 * @param {string} html
 * @returns {Array<{
 *   rank: number,
 *   owner: string,
 *   name: string,
 *   fullName: string,
 *   url: string,
 *   description: string,
 *   language: string,
 *   stars: number,
 *   starsToday: number
 * }>}
 */
export function parseTrendingHtml(html) {
  if (typeof html !== "string" || html.trim() === "") {
    throw new ParseError(
      "Trending HTML is empty. The request may have been blocked or returned no body.",
    );
  }

  const $ = load(html);
  const cards = selectRepoCards($);

  if (cards.length === 0) {
    const snippet = html.replace(/\s+/g, " ").slice(0, 180);
    throw new ParseError(
      `No trending repo cards found (tried article.Box-row and article fallbacks). GitHub markup may have changed. Snippet: ${snippet}`,
    );
  }

  return parseRepoCards($, cards);
}

function parseRepoCards($, cards, period) {
  const repos = [];
  const seen = new Set();
  for (const card of cards) {
    const identity = findRepoIdentity($, card);
    if (!identity) continue;
    const key = identity.fullName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const $card = $(card);
    const description = $card.find("p").first().text().replace(/\s+/g, " ").trim();
    const language = $card.find('[itemprop="programmingLanguage"]').first().text().trim();

    // 总星标通常在指向 /stargazers 的链接里；没有链接时退回整卡数字。
    const starsText = $card.find('a[href*="/stargazers"]').first().text();
    const stars = parseCount(starsText);

    const periodStars = extractPeriodStars($, card);

    repos.push({
      rank: repos.length + 1,
      owner: identity.owner,
      name: identity.name,
      fullName: identity.fullName,
      url: identity.url,
      description,
      language,
      stars,
      ...(!period || period === "daily" ? { starsToday: periodStars ?? 0 } : {}),
      ...(period ? { starsInPeriod: periodStars } : {}),
    });
  }

  if (repos.length === 0) {
    throw new ParseError(
      `Found ${cards.length} card(s) but none contained a valid owner/repo link. GitHub markup may have changed.`,
    );
  }

  return repos;
}

/**
 * 独立榜只接收 GitHub 返回的目标语言和周期。缺失选择器或榜单内容时，
 * 不把改版/登录墙误当成官方空榜。
 */
export function parseTrendingBoardHtml(html, { source, period }) {
  const $ = load(html);
  const expected = new URL(source);
  const menu = $("main .Box-header #select-menu-date");
  const selected = menu.find("a[role='menuitemradio'][aria-checked='true']").attr("href");
  const canonical = $("link[rel='canonical']").attr("href");
  if (!matchesTrendingUrl(canonical, expected) || !matchesTrendingUrl(selected, expected, period)) {
    throw new ParseError("Trending page did not confirm the requested language and period.");
  }

  const box = menu.closest(".Box");
  const cards = box.find("article.Box-row").toArray();
  if (cards.length) return parseRepoCards($, cards, period);

  const empty = box.find(".blankslate-heading").text().replace(/\s+/g, " ").trim();
  if (/^It looks like we don['’]t have any trending repositories\b/i.test(empty)) return [];
  throw new ParseError("Trending board contained neither repository cards nor GitHub's empty state.");
}

function matchesTrendingUrl(href, expected, period) {
  try {
    if (!href) return false;
    const actual = new URL(href, expected.origin);
    return actual.origin === expected.origin
      && decodeURIComponent(actual.pathname) === decodeURIComponent(expected.pathname)
      && (!period || (
        actual.searchParams.get("since") === period && !actual.searchParams.has("spoken_language_code")
      ));
  } catch {
    return false;
  }
}
