import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { load } from "cheerio";
import { englishCopy } from "./english-copy.js";
import { escapeHtml } from "./html.js";

function htmlFiles(directory, prefix = "") {
  return readdirSync(join(directory, prefix), { withFileTypes: true }).flatMap((entry) => {
    const path = prefix + entry.name;
    if (entry.isDirectory()) return htmlFiles(directory, path + "/");
    return entry.isFile() && entry.name.endsWith(".html") ? [path] : [];
  });
}

function routeFor(file) {
  return file.replace(/(?:^|\/)index\.html$/, (match) => match.startsWith("/") ? "/" : "");
}

function up(file, levels = 0) {
  return "../".repeat(file.split("/").length - 1 + levels) || "./";
}

function headLinks(siteUrl, route, lang) {
  const zh = escapeHtml(new URL(route, siteUrl).href);
  const en = escapeHtml(new URL("en/" + route, siteUrl).href);
  return `
  <link rel="canonical" href="${lang === "en" ? en : zh}">
  <link rel="alternate" hreflang="zh-CN" href="${zh}">
  <link rel="alternate" hreflang="en" href="${en}">
  <link rel="alternate" hreflang="x-default" href="${zh}">`;
}

function languageSwitch(href, english) {
  const nativeName = english ? "简体中文" : "English";
  const lang = english ? "zh-CN" : "en";
  return `<a class="locale-switch" href="${escapeHtml(href)}" lang="${lang}" hreflang="${lang}">${nativeName}</a>`;
}

/** Locale prefixes belong to HTML routes only. Data feeds and assets have one shared canonical URL. */
function englishHref(value, file) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#|\?)/i.test(value)) return value;
  const route = routeFor(file);
  const resolved = new URL(value, "https://locale.invalid/" + route);
  if (!/^\/(?:assets\/|data\/|feed\.xml$)/.test(resolved.pathname)) return value;
  return up(file, 1) + resolved.pathname.slice(1) + resolved.search + resolved.hash;
}

function replaceUiText(node) {
  if (node.type === "text") {
    if (/\p{Script=Han}/u.test(node.data)) {
      node.data = node.data.replace(/\S(?:[\s\S]*\S)?/, englishCopy);
    }
    return;
  }
  // Keep upstream repo names, repository descriptions, topic tags and generated summaries unchanged.
  const classes = node.attribs?.class?.split(/\s+/) ?? [];
  if (classes.includes("tldr")) {
    for (const child of node.children ?? []) {
      if (child.attribs?.class === "tldr-tag") replaceUiText(child);
    }
    return;
  }
  if (["script", "style"].includes(node.name) || classes.includes("repo") || classes.includes("topic")) return;
  if (classes.includes("desc") && node.attribs?.["data-ui-copy"] === undefined) return;
  if (classes.includes("lang") && !classes.includes("muted")) return;
  for (const attr of ["title", "aria-label", "placeholder", "content"]) {
    if (node.attribs?.[attr]) node.attribs[attr] = englishCopy(node.attribs[attr]);
  }
  for (const child of node.children ?? []) replaceUiText(child);
}

function localizeEnglish(html, file, siteUrl, route) {
  const $ = load(html);
  $("html").attr("lang", "en");
  replaceUiText($("html")[0]);
  $("[href]").each((_, el) => $(el).attr("href", englishHref($(el).attr("href"), file)));
  const chineseHref = up(file, 1) + route;
  $(".header-actions").prepend(languageSwitch(chineseHref, true));
  $("head").append(headLinks(siteUrl, route, "en"));
  return $.html();
}

/** Keep existing Chinese HTML and route structure; emit an English counterpart for each page. */
export function writeSiteLocales(siteDir, siteUrl) {
  const base = siteUrl.endsWith("/") ? siteUrl : siteUrl + "/";
  for (const file of htmlFiles(siteDir)) {
    const route = routeFor(file);
    const absolute = join(siteDir, file);
    const html = readFileSync(absolute, "utf8");
    const english = join(siteDir, "en", file);
    mkdirSync(dirname(english), { recursive: true });
    writeFileSync(english, localizeEnglish(html, file, base, route));
    writeFileSync(absolute, html.replace("</head>", headLinks(base, route, "zh-CN") + "\n</head>")
      .replace('<div class="header-actions">', '<div class="header-actions">' +
        languageSwitch(up(file) + "en/" + route, false)));
  }
}
