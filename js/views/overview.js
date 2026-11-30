/* Work Overview: introduction, context, author, genre, synopsis, significance. */
(function () {
  const LS = window.LitScope, h = LS.h;

  LS.registerView("overview", {
    title: "Overview",
    render(host, w) {
      const ov = w.overview || {};
      const units = (w.structure && w.structure.units) || [];
      const ext = (w.structure && w.structure.extent) || null;

      host.append(
        h("header", { class: "hero" },
          h("div", null,
            h("div", { class: "eyebrow" }, [w.genreLabel || w.genre, w.date].filter(Boolean).join(" · ")),
            h("h1", null, w.title),
            w.originalTitle ? h("div", { class: "orig", lang: "grc" }, w.originalTitle) : null,
            w.author ? h("div", { class: "byline" }, w.author.name + (w.author.dates ? " (" + w.author.dates + ")" : "")) : null),
          ov.facts ? h("dl", { class: "facts" }, ov.facts.map(([k, v]) => [h("dt", null, k), h("dd", null, v)])) : null)
      );

      if (units.length) {
        const total = ext ? ext[1] - ext[0] + 1 : units.length;
        host.append(h("section", { class: "stack-sm" },
          h("div", { class: "panel-head" }, h("h3", { class: "sub" }, "Shape of the " + (w.genre === "play" ? "play" : "work")),
            ext ? h("span", { class: "ref" }, "Block width is proportional to length in " + ((w.locator && w.locator.name) || "unit") + "s") : null),
          h("div", { class: "structure-strip", role: "list" }, units.map((u) => {
            const span = u.span ? u.span[1] - u.span[0] + 1 : 1;
            return h("a", { role: "listitem", href: LS.link("scenes", u.id), class: "t-" + (u.type || "episode"), style: { flex: String(ext ? span / total : 1) }, title: u.label + (u.span ? " · " + LS.locate(w, u.span) : "") + (u.title ? " · " + u.title : "") }, short(u.label));
          })),
          h("div", { class: "legend small" },
            h("span", null, h("span", { class: "sw", style: { borderColor: "var(--rule-strong)", background: "var(--surface-2)", borderRadius: "2px" } }), " Spoken episodes"),
            h("span", null, h("span", { class: "sw", style: { borderColor: "var(--accent)", background: "var(--accent-soft)", borderRadius: "2px" } }), " Choral odes"),
            h("span", null, h("span", { class: "sw", style: { borderColor: "var(--slate)", background: "var(--slate-soft)", borderRadius: "2px" } }), " Opening and closing scenes"))));
      }

      if (ov.intro) host.append(LS.section("Introduction", h("div", { class: "prose" }, LS.paras(ov.intro))));

      if (ov.context && ov.context.length) host.append(LS.section("Historical context",
        h("div", { class: "row" }, LS.basisBadge("context"), h("span", { class: "small muted" }, "Background from outside the text. Useful for essays, but cite it as context, not as evidence from the play.")),
        h("div", { class: "grid-2" }, ov.context.map((c) => h("article", { class: "ctx-card" }, h("h3", null, c.heading), h("p", null, LS.rich(c.body)))))));

      const authorBlock = w.author ? h("div", { class: "stack" }, h("h3", { class: "sub" }, "The author"), h("div", { class: "prose" }, LS.paras(w.author.bio))) : null;
      const moveBlock = w.movement ? h("div", { class: "stack" }, h("h3", { class: "sub" }, "Genre and literary tradition: " + (w.movement.label || "")), h("div", { class: "prose" }, LS.paras(w.movement.body))) : null;
      if (authorBlock || moveBlock) host.append(LS.section("Author, genre and tradition", h("div", { class: "grid-2" }, authorBlock, moveBlock)));

      if (ov.synopsis && ov.synopsis.length) {
        const first = ov.synopsis.slice(0, 2), rest = ov.synopsis.slice(2);
        const more = h("div", { class: "prose", hidden: true }, LS.paras(rest));
        const btn = h("button", { class: "btn", "aria-expanded": "false", onclick: () => { more.hidden = !more.hidden; btn.setAttribute("aria-expanded", String(!more.hidden)); btn.textContent = more.hidden ? "Read the complete synopsis" : "Show less"; } }, "Read the complete synopsis");
        host.append(LS.section("Synopsis",
          h("div", { class: "row" }, LS.basisBadge("text"), h("span", { class: "small muted" }, "A plain account of what happens. Each section's detail is in " + ((w.structure && w.structure.navLabel) || "Sections") + ".")),
          h("div", { class: "prose" }, LS.paras(first)), more, rest.length ? h("div", null, btn) : null));
      }

      if (ov.significance && ov.significance.length) host.append(LS.section("Literary significance",
        h("div", { class: "grid-2" }, ov.significance.map((s) => h("article", { class: "ctx-card" }, h("h3", null, s.heading), h("p", null, LS.rich(s.body)))))));

      const srcs = LS.idx(w).sources;
      host.append(h("section", { class: "note info small" },
        h("strong", null, "Sources. "),
        srcs.length ? srcs.map((s) => s.title + (s.license ? " (" + s.license + ")" : "") + ". ").join("") : "No source text is loaded for this work yet. ",
        w.refNote ? w.refNote : ""));
    },
  });

  function short(label) {
    return label.replace("First ", "1 ").replace("Second ", "2 ").replace("Third ", "3 ").replace("Fourth ", "4 ").replace("Fifth ", "5 ")
      .replace("Episode", "Ep.").replace("Stasimon", "St.").replace(/\s*\(.*\)/, "");
  }
})();
