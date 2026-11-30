/* Literary Analysis: symbols, imagery, devices, technique, context and critical interpretations.
   Each claim carries a badge saying whether it rests on the text, on context, or on interpretation. */
(function () {
  const LS = window.LitScope, h = LS.h;

  LS.registerView("analysis", {
    title: "Literary Analysis",
    render(host, w, selId) {
      const secs = (w.analysis && w.analysis.sections) || [];
      host.append(h("header", { class: "view-head" },
        h("div", { class: "eyebrow" }, "Literary analysis"),
        h("h1", null, "How the work makes meaning"),
        h("p", { class: "lede" }, "Every entry is marked: textual evidence you can check in the cited lines, historical context from outside the work, or an interpretation you should weigh and argue with.")));
      if (!secs.length) { host.append(LS.empty("No analysis authored yet", "Add analysis sections to this work's package.")); return {}; }
      const state = { tab: secs.some((s) => s.id === selId) ? selId : LS.store.get("analysis.tab", secs[0].id), filter: "all" };

      const tabBar = h("div", { class: "tabs", role: "tablist" });
      const filterSeg = h("div", { class: "seg", role: "group", "aria-label": "Filter by basis" },
        [["all", "All"], ["text", "Textual"], ["context", "Context"], ["interpretation", "Interpretation"]].map(([k, l]) => h("button", { "aria-pressed": String(k === "all"), dataset: { k }, onclick: () => { state.filter = k; draw(); } }, l)));
      const body = h("div", { class: "stack" });
      host.append(tabBar, h("div", { class: "row", style: { justifyContent: "space-between" } }, h("p", { class: "small muted", id: "an-intro" }), filterSeg), body);

      function drawTabs() {
        LS.clear(tabBar);
        secs.forEach((s) => tabBar.append(h("button", { role: "tab", "aria-selected": String(s.id === state.tab), onclick: () => { state.tab = s.id; LS.store.set("analysis.tab", s.id); history.replaceState(null, "", LS.link("analysis", s.id)); drawTabs(); draw(); } }, s.title + " (" + s.items.length + ")")));
      }
      function draw() {
        const s = secs.find((x) => x.id === state.tab) || secs[0];
        document.getElementById("an-intro").textContent = s.intro || "";
        filterSeg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === state.filter)));
        LS.clear(body);
        const items = s.items.filter((it) => state.filter === "all" || (it.basis || "interpretation") === state.filter);
        if (!items.length) body.append(h("p", { class: "muted" }, "No entries of this kind in this section."));
        const wrap = h("div");
        items.forEach((it, i) => {
          const refs = (it.refs || []).map((id) => LS.idx(w).quotes[id]).filter(Boolean);
          wrap.append(h("details", { class: "exp", open: i < 2 },
            h("summary", null, h("span", { class: "sum-title" }, it.name), h("span", { class: "row", style: { marginLeft: "auto", marginRight: "10px" } }, LS.basisBadge(it.basis || "interpretation"))),
            h("div", { class: "exp-body" },
              it.critic ? h("div", { class: "small" }, h("strong", null, it.critic), it.work ? h("span", { class: "muted" }, " · " + it.work) : null) : null,
              h("p", { class: "prose", style: { fontSize: "16px" } }, LS.rich(it.body)),
              refs.length ? h("div", { class: "stack-sm" }, h("span", { class: "small muted" }, "Evidence in the text"), h("div", null, refs.map((q) => LS.quoteCard(w, q, { compact: true, bare: true })))) : null)));
        });
        body.append(wrap);
        if (s.id === "criticism") body.append(h("p", { class: "note warn small" }, "Critic summaries are paraphrases for orientation. Never put words in quotation marks and attribute them to a critic unless you have read them in the original."));
      }
      if (w.glossary && w.glossary.length) {
        host.append(h("details", { class: "exp" }, h("summary", null, h("span", { class: "sum-title" }, "Glossary of terms (" + w.glossary.length + ")")),
          h("div", { class: "exp-body" }, h("dl", { class: "kv" }, w.glossary.map((g) => [h("dt", null, h("strong", null, g.term)), h("dd", null, g.def)])))));
      }
      drawTabs(); draw();
      return { update(id) { if (secs.some((s) => s.id === id)) { state.tab = id; drawTabs(); draw(); } } };
    },
  });
})();
