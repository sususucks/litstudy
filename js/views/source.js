/* Source Text reader: the full text with speakers, sections and search. Deep links:
   #text--<sourceId>-<paraId> jumps to a paragraph; #text--unit-<unitId> opens one section. */
(function () {
  const LS = window.LitScope, h = LS.h;

  LS.registerView("text", {
    title: "Source Text",
    render(host, w, selId) {
      const ix = LS.idx(w);
      const srcs = ix.sources;
      host.append(h("header", { class: "view-head" },
        h("div", { class: "eyebrow" }, "Source text"),
        h("h1", null, "Read the text"),
        h("p", { class: "lede" }, "The text that quotations are checked against and that the tutor answers from.")));
      if (!srcs.length) {
        host.append(LS.empty("No source text loaded", "Upload a plain-text copy of the work (for example a public-domain edition) to read it here, verify quotations and ground the tutor.",
          h("a", { class: "btn primary", href: LS.link("library") }, "Upload a source text")));
        return {};
      }
      const units = (w.structure && w.structure.units) || [];
      const state = { src: srcs[0].id, unit: "", q: "", speaker: "" };
      if (selId && selId.startsWith("unit-")) state.unit = selId.slice(5);
      else if (selId) { const m = srcs.find((s) => selId.startsWith(s.id + "-")); if (m) state.src = m.id; }

      const srcSel = h("select", { class: "field", id: "src-pick", onchange: (e) => { state.src = e.target.value; draw(); } }, srcs.map((s) => h("option", { value: s.id }, s.title)));
      const unitSel = h("select", { class: "field", id: "src-unit", onchange: (e) => { state.unit = e.target.value; draw(); } }, h("option", { value: "" }, "Whole text"), units.map((u) => h("option", { value: u.id, selected: u.id === state.unit }, u.label + (u.span ? " (" + LS.locate(w, u.span) + ")" : ""))));
      const search = h("input", { type: "search", id: "src-q", placeholder: "Find words in the text", style: { flex: "1 1 200px" }, oninput: debounce((e) => { state.q = e.target.value; draw(); }, 180) });
      const speakers = [...new Set(srcs.flatMap((s) => s.paragraphs.map((p) => p.speaker)).filter(Boolean))];
      const spkSel = speakers.length ? h("select", { class: "field", id: "src-spk", onchange: (e) => { state.speaker = e.target.value; draw(); } }, h("option", { value: "" }, "All speakers"), speakers.map((s) => h("option", { value: s }, s))) : null;
      host.append(h("div", { class: "row" },
        srcs.length > 1 ? [h("label", { class: "sr-only", for: "src-pick" }, "Source"), srcSel] : null,
        h("label", { class: "sr-only", for: "src-unit" }, "Section"), unitSel,
        spkSel ? [h("label", { class: "sr-only", for: "src-spk" }, "Speaker"), spkSel] : null,
        h("label", { class: "sr-only", for: "src-q" }, "Search text"), search));
      const info = h("div", { class: "small muted stack-sm" });
      const reader = h("div", { class: "reader" });
      host.append(info, h("div", { class: "panel" }, reader));

      function draw() {
        const s = srcs.find((x) => x.id === state.src) || srcs[0];
        LS.clear(info).append(
          h("div", null, h("strong", null, s.title), s.license ? " · " + s.license : "", s.transcription ? " · Transcription: " + s.transcription : ""),
          (s.notes || []).map((n) => h("div", null, "• " + n)));
        LS.clear(reader);
        const q = state.q.trim();
        const qn = LS.text.bare(q);
        let lastUnit = null, shown = 0;
        for (const p of s.paragraphs) {
          if (state.unit && p.unit !== state.unit) continue;
          if (state.speaker && p.speaker !== state.speaker) continue;
          if (qn && !LS.text.bare(p.text).includes(qn) && !q.split(/\s+/).every((t) => LS.text.bare(p.text).includes(LS.text.bare(t)))) continue;
          if (p.unit && p.unit !== lastUnit) { lastUnit = p.unit; reader.append(h("h2", { class: "unit-head" }, h("a", { href: LS.link("scenes", p.unit), style: { color: "inherit", textDecoration: "none" } }, LS.unitLabel(w, p.unit)))); }
          const id = s.id + "-" + p.id;
          reader.append(h("div", { class: "para" + (p.kind === "stage" ? " stage" : ""), id: "para-" + id },
            h("span", { class: "ln", title: p.approxLine ? "Approximate " + ((w.locator && w.locator.name) || "line") + " (estimated)" : "" }, p.approxLine ? "≈" + p.approxLine : ""),
            h("div", { class: "body" },
              p.speaker ? h("span", { class: "spk" }, p.speaker, p.lyric ? h("span", { class: "lyr" }, p.lyric) : null) : null,
              LS.text.highlight(p.text, q))));
          shown++;
        }
        if (!shown) reader.append(h("p", { class: "muted" }, "Nothing matches. Clear the search or choose the whole text."));
        else if (q) info.append(h("div", null, shown + " passages contain your search."));
      }
      function jump(id) {
        const el = document.getElementById("para-" + id);
        if (el) { reader.querySelectorAll(".hit").forEach((x) => x.classList.remove("hit")); el.classList.add("hit"); el.scrollIntoView({ block: "center" }); }
      }
      draw();
      if (selId && !selId.startsWith("unit-")) setTimeout(() => jump(selId), 30);
      return { update(id) {
        if (!id) return;
        if (id.startsWith("unit-")) { state.unit = id.slice(5); unitSel.value = state.unit; draw(); window.scrollTo(0, 0); return; }
        if (!document.getElementById("para-" + id)) { state.unit = ""; state.q = ""; state.speaker = ""; unitSel.value = ""; search.value = ""; if (spkSel) spkSel.value = ""; draw(); }
        jump(id);
      } };
    },
  });
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
})();
