/** TrendScope: all colors are shared by the system theme and its manual override. */
const DARK = `
  color-scheme: dark;
  --canvas: #0b1120;
  --rail: #0e1628;
  --panel: #10192c;
  --raised: #17233a;
  --text: #f1f5fe;
  --dim: #aab9d1;
  --border: #2c3c58;
  --strong: #526b90;
  --accent: #6cf0cf;
  --accent-soft: #123a3a;
  --violet: #bdadff;
  --danger: #ffb0ad;
  --warn: #ffd08b;
  --warn-bg: #302416;
  --radar: #31679a;
`;

export const SITE_CSS = `
:root {
  color-scheme: light;
  --canvas: #edf2f8;
  --rail: #f9fbff;
  --panel: #fff;
  --raised: #e9eff8;
  --text: #121f34;
  --dim: #4a5d78;
  --border: #c8d4e4;
  --strong: #8197b4;
  --accent: #07624f;
  --accent-soft: #d7f1e8;
  --violet: #5c46a4;
  --danger: #982e33;
  --warn: #774011;
  --warn-bg: #fff0d7;
  --radar: #80afca;
  --rail-width: 220px;
  --curve: 12px;
  --mono: ui-monospace, "SFMono-Regular", Consolas, "Noto Sans Mono", monospace;
  --sans: system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}
html[data-theme="dark"] { ${DARK} }
@media (prefers-color-scheme: dark) {
  html:not([data-theme="light"]) { ${DARK} }
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
html { -webkit-text-size-adjust: 100%; scroll-padding-top: 20px; }
body {
  margin: 0 0 0 var(--rail-width);
  min-height: 100vh;
  background: var(--canvas);
  color: var(--text);
  font: 15px/1.55 var(--sans);
}
h1, h2, h3, p { overflow-wrap: anywhere; }
a { color: var(--accent); text-underline-offset: .21em; }
a:hover { text-decoration-thickness: 2px; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.wrap { width: min(1400px, calc(100% - clamp(30px, 4vw, 68px))); margin-inline: auto; }
.skip-link {
  position: fixed;
  z-index: 20;
  top: 8px;
  left: 12px;
  transform: translateY(-150%);
  padding: 9px 14px;
  border-radius: 6px;
  background: var(--panel);
}
.skip-link:focus { transform: none; }

.site-header {
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 5;
  width: var(--rail-width);
  background: var(--rail);
  border-right: 1px solid var(--border);
}
.header-inner {
  display: grid;
  grid-template-rows: auto 1fr auto;
  grid-template-columns: minmax(0, 1fr);
  width: 100%;
  height: 100%;
  padding: 24px 15px 15px;
  overflow: auto;
}
.brand {
  display: grid;
  grid-template-columns: 38px 1fr;
  align-items: center;
  gap: 0 11px;
  min-height: 62px;
  margin: 0 4px 18px;
  padding: 0 0 16px;
  border-bottom: 1px solid var(--border);
  color: var(--dim);
  text-decoration: none;
  font-size: 12px;
}
.brand::before {
  content: "";
  grid-row: 1 / 3;
  width: 38px;
  aspect-ratio: 1;
  background: var(--accent);
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40' fill='none' stroke='black'%3E%3Ccircle cx='20' cy='20' r='18'/%3E%3Ccircle cx='20' cy='20' r='12' opacity='.55'/%3E%3Ccircle cx='20' cy='20' r='6' opacity='.4'/%3E%3Cpath d='M20 20 34 6' stroke-width='2'/%3E%3Ccircle cx='20' cy='20' r='2' fill='black'/%3E%3Ccircle cx='34' cy='6' r='2.8' fill='black'/%3E%3C/svg%3E") center/100% no-repeat;
}
.brand::after {
  content: "TrendScope";
  grid-column: 2;
  grid-row: 1;
  color: var(--text);
  font-size: 21px;
  font-weight: 850;
  letter-spacing: -.055em;
  line-height: 1.05;
}
.nav { display: flex; flex-direction: column; gap: 5px; }
.nav a, .feed-link {
  display: flex;
  align-items: center;
  min-height: 42px;
  padding: 6px 11px;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--dim);
  font-weight: 650;
  text-decoration: none;
  white-space: nowrap;
}
.nav a::before {
  content: "◇";
  width: 24px;
  flex: none;
  margin-right: 7px;
  color: var(--violet);
  font: 17px/1 var(--mono);
}
html[lang="en"] .nav a { white-space: normal; }
.nav a:nth-child(1)::before { content: "⌂"; }
.nav a:nth-child(2)::before { content: "▦"; }
.nav a:nth-child(3)::before { content: "#"; }
.nav a:nth-child(4)::before { content: "◫"; }
.nav a:nth-child(5)::before { content: "↗"; }
.nav-caption { margin: 12px 8px 3px; padding-top: 10px; border-top: 1px solid var(--border); color: var(--dim); font: 11px/1.3 var(--mono); }
.nav a:nth-of-type(n+7) { color: var(--dim); font-size: 13px; min-height: 34px; }
.nav a:hover, .feed-link:hover, .theme-toggle:hover { color: var(--text); background: var(--raised); }
.nav a[aria-current="page"] {
  border-color: var(--accent-soft);
  border-left-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}
.nav a[aria-current="page"]::before { color: var(--accent); }
.header-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}
.feed-link { padding-inline: 7px; }
.locale-switch {
  display: grid;
  place-items: center;
  min-height: 36px;
  padding-inline: 6px;
  border-radius: 6px;
  color: var(--dim);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  text-decoration: none;
}
.locale-switch:hover { color: var(--accent); background: var(--raised); }
.theme-toggle {
  display: grid;
  place-items: center;
  flex: none;
  width: 40px;
  height: 40px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
  color: var(--text);
  cursor: pointer;
}
.theme-toggle svg { width: 18px; height: 18px; }
.icon-sun { display: none; }
html[data-theme="dark"] .icon-sun { display: block; }
html[data-theme="dark"] .icon-moon { display: none; }
@media (prefers-color-scheme: dark) {
  html:not([data-theme="light"]) .icon-sun { display: block; }
  html:not([data-theme="light"]) .icon-moon { display: none; }
}

.hero { padding: clamp(27px, 4vw, 54px) 0 clamp(20px, 2.8vw, 35px); }
.hero-daily { display: flex; justify-content: space-between; align-items: end; flex-wrap: wrap; gap: 14px; }
.hero h1, .radar-hero h1 { margin: 0; font-size: clamp(32px, 4vw, 55px); font-weight: 820; line-height: 1.1; letter-spacing: -.055em; }
.lede { margin: 12px 0 0; color: var(--dim); }
.hero-links { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; }
.hero-links a, .pager a, .day-nav a, .board-tabs a {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  gap: 8px;
  padding: 6px 13px;
  border: 1px solid var(--strong);
  border-radius: 7px;
  background: var(--panel);
  color: var(--text);
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
}
.hero-links a:hover, .pager a:hover, .day-nav a:hover, .board-tabs a:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.banner, .empty {
  margin: 0 0 16px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 7px;
  color: var(--dim);
  background: var(--panel);
}
.banner { background: var(--warn-bg); color: var(--warn); border-color: var(--warn); }
.lede + .banner { margin-top: 14px; }
.hero-daily .banner { flex-basis: 100%; }

.radar-hero {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  margin: 20px 0 16px;
  padding: clamp(18px, 2.1vw, 28px);
  border: 1px solid var(--border);
  border-radius: var(--curve);
  background: var(--panel);
}
.radar-hero p { margin: 11px 0 16px; color: var(--dim); }
.radar-hero-content { position: relative; max-width: 675px; }
.radar-hero .hero-links a:first-child {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}
.radar-art {
  position: absolute;
  z-index: -1;
  inset: 0 0 0 auto;
  width: min(65%, 640px);
  background:
    radial-gradient(circle at 86% 72%, var(--accent) 0 3px, transparent 4px),
    repeating-radial-gradient(circle at 86% 72%, transparent 0 35px, var(--radar) 36px 37px, transparent 38px 54px),
    linear-gradient(to right, var(--border) 1px, transparent 1px) 0 0/26px 26px,
    linear-gradient(to bottom, var(--border) 1px, transparent 1px) 0 0/26px 26px;
  mask: linear-gradient(to right, transparent 10%, #000a 70%, #000);
  opacity: .73;
}
.snapshot-date {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 8px;
  color: var(--dim);
  font: 12px/1.35 var(--mono);
}
.snapshot-date span { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
.signal-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 13px;
  margin-bottom: 18px;
}
.signal {
  display: grid;
  align-content: start;
  gap: 2px;
  padding: 13px 16px;
  border: 1px solid var(--strong);
  border-left: 4px solid var(--accent);
  border-radius: 9px;
  background: var(--panel);
  color: var(--text);
  text-decoration: none;
}
.signal:nth-child(2) { border-left-color: var(--violet); }
.signal:hover { border-color: var(--accent); }
.signal span { font-weight: 700; font-size: 13px; }
.signal strong {
  color: var(--accent);
  font: 800 clamp(23px, 3vw, 36px)/1.14 var(--mono);
  font-variant-numeric: tabular-nums;
  letter-spacing: -.055em;
}
.signal strong i { color: var(--dim); font: 500 .68em/1 var(--mono); white-space: nowrap; }
.signal small { color: var(--dim); font-size: 11px; line-height: 1.45; }
.dashboard-grid { display: grid; grid-template-columns: minmax(0, 5fr) minmax(252px, 3fr); align-items: start; gap: 16px; }
.dashboard-aside { display: grid; gap: 12px; min-width: 0; }
.panel, .board-insight {
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: var(--curve);
  background: var(--panel);
}
.panel-heading {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 8px;
  padding: 13px 16px;
}
.panel-heading h2, .board-insight h2 { margin: 0; font-size: clamp(18px, 2.4vw, 24px); line-height: 1.22; letter-spacing: -.025em; }
.panel-heading p { margin: 4px 0 0; color: var(--dim); font-size: 12px; }
.panel-heading a { align-self: center; font-size: 12px; font-weight: 700; white-space: nowrap; text-decoration: none; }
.panel-heading a:hover { text-decoration: underline; }
.panel-foot, .source-note p, .source-note > a { display: block; margin: 0; padding: 0 16px 12px; color: var(--dim); font-size: 12px; }
.source-note > a { color: var(--accent); }
.coverage table { width: calc(100% - 24px); margin-inline: 12px; border-collapse: collapse; text-align: left; font-size: 12px; }
.coverage thead { background: var(--raised); color: var(--dim); }
.coverage th, .coverage td { padding: 3px 4px; border-bottom: 1px solid var(--border); }
.coverage th[scope="row"] { font-weight: 650; white-space: nowrap; }
.coverage th:not(:first-child), .coverage td { text-align: center; }
.coverage-cell {
  display: inline-grid;
  place-items: center;
  width: min(100%, 41px);
  min-width: 30px;
  height: 29px;
  margin: 1px 0;
  border: 1px solid var(--border);
  border-radius: 5px;
  color: var(--dim);
  font: 700 15px/1 var(--mono);
  text-decoration: none;
}
.coverage-cell:hover { border-color: var(--accent); }
.is-ok { color: var(--accent); background: var(--accent-soft); }
.is-error { color: var(--danger); }
.is-retained { color: var(--warn); }
.is-empty { color: var(--violet); }
.coverage-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 9px;
  margin: 10px 12px 13px;
  color: var(--dim);
  font-size: 11px;
}
.coverage-legend span { background: transparent; white-space: nowrap; }
.coverage-legend b { display: inline-block; min-width: 10px; font-family: var(--mono); }
.coverage-strip { display: grid; grid-template-columns: repeat(14, minmax(0, 1fr)); gap: 5px; margin: 6px 0; }
.coverage-strip i { height: 12px; border: 1px solid var(--border); border-radius: 4px; }
.coverage-strip .is-ok { background: var(--accent); border-color: var(--accent); }
.coverage-strip .is-empty { border-color: var(--violet); }
.coverage-strip .is-error { border-color: var(--danger); }
.coverage-strip .is-retained { background: var(--warn-bg); border-color: var(--warn); }

.rank-search { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 9px; color: var(--dim); font-size: 12px; }
.rank-search input {
  flex: 1 1 165px;
  min-width: 0;
  max-width: 320px;
  min-height: 38px;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--canvas);
  color: var(--text);
  font: inherit;
}
.rank-search input::placeholder { color: var(--dim); }
.rank-search output { line-height: 1.25; }
.cards { --rank-width: 44px; --activity-width: minmax(80px, 18%); margin: 0 0 18px; }
.ranking-head, .card {
  display: grid;
  grid-template-columns: var(--rank-width) minmax(0, 1fr) var(--activity-width);
  align-items: start;
  gap: 12px;
}
.ranking-head {
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--raised);
  color: var(--dim);
  font-size: 12px;
  font-weight: 700;
}
.ranking-head span:last-child, .card-aside { text-align: right; }
.card { padding: 13px 12px; border-bottom: 1px solid var(--border); }
.card:focus-within { background: var(--raised); }
.card:not(:has(.card-aside)) .card-content { grid-column: 2 / -1; }
.rank {
  padding-top: 2px;
  color: var(--accent);
  font: 750 clamp(18px, 2.2vw, 25px)/1.22 var(--mono);
  font-variant-numeric: tabular-nums;
}
.card-head { display: flex; align-items: center; gap: 7px; }
.avatar { width: 21px; height: 21px; border: 1px solid var(--border); border-radius: 5px; flex: none; }
.repo { margin: 0; font-size: clamp(15px, 1.65vw, 19px); line-height: 1.25; font-weight: 730; overflow-wrap: anywhere; }
.repo a { color: var(--text); text-decoration: none; }
.repo a:hover { color: var(--accent); text-decoration: underline; }
.desc {
  display: -webkit-box;
  margin: 4px 0 0;
  color: var(--dim);
  font-size: 13px;
  line-height: 1.46;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.meta, .topics {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  margin: 6px 0 0;
  color: var(--dim);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.lang { display: inline-flex; align-items: center; gap: 5px; }
.dot { width: 8px; height: 8px; flex: none; border-radius: 50%; background: hsl(var(--hue, 210) 66% 54%); }
.tldr { margin: 8px 0 0; padding: 5px 8px; border-left: 2px solid var(--violet); background: var(--raised); font-size: 12px; }
.tldr-tag { margin-right: 8px; color: var(--violet); font-weight: 700; }
.topics { list-style: none; padding: 0; }
.topic-details { margin-top: 4px; color: var(--dim); font-size: 11px; }
.topic-details summary, .board-method summary, .month-group > summary { cursor: pointer; }
.topic, .streak, .stars { padding: 1px 6px; border: 1px solid var(--border); border-radius: 5px; }
.streak { color: var(--accent); border-color: var(--accent-soft); background: var(--accent-soft); }
.card-aside { display: grid; justify-items: end; gap: 6px; min-width: 0; }
.delta {
  padding: 3px 6px;
  border: 1px solid var(--accent);
  border-radius: 6px;
  color: var(--accent);
  font: 680 13px/1.28 var(--mono);
  overflow-wrap: anywhere;
}
.delta-label { display: block; color: var(--dim); font: 500 9px/1.4 var(--sans); }
.discuss { color: var(--dim); font-size: 11px; white-space: nowrap; }
.discuss a { color: inherit; }
.dashboard-list .rank-search { margin: 0 12px 10px; }
.dashboard-list .banner { margin: 7px 12px 12px; }
.dashboard-list .cards { margin: 0 10px 12px; --rank-width: 31px; --activity-width: minmax(73px, 18%); }

.month-group { margin: 0 0 15px; border: 1px solid var(--border); border-radius: var(--curve); background: var(--panel); }
.month-heading { margin: 0; padding: 10px 14px; color: var(--text); background: var(--raised); border-radius: inherit; font-size: 16px; font-weight: 750; }
.archive-list { list-style: none; padding: 0; margin: 0; }
.archive-list li + li { border-top: 1px solid var(--border); }
.archive-list a {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  padding: 10px 14px;
  color: var(--text);
  text-decoration: none;
  overflow-wrap: anywhere;
}
.archive-list a:hover { background: var(--raised); color: var(--accent); }
.date { font-weight: 700; font-variant-numeric: tabular-nums; }
.count { color: var(--dim); font-size: 12px; text-align: right; }
.pager, .day-nav { display: flex; justify-content: space-between; align-items: center; gap: 7px; margin: 17px 0; }
.pager-slot { flex: 1; }
.pager-slot:last-child { text-align: right; }
.pager-status, .data-line { color: var(--dim); font-size: 12px; }
.data-line { margin: 0 0 25px; overflow-wrap: anywhere; }
.site-footer { margin-top: 30px; padding: 12px 0 20px; border-top: 1px solid var(--border); color: var(--dim); font-size: 11px; }

.board-group {
  display: grid;
  grid-template-columns: minmax(100px, 1fr) 3fr;
  align-items: center;
  gap: 9px;
  padding: 11px 14px;
}
.board-group + .board-group { border-top: 1px solid var(--border); }
.board-group h3 { margin: 0; font-size: 16px; }
.board-group ul { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; margin: 0; padding: 0; list-style: none; }
.board-group a {
  display: block;
  padding: 5px 9px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--raised);
  color: var(--text);
  text-decoration: none;
}
.board-group small { display: block; color: var(--dim); font-size: 11px; }
.board-group a:hover, .board-tabs a[aria-current="page"] { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.board-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.board-kicker { margin: 0 0 8px; color: var(--dim); font-size: 12px; }
.board-insight {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: 14px 26px;
  margin-bottom: 21px;
  padding: 15px 17px;
}
.board-insight > h2, .board-insight > p { grid-column: 1; }
.board-insight > p { margin: 0; color: var(--dim); font-size: 13px; }
.board-metrics { display: flex; flex-wrap: wrap; gap: 7px; grid-column: 1; margin: 0; }
.board-metrics div { flex: 1 1 118px; padding: 6px 8px; border-radius: 6px; background: var(--raised); }
.board-metrics dt { color: var(--dim); font-size: 11px; }
.board-metrics dd { margin: 3px 0 0; color: var(--accent); font: 750 21px/1.2 var(--mono); }
.observation-window { grid-column: 2; grid-row: 1 / span 3; align-self: start; padding: 9px 11px; border: 1px solid var(--border); border-radius: 7px; color: var(--dim); font-size: 12px; }
.observation-window h3 { font-size: 15px; margin: 0 0 4px; color: var(--text); }
.board-method summary { padding: 5px 0; color: var(--accent); }
.board-method ul { overflow-wrap: anywhere; }
.board-timeline { display: grid; grid-template-columns: repeat(auto-fit, minmax(87px, 1fr)); gap: 5px; margin: 8px 0 0; padding: 0; list-style: none; }
.board-timeline li { padding: 5px; border: 1px solid var(--border); border-radius: 4px; color: var(--dim); font-size: 10px; }
.board-timeline time { display: block; font-family: var(--mono); }

.detail-rank-panel > .panel-heading { flex-wrap: wrap; align-items: center; }
.detail-rank-panel .rank-search { margin: 0; }
.detail-rank-panel .cards { margin-inline: 10px; }
.project-list .project-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(80px, 34%); padding: 14px; }
.project-sources { list-style: none; display: flex; flex-wrap: wrap; gap: 4px 8px; margin: 0; padding: 0; }
.project-sources a { display: inline-block; padding: 3px 6px; border: 1px solid var(--border); border-radius: 5px; font-size: 11px; text-decoration: none; }
.project-sources a:hover { background: var(--accent-soft); }

@media (max-width: 1060px) {
  :root { --rail-width: 182px; }
  .brand::after { font-size: 18px; }
  .board-insight { grid-template-columns: 1fr; }
  .observation-window { grid-column: 1; grid-row: auto; }
}
@media (max-width: 810px) {
  :root { --rail-width: 0px; }
  html { scroll-padding-top: 108px; }
  .site-header { position: sticky; inset: 0 0 auto; width: auto; border: 0; border-bottom: 1px solid var(--border); }
  .header-inner { width: calc(100% - 26px); height: auto; padding: 4px 0 0; grid-template: auto auto / 1fr auto; gap: 3px; overflow: visible; }
  .brand { min-height: 44px; grid-column: 1; margin: 0; padding: 0; border: 0; grid-template-columns: 31px auto; justify-content: start; gap: 0 8px; }
  .brand::before { width: 31px; }
  .brand::after { align-self: end; }
  .header-actions { grid-column: 2; grid-row: 1; padding: 0; border: 0; gap: 2px; }
  .nav { grid-column: 1 / -1; flex-direction: row; gap: 5px; overflow-x: auto; padding: 1px 1px 4px; }
  html[lang="en"] .nav a { white-space: nowrap; }
  .nav a, .nav a:nth-of-type(n+7) { min-height: 34px; margin: 0; font-size: 12px; padding: 4px 8px; }
  .nav a::before, .nav-caption { display: none; }
  .nav a:focus-visible { outline-offset: -2px; }
}
@media (max-width: 645px) {
  .dashboard-grid { display: flex; flex-direction: column; }
  .dashboard-grid > * { width: 100%; }
  .radar-hero { margin-top: 12px; }
  .radar-art { opacity: .38; }
  .signal-grid { gap: 5px; }
  .signal { padding: 8px 6px; border-left-width: 2px; }
  .signal span { font-size: 10px; }
  .signal strong { font-size: clamp(16px, 5vw, 23px); }
  .signal small { font-size: 9px; }
  .card, .ranking-head { grid-template-columns: 26px minmax(0, 1fr); gap: 6px; padding-inline: 8px; }
  .ranking-head span:last-child { display: none; }
  .rank { font-size: 17px; }
  .card-aside { grid-column: 2; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; text-align: left; }
  .delta-label { display: inline; margin-right: 3px; }
  .board-group { grid-template-columns: minmax(60px, .8fr) 3fr; gap: 5px; padding-inline: 8px; }
  .board-group h3 { font-size: 12px; }
  .board-group a { padding-inline: 5px; }
  .board-group small { font-size: 10px; }
  .coverage table { font-size: 11px; }
  .project-list .project-row { grid-template-columns: 1fr; }
}
`;
