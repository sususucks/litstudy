/* Quotation Library. Every quotation shows whether it was found word for word in the loaded source text. */
(function () {
  const LS = window.LitScope, h = LS.h;

  LS.savedQuotes = {
    get: (w) => new Set(LS.store.get("saved." + w.id, [])),
    toggle(w, id) { const s = this.get(w); s.has(id) ? s.delete(id) : s.add(id); LS.store.set("saved." + w.id, [...s]); return s.has(id); },
  };

  /** Shared quotation card. opts: {compact, bare} */
  LS.quoteCard = function (w, q, opts) {
    opts = opts || {};
    const ix = LS.idx(w);
    const sp = ix.characters[q.speaker];
    const u = ix.units[q.unit];
    const saved = LS.savedQuotes.get(w).has(q.id);
    const saveBtn = h("button", { class: "btn ghost sm", "aria-pressed": String(saved), onclick: (e) => { const on = LS.savedQuotes.toggle(w, q.id); e.currentTarget.setAttribute("aria-pressed", String(on)); e.currentTarget.textContent = on ? "★ In my flashcards" : "☆ Add to flashcards"; } }, saved ? "★ In my flashcards" : "☆ Add to flashcards");
    return h("article", { class: "quote", id: "quote-" + q.id },
      h("blockquote", null, q.text),
      h("div", { class: "q-meta" },
        sp ? h("a", { href: LS.link("characters", sp.id) }, h("strong", null, sp.name)) : (q.speaker ? h("strong", null, q.speaker) : null),
        q.ref ? h("span", { class: "ref" }, LS.locate(w, q.ref)) : null,
        u ? h("a", { href: LS.link("scenes", u.id), class: "small" }, u.label) : null,
        LS.verifiedBadge(q),
        opts.bare ? null : saveBtn),
      opts.bare ? null : (q.context || q.significance) ? h("div", { class: "small", style: { display: "grid", gap: "4px", color: "var(--ink-2)" } },
        q.context ? h("div", null, h("span", { class: "muted" }, "Context: "), q.context) : null,
        q.significance ? h("div", null, h("span", { class: "muted" }, "Significance: "), q.significance) : null) : null,
      opts.compact || opts.bare ? null : LS.chips(w, "theme", q.themes));
  };

  LS.registerView("quotes", {
    title: "Quotations",
    render(host, w, selId) {
      const quotes = w.quotes || [];
      const ix = LS.idx(w);
      const verified = quotes.filter((q) => q._check && q._check.ok).length;
      host.append(h("header", { class: "view-head" },
        h("div", { class: "eyebrow" }, "Quotation library"),
        h("h1", null, "Words to remember"),
        h("p", { class: "lede" }, quotes.length + " quotations. " + (ix.sources.length ? verified + " found word for word in " + ix.sources.map((s) => s.title).join(", ") + "." : "No source text is loaded, so these cannot be checked yet.")),
        w.refNote ? h("p", { class: "small muted" }, w.refNote) : null));
      if (!quotes.length) { host.append(LS.empty("No quotations yet", "Quotations must come from the text itself. Add them to the work package with their references; the library checks each one against the source text.")); return {}; }

      const state = { q: "", speaker: "", theme: "", unit: "", saved: false };
      const speakers = [...new Set(quotes.map((q) => q.speaker))].filter(Boolean);
      const search = h("input", { type: "search", id: "q-search", placeholder: "Search words, context or significance", style: { flex: "1 1 240px" }, oninput: (e) => { state.q = e.target.value; draw(); } });
      const sel = (id, label, opts, key) => [h("label", { class: "sr-only", for: id }, label), h("select", { class: "field", id, onchange: (e) => { state[key] = e.target.value; draw(); } }, h("option", { value: "" }, label), opts)];
      host.append(h("div", { class: "row" }, h("label", { class: "sr-only", for: "q-search" }, "Search quotations"), search,
        sel("q-speaker", "All speakers", speakers.map((s) => h("option", { value: s }, (ix.characters[s] || {}).name || s)), "speaker"),
        sel("q-theme", "All themes", (w.themes || []).map((t) => h("option", { value: t.id }, t.name)), "theme"),
        sel("q-unit", "All sections", ((w.structure && w.structure.units) || []).map((u) => h("option", { value: u.id }, u.label)), "unit"),
        h("label", { class: "row small", style: { gap: "6px" } }, h("input", { type: "checkbox", id: "q-saved", onchange: (e) => { state.saved = e.target.checked; draw(); } }), "Only my flashcards")));
      const count = h("p", { class: "small muted" });
      const list = h("div", { class: "panel" });
      host.append(count, list);

      function draw() {
        const t = LS.text.norm(state.q);
        const saved = LS.savedQuotes.get(w);
        const rows = quotes.filter((q) =>
          (!state.speaker || q.speaker === state.speaker) &&
          (!state.theme || (q.themes || []).includes(state.theme)) &&
          (!state.unit || q.unit === state.unit) &&
          (!state.saved || saved.has(q.id)) &&
          (!t || LS.text.norm(q.text + " " + q.context + " " + q.significance).includes(t)));
        count.textContent = rows.length === quotes.length ? "Showing all " + rows.length + " in text order." : "Showing " + rows.length + " of " + quotes.length + ".";
        LS.clear(list);
        if (!rows.length) list.append(h("p", { class: "muted" }, "No quotations match. Try fewer filters."));
        rows.forEach((q) => list.append(LS.quoteCard(w, q)));
      }
      function focus(id) {
        const el = document.getElementById("quote-" + id);
        if (el) { el.scrollIntoView({ block: "center" }); el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); }
      }
      draw();
      if (selId) setTimeout(() => focus(selId), 30);
      return { update(id) { if (id) focus(id); } };
    },
  });
})();
