export const RANK_SEARCH = `<div class="rank-search" hidden>
  <label for="rank-query">榜内搜索</label>
  <input id="rank-query" type="search" placeholder="仓库名、简介、语言…" autocomplete="off" aria-controls="rank-results">
  <output for="rank-query" aria-live="polite"></output>
</div>`;

/** 只筛当前页渲染出来的仓库，不改变榜单权威排序、不访问外部 API。 */
export const RANK_SEARCH_SCRIPT = `<script>
  (() => {
    const controls = document.querySelector(".rank-search");
    const results = document.getElementById("rank-results");
    if (!controls || !results) return;
    const input = controls.querySelector("input");
    const status = controls.querySelector("output");
    const rows = [...results.querySelectorAll(".card")].map((row) => ({
      row,
      text: [...row.querySelectorAll(".repo, .desc, .lang, .topic")].map((node) => node.textContent).join(" ").toLowerCase(),
    }));
    if (!rows.length) return;
    controls.hidden = false;
    const english = document.documentElement.lang === "en";
    const update = () => {
      const words = input.value.trim().toLowerCase().split(/\\s+/).filter(Boolean);
      let matches = 0;
      for (const { row, text } of rows) {
        row.hidden = !words.every((word) => text.includes(word));
        if (!row.hidden) matches += 1;
      }
      status.textContent = !words.length ? ""
        : english ? (matches ? matches + (matches === 1 ? " matching repository" : " matching repositories") : "No matching repositories")
        : (matches ? matches + " 个匹配仓库" : "没有匹配的仓库");
    };
    input.addEventListener("input", update);
    update();
  })();
</script>`;
