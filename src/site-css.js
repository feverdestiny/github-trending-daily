/** 手动深色与系统深色共用同一组变量；不依赖外部字体或图标库。 */
const DARK_THEME = `
  color-scheme: dark;
  --bg: #161b17;
  --surface: #1e2620;
  --ink: #eef1e6;
  --muted: #b7c0b1;
  --line: #435046;
  --rule: #748372;
  --accent: #b7d69b;
  --accent-soft: #28382a;
  --badge: #303b32;
  --warn-bg: #392d20;
  --warn-border: #906737;
  --warn-ink: #ffd1a0;
`;

export const SITE_CSS = `
:root {
  color-scheme: light;
  --bg: #f6f4ed;
  --surface: #fdfbf5;
  --ink: #17281e;
  --muted: #526055;
  --line: #c6cbc0;
  --rule: #778575;
  --accent: #365927;
  --accent-soft: #e8eddf;
  --badge: #ecece2;
  --warn-bg: #fff1de;
  --warn-border: #ba854d;
  --warn-ink: #713c13;
  --serif: Georgia, "Noto Serif CJK SC", "Songti SC", SimSun, serif;
  --sans: system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}
html[data-theme="dark"] { ${DARK_THEME} }
@media (prefers-color-scheme: dark) {
  html:not([data-theme="light"]) { ${DARK_THEME} }
}

* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; scroll-padding-top: 105px; }
body {
  margin: 0;
  min-height: 100vh;
  background: var(--bg);
  color: var(--ink);
  font: 16px/1.55 var(--sans);
}
a { color: var(--accent); text-underline-offset: 0.23em; }
a:hover { text-decoration-thickness: 2px; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 4px; }
.wrap { width: min(1320px, calc(100% - clamp(32px, 6vw, 88px))); margin-inline: auto; }
.skip-link {
  position: fixed;
  z-index: 20;
  top: 8px;
  left: 12px;
  padding: 9px 14px;
  transform: translateY(-150%);
  background: var(--surface);
}
.skip-link:focus { transform: none; }

.site-header {
  position: sticky;
  top: 0;
  z-index: 10;
  background: var(--bg);
  border-bottom: 1px solid var(--ink);
}
.header-inner {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  column-gap: 22px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  color: var(--ink);
  font: 700 clamp(18px, 2.2vw, 30px)/1.2 var(--serif);
  white-space: nowrap;
  text-decoration: none;
}
.brand::before {
  content: "";
  width: clamp(30px, 3vw, 40px);
  aspect-ratio: 1;
  border-radius: 8px;
  background: #365927 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'%3E%3Ccircle cx='6' cy='18' r='1.7' fill='%23f6f4ed'/%3E%3Cpath d='M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14' stroke='%23f6f4ed' stroke-width='2.6' stroke-linecap='round'/%3E%3C/svg%3E") center / 80% no-repeat;
}
.nav { display: flex; justify-content: flex-end; gap: clamp(5px, 0.95vw, 16px); }
.nav a, .feed-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding-inline: 8px;
  min-height: 64px;
  color: var(--ink);
  font-weight: 650;
  white-space: nowrap;
  text-decoration: none;
}
.nav a { position: relative; }
.nav a[aria-current="page"]::after {
  content: "";
  position: absolute;
  inset: auto 5px 5px;
  height: 4px;
  background: var(--accent);
}
.nav a:hover, .feed-link:hover { color: var(--accent); text-decoration: underline; }
.header-actions { display: flex; align-items: center; gap: 12px; }
.theme-toggle {
  display: grid;
  place-items: center;
  width: 45px;
  height: 42px;
  padding: 0 0 0 10px;
  border: 0;
  border-left: 1px solid var(--line);
  background: transparent;
  color: var(--ink);
  cursor: pointer;
}
.theme-toggle:hover { color: var(--accent); }
.theme-toggle svg { width: 20px; height: 20px; }
.icon-sun { display: none; }
html[data-theme="dark"] .icon-sun { display: block; }
html[data-theme="dark"] .icon-moon { display: none; }
@media (prefers-color-scheme: dark) {
  html:not([data-theme="light"]) .icon-sun { display: block; }
  html:not([data-theme="light"]) .icon-moon { display: none; }
}

.hero { padding: clamp(30px, 4vw, 56px) 0 clamp(24px, 3.7vw, 48px); }
.hero-daily { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px 24px; }
.hero h1 {
  margin: 0;
  font: 700 clamp(34px, 5.1vw, 68px)/1.12 var(--serif);
  letter-spacing: -0.035em;
  overflow-wrap: anywhere;
}
.lede { margin: 12px 0 0; color: var(--muted); overflow-wrap: anywhere; }
.hero-links {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 0;
}
.hero-links a, .pager a, .day-nav a {
  display: inline-flex;
  align-items: center;
  min-height: 42px;
  padding: 6px 14px;
  border: 1px solid var(--rule);
  border-radius: 7px;
  color: var(--ink);
  text-decoration: none;
  font-size: 14px;
  font-weight: 650;
}
.hero-links a:hover, .pager a:hover, .day-nav a:hover { background: var(--accent-soft); }
.banner, .empty {
  margin: 0 0 20px;
  padding: 13px 16px;
  border: 1px solid var(--line);
  border-radius: 7px;
  color: var(--muted);
  background: var(--surface);
}
.banner { margin: 0; background: var(--warn-bg); border-color: var(--warn-border); color: var(--warn-ink); }
.hero-daily .banner { flex-basis: 100%; }
.lede + .banner { margin-top: 14px; }

.cards {
  --rank-width: clamp(46px, 7vw, 100px);
  --activity-width: clamp(128px, 17vw, 230px);
  --row-gap: clamp(10px, 1.1vw, 18px);
  margin: 0 0 38px;
  border-top: 1px solid var(--rule);
}
.ranking-head, .card {
  display: grid;
  grid-template-columns: var(--rank-width) minmax(0, 1fr) var(--activity-width);
  gap: var(--row-gap);
  align-items: start;
  border-bottom: 1px solid var(--line);
}
.ranking-head {
  padding: 11px 0;
  border-color: var(--rule);
  color: var(--muted);
  font-size: 14px;
  font-weight: 700;
}
.ranking-head span:last-child, .card-aside { text-align: right; }
.card {
  padding: 19px 0;
}
.card:not(:has(.card-aside)) .card-content { grid-column: 2 / -1; }
.card:focus-within { background: var(--surface); }
.rank, .delta {
  color: var(--accent);
  font: 700 clamp(26px, 3.4vw, 46px)/1.08 var(--serif);
  font-variant-numeric: lining-nums tabular-nums;
}
.rank { padding-top: 3px; }
.card-head { display: flex; align-items: center; gap: 7px; }
.avatar {
  flex: none;
  width: 24px;
  height: 24px;
  border: 1px solid var(--line);
  border-radius: 5px;
}
.repo {
  margin: 0;
  font: 700 clamp(21px, 2.65vw, 34px)/1.15 var(--serif);
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}
.repo a { color: var(--ink); text-decoration: none; }
.repo a:hover { color: var(--accent); text-decoration: underline; }
.desc {
  display: -webkit-box;
  margin: 5px 0 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}
.meta, .topics {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 13px;
  margin: 7px 0 0;
  color: var(--muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.lang { display: inline-flex; align-items: center; gap: 6px; }
.dot {
  width: 9px;
  height: 9px;
  flex: none;
  border-radius: 50%;
  background: hsl(var(--hue, 210) 49% 42%);
}
.tldr {
  margin: 9px 0 0;
  padding: 5px 10px;
  border-left: 2px solid var(--accent);
  background: var(--accent-soft);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.tldr-tag { margin-right: 8px; color: var(--accent); font-weight: 700; }
.topics { list-style: none; gap: 5px; padding: 0; }
.topic-details { margin-top: 4px; color: var(--muted); font-size: 13px; }
.topic-details summary { width: fit-content; padding-block: 4px; cursor: pointer; }
.topic-details summary:hover { color: var(--accent); }
.topic, .streak {
  padding: 1px 7px;
  border-radius: 4px;
  background: var(--badge);
}
.streak { background: var(--accent-soft); color: var(--accent); }
.card-aside { display: grid; justify-items: end; gap: 10px; min-width: 0; }
.delta {
  font-size: clamp(21px, 2.8vw, 38px);
  overflow-wrap: anywhere;
}
.delta-label {
  display: block;
  margin: 0 0 3px;
  color: var(--muted);
  font: 600 12px/1.25 var(--sans);
}
.discuss { color: var(--muted); font-size: 13px; white-space: nowrap; }
.discuss a { color: inherit; display: inline-block; padding-block: 3px; }

.month-group { margin: 0 0 22px; }
.month-group > summary { cursor: pointer; }
.month-group > summary:hover { background: var(--surface); }
.month-heading {
  margin: 0;
  padding: 10px 0;
  border-block: 1px solid var(--rule);
  color: var(--ink);
  font: 700 19px/1.4 var(--serif);
}
.archive-list { list-style: none; padding: 0; margin: 0; }
.archive-list li { border-bottom: 1px solid var(--line); }
.archive-list a {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px 16px;
  padding: 11px 4px;
  color: inherit;
  text-decoration: none;
  overflow-wrap: anywhere;
}
.archive-list a:hover { background: var(--surface); }
.archive-list a:hover .date { color: var(--accent); text-decoration: underline; }
.date { font-weight: 700; font-variant-numeric: tabular-nums; }
.count { color: var(--muted); font-size: 14px; text-align: right; }
.pager, .day-nav {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin: 20px 0;
}
.pager-slot { flex: 1; }
.pager-slot:last-child { text-align: right; }
.pager-status, .data-line { color: var(--muted); font-size: 13px; }
.data-line { margin: 0 0 28px; overflow-wrap: anywhere; }
.site-footer {
  margin-top: 36px;
  padding: 16px 0 26px;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-size: 13px;
}

.board-group { display: grid; grid-template-columns: minmax(120px, 1fr) 3fr; gap: 10px; padding: 12px 0; border-bottom: 1px solid var(--line); }
.board-group h3 { align-self: center; margin: 0; font: 700 20px/1.25 var(--serif); overflow-wrap: anywhere; }
.board-group ul { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
.board-group a, .board-tabs a {
  display: block;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--surface);
  color: var(--ink);
  text-decoration: none;
}
.board-group a { min-width: 100px; }
.board-group small { display: block; color: var(--muted); font-size: 12px; }
.board-group a:hover, .board-tabs a:hover, .board-tabs a[aria-current="page"] { border-color: var(--accent); background: var(--accent-soft); }
.board-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.board-tabs a { font-weight: 650; }
.board-kicker { margin: 0 0 8px; color: var(--muted); }
.board-insight { margin-bottom: 24px; padding: clamp(12px, 2vw, 22px); border: 1px solid var(--line); border-radius: 7px; background: var(--surface); }
.board-insight h2 { margin: 0; font: 700 24px/1.2 var(--serif); }
.board-insight p { margin: 8px 0; color: var(--muted); }
.board-metrics { display: flex; flex-wrap: wrap; gap: 8px 14px; margin: 14px 0; }
.board-metrics div { flex: 1 1 130px; padding: 8px 10px; border-radius: 5px; background: var(--accent-soft); }
.board-metrics dt { color: var(--muted); font-size: 13px; }
.board-metrics dd { margin: 2px 0 0; font: 700 22px/1.2 var(--serif); color: var(--accent); font-variant-numeric: tabular-nums; }
.board-method summary { padding: 5px 0; color: var(--accent); cursor: pointer; }
.board-method ul { overflow-wrap: anywhere; }
.board-timeline { display: grid; grid-template-columns: repeat(auto-fit, minmax(105px, 1fr)); gap: 6px; margin: 12px 0 0; padding: 0; list-style: none; }
.board-timeline li { padding: 5px 7px; border: 1px solid var(--line); border-radius: 4px; color: var(--muted); font-size: 12px; }
.board-timeline time { display: block; font-variant-numeric: tabular-nums; }

@media (max-width: 900px) {
  html { scroll-padding-top: 130px; }
  .header-inner { grid-template-columns: 1fr auto; column-gap: 8px; }
  .header-actions { grid-column: 2; grid-row: 1; gap: 3px; }
  .nav {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-content: space-between;
    border-top: 1px solid var(--line);
    gap: 0;
  }
  .nav a, .feed-link { min-height: 44px; font-size: 14px; }
  .nav a[aria-current="page"]::after { inset: auto 5px 0; height: 3px; }
}
@media (max-width: 560px) {
  .hero-daily { gap: 15px; }
  .cards { --rank-width: 31px; --row-gap: 8px; }
  .ranking-head, .card { grid-template-columns: var(--rank-width) minmax(0, 1fr); }
  .ranking-head span:last-child { display: none; }
  .card { padding: 15px 0; }
  .rank { font-size: 24px; padding-top: 1px; }
  .card-aside {
    grid-column: 2;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px 14px;
    text-align: left;
  }
  .delta-label { display: inline; margin: 0 4px 0 0; }
  html { scroll-padding-top: 160px; }
  .nav { flex-wrap: wrap; justify-content: flex-start; }
  .nav a { padding-inline: 5px; }
  .board-group { grid-template-columns: 1fr; }
  .board-group a { min-width: 80px; }
  .pager a { padding-inline: 9px; }
}
`;
