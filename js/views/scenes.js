/* Chapter / Scene / Stanza explorer. The work's structure decides the labels: a play lists
   episodes and odes, a novel chapters, a poem stanzas or sections. */
(function () {
  const LS = window.LitScope, h = LS.h;

  LS.registerView("scenes", {
    title: "Sections",
    render(host, w, selId) {
      const st = w.structure || {};
      const units = st.units || [];
      const navLabel = st.navLabel || "Sections";
      host.append(h("header", { class: "view-head" },
        h("div", { class: "eyebrow" }, navLabel),
        h("h1", null, w.genre === "play" ? "Scene by scene" : w.genre === "poem" ? "Section by section" : "Chapter by chapter"),
        h("p", { class: "lede" }, (st.scheme ? st.scheme + ". " : "") + "Each section has a summary of what happens, an explanation, the literary devices at work, and why it matters.")));
      if (!units.length) { host.append(LS.empty("No sections yet", "Upload a source text or add structure units to this work's package.")); return {}; }
      const ix = LS.idx(w);
      const ext = st.extent;
      const maxSpan = Math.max(...units.map((u) => (u.span ? u.span[1] - u.span[0] + 1 : 1)));
      const state = { sel: ix.units[selId] ? selId : LS.store.get("unit.sel." + w.id, units[0].id) };

      const list = h("nav", { class: "unit-list", "aria-label": navLabel });
      const detail = h("article", { class: "panel", "aria-live": "polite" });
      host.append(h("div", { class: "split", style: { gridTemplateColumns: "minmax(0, .8fr) minmax(0, 1.6fr)" } }, h("div", { class: "sticky-detail" }, list), detail));

      units.forEach((u) => {
        const len = u.span ? u.span[1] - u.span[0] + 1 : 1;
        list.append(h("button", { class: "unit-item t-" + (u.type || "section"), dataset: { id: u.id }, onclick: () => select(u.id) },
          h("span", { class: "u-label" }, u.label),
          h("span", { class: "ref" }, u.span ? LS.locate(w, u.span) : ""),
          u.title ? h("span", { class: "u-title" }, u.title) : null,
          u.span ? h("span", { class: "u-bar", "aria-hidden": "true" }, h("span", { style: { width: (100 * len / maxSpan).toFixed(1) + "%" } })) : null));
      });

      function select(id) {
        state.sel = id; LS.store.set("unit.sel." + w.id, id);
        history.replaceState(null, "", LS.link("scenes", id));
        list.querySelectorAll(".unit-item").forEach((b) => b.setAttribute("aria-current", String(b.dataset.id === id)));
        draw();
      }

      function draw() {
        const u = ix.units[state.sel];
        const i = units.indexOf(u);
        LS.clear(detail);
        const typeHelp = (st.unitTypes || {})[u.type];
        const qs = (u.quotes || []).map((id) => ix.quotes[id]).filter(Boolean);
        const evs = (w.events || []).filter((e) => e.unit === u.id);
        const paras = [];
        for (const s of ix.sources) for (const p of s.paragraphs) if (p.unit === u.id) paras.push(p);
        const words = paras.reduce((n, p) => n + p.text.split(/\s+/).length, 0);
        detail.append(h("div", { class: "stack" },
          h("div", { class: "row", style: { justifyContent: "space-between" } },
            h("div", { class: "eyebrow" }, [u.label, u.span ? LS.locate(w, u.span) : null, words ? words.toLocaleString() + " words in the source text" : null].filter(Boolean).join(" · ")),
            h("div", { class: "row" },
              h("button", { class: "btn sm", disabled: i <= 0, onclick: () => select(units[i - 1].id) }, "← Previous"),
              h("button", { class: "btn sm", disabled: i >= units.length - 1, onclick: () => select(units[i + 1].id) }, "Next →"))),
          h("h2", { class: "section-title", style: { fontSize: "34px" } }, u.title || u.label),
          typeHelp ? h("p", { class: "note small" }, h("strong", null, u.label.replace(/\s*\(.*\)/, "") + ": "), typeHelp) : null,
          (u.characters || []).length ? h("div", { class: "row small" }, h("span", { class: "muted" }, w.genre === "play" ? "On stage:" : "Characters:"), LS.chips(w, "character", u.characters)) : null,
          u.summary ? block("Summary", "text", h("div", { class: "prose" }, LS.paras(u.summary))) : null,
          u.explanation ? block("Explanation", "interpretation", h("div", { class: "prose" }, LS.paras(u.explanation))) : null,
          (u.devices || []).length ? block("Literary devices", null, h("dl", null, u.devices.map((d) => h("div", { class: "device" }, h("dt", null, d.name), h("dd", null, LS.rich(d.note)))))) : null,
          u.significance ? block("Significance", "interpretation", h("div", { class: "prose" }, LS.paras(u.significance))) : null,
          evs.length ? block("Events in this section", null, LS.chips(w, "event", evs.map((e) => e.id))) : null,
          qs.length ? h("details", { class: "exp", open: true }, h("summary", null, h("span", { class: "sum-title" }, "Quotations from this section (" + qs.length + ")")), h("div", { class: "exp-body" }, qs.map((q) => LS.quoteCard(w, q, { compact: true })))) : null,
          !u.summary && paras.length ? block("Opening of the section", "text", h("div", { class: "prose" }, paras.slice(0, 3).map((p) => h("p", null, LS.text.trim(p.text, 600))))) : null,
          !u.summary ? h("p", { class: "note small" }, "No study notes have been written for this section yet. The source text is available to read, search and ask the tutor about.") : null,
          paras.length ? h("div", { class: "row" }, h("a", { class: "btn primary", href: LS.link("text", "unit-" + u.id) }, "Read this section in the source text")) : null));
        if (window.innerWidth < 1080) detail.scrollIntoView({ block: "start", behavior: "smooth" });
      }
      function block(title, basis, content) {
        return h("section", { class: "stack-sm" }, h("div", { class: "row" }, h("h3", { class: "sub" }, title), basis ? LS.basisBadge(basis) : null), content);
      }

      select(state.sel);
      return { update(id) { if (ix.units[id]) select(id); } };
    },
  });
})();
