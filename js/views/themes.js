/* Theme Explorer: a network of themes and the characters who carry them, with each theme's
   development traced section by section. */
(function () {
  const LS = window.LitScope, h = LS.h;

  LS.registerView("themes", {
    title: "Themes",
    render(host, w, selId) {
      const themes = w.themes || [];
      host.append(h("header", { class: "view-head" },
        h("div", { class: "eyebrow" }, "Theme explorer"),
        h("h1", null, "Ideas in motion"),
        h("p", { class: "lede" }, "Large nodes are themes; small nodes are the characters through whom they are argued. Dashed lines join themes that feed each other. Select a theme to trace how it develops across the work.")));
      if (!themes.length) { host.append(LS.empty("No themes authored yet", "Add themes to this work's package to see the network.")); return {}; }
      const ix = LS.idx(w);
      const groups = w.characterGroups || {};
      const state = { sel: ix.themes[selId] ? selId : LS.store.get("theme.sel." + w.id, themes[0].id), unit: null };

      const usedChars = [...new Set(themes.flatMap((t) => t.characters || []))].filter((id) => ix.characters[id]);
      const nodes = [
        ...themes.map((t) => ({ id: "t:" + t.id, label: t.short || t.name, r: 20, color: "var(--accent)", cls: "theme", gravity: 2.2 })),
        ...usedChars.map((id) => { const c = ix.characters[id]; return { id: "c:" + id, label: c.name.replace("Chorus of Theban Elders", "Chorus").replace(/ \(.*\)/, ""), r: 7, color: (groups[c.group] || {}).color || "var(--muted)", cls: "minor", gravity: 0.6 }; }),
      ];
      const links = [];
      for (const t of themes) {
        for (const c of t.characters || []) if (ix.characters[c]) links.push({ source: "t:" + t.id, target: "c:" + c, color: "var(--rule-strong)", distance: 70, strength: 0.6, title: t.name + " · " + ix.characters[c].name });
        for (const r of t.related || []) if (t.id < r && ix.themes[r]) links.push({ source: "t:" + t.id, target: "t:" + r, color: "var(--accent)", dashed: true, distance: 170, strength: 0.4, title: t.name + " ↔ " + ix.themes[r].name });
      }
      const detail = h("div", { class: "panel sticky-detail", "aria-live": "polite" });
      const themeList = h("div", { class: "chips" }, themes.map((t) => h("button", { class: "chip theme", dataset: { id: t.id }, onclick: () => select(t.id) }, t.name)));
      const graphWrap = h("div", { class: "graph-wrap" });
      host.append(h("div", { class: "split" }, h("div", { class: "stack" }, graphWrap, themeList), detail));
      let graph = null;
      function buildGraph() {
        if (graph) graph.destroy();
        const gw = Math.max(340, Math.min(900, graphWrap.clientWidth || 760));
        const gh = Math.round(gw < 600 ? gw * 1.15 : gw * 0.74);
        // Themes sit on a ring; characters settle inside, pulled toward the themes they carry.
        const tn = nodes.filter((n) => n.id.startsWith("t:"));
        tn.forEach((n, i) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / tn.length; n.x = gw / 2 + Math.cos(a) * (gw / 2 - 80); n.y = gh / 2 + Math.sin(a) * (gh / 2 - 50); n.pinned = true; });
        nodes.filter((n) => n.id.startsWith("c:")).forEach((n, i) => { n.x = gw / 2 + (i % 4) * 12 - 18; n.y = gh / 2 + Math.floor(i / 4) * 12 - 12; });
        graph = LS.ForceGraph({ nodes, links, width: gw, height: gh, label: "Theme network", selected: "t:" + state.sel, physics: { charge: 900, linkDist: 40, linkK: 0.03, center: 0.002 },
          onSelect: (id) => { if (id.startsWith("t:")) select(id.slice(2)); else showCharacter(id.slice(2)); } });
        LS.clear(graphWrap).append(graph.el, h("div", { class: "graph-hint" }, "Drag to rearrange · select a theme or a character"));
        graph.select("t:" + state.sel);
      }
      buildGraph();
      let lastW = graphWrap.clientWidth, rt = null;
      const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { if (Math.abs(graphWrap.clientWidth - lastW) > 60) { lastW = graphWrap.clientWidth; buildGraph(); } }, 200); };
      window.addEventListener("resize", onResize);

      function select(id) {
        state.sel = id; state.unit = null; LS.store.set("theme.sel." + w.id, id);
        history.replaceState(null, "", LS.link("themes", id));
        graph.select("t:" + id);
        themeList.querySelectorAll("button").forEach((b) => (b.style.outline = b.dataset.id === id ? "2px solid var(--accent)" : ""));
        draw();
      }

      function showCharacter(cid) {
        const c = ix.characters[cid];
        graph.select("c:" + cid);
        LS.clear(detail);
        const ts = themes.filter((t) => (t.characters || []).includes(cid));
        detail.append(h("div", { class: "stack" },
          h("div", { class: "eyebrow" }, "Character"),
          h("h2", { class: "section-title" }, c.name),
          h("p", { class: "muted small" }, c.role),
          h("h3", { class: "sub" }, "Themes argued through " + c.name.split(" ")[0]),
          h("div", { class: "stack-sm" }, ts.map((t) => h("button", { class: "btn", style: { justifyContent: "flex-start" }, onclick: () => select(t.id) }, t.name))),
          h("a", { class: "btn ghost", href: LS.link("characters", cid) }, "Open full profile →")));
      }

      function draw() {
        const t = ix.themes[state.sel];
        LS.clear(detail);
        if (!t) return;
        const units = (w.structure && w.structure.units) || [];
        const dev = Object.fromEntries((t.development || []).map((d) => [d.unit, d]));
        const noteBox = h("div", { class: "note", style: { minHeight: "48px" } });
        const strip = h("div", { class: "devstrip", style: { gridTemplateColumns: `repeat(${units.length}, minmax(0, 1fr))` }, role: "group", "aria-label": "Development across sections" },
          units.map((u) => {
            const d = dev[u.id];
            return h("button", { class: "w" + (d ? d.weight : 0), "aria-pressed": "false", title: u.label + (d ? ": " + d.note : ": not prominent"), onclick: (e) => {
              strip.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", "false"));
              e.currentTarget.setAttribute("aria-pressed", "true");
              LS.clear(noteBox).append(h("strong", null, u.label + (u.span ? " (" + LS.locate(w, u.span) + ")" : "") + ". "), d ? LS.rich(d.note) : h("span", { class: "muted" }, "Not a focus of this section."));
            } }, abbrev(u.label));
          }));
        noteBox.append(h("span", { class: "muted small" }, "Darker cells mark sections where the theme is most prominent. Select a cell to read how it appears there."));
        const qs = (t.quotes || []).map((id) => ix.quotes[id]).filter(Boolean);
        detail.append(h("div", { class: "stack" },
          h("div", { class: "eyebrow" }, "Theme"),
          h("h2", { class: "section-title" }, t.name),
          h("div", { class: "row" }, LS.basisBadge("interpretation"), h("span", { class: "small muted" }, "A reading of the work, anchored to the cited passages.")),
          h("p", { class: "prose", style: { fontSize: "15.5px" } }, LS.rich(t.summary)),
          h("h3", { class: "sub" }, "How it develops"), strip, noteBox,
          h("details", { class: "exp" }, h("summary", null, h("span", { class: "sum-title" }, "All development notes in order")),
            h("div", { class: "exp-body" }, h("div", { class: "arc" }, (t.development || []).slice().sort((a, b) => ix.unitOrder.indexOf(a.unit) - ix.unitOrder.indexOf(b.unit)).map((d) =>
              h("div", { class: "arc-step" }, h("a", { class: "ref", href: LS.link("scenes", d.unit) }, LS.unitLabel(w, d.unit)), h("span", { class: "small" }, LS.rich(d.note))))))),
          (t.characters || []).length ? h("div", { class: "stack-sm" }, h("h3", { class: "sub" }, "Characters"), LS.chips(w, "character", t.characters)) : null,
          (t.events || []).length ? h("div", { class: "stack-sm" }, h("h3", { class: "sub" }, "Key events"), LS.chips(w, "event", t.events)) : null,
          (t.related || []).length ? h("div", { class: "stack-sm" }, h("h3", { class: "sub" }, "Connected themes"), h("div", { class: "chips" }, t.related.map((r) => h("button", { class: "chip theme", onclick: () => select(r) }, (ix.themes[r] || {}).name || r)))) : null,
          qs.length ? h("div", { class: "stack-sm" }, h("h3", { class: "sub" }, "Quotations (" + qs.length + ")"), h("div", null, qs.map((q) => LS.quoteCard(w, q, { compact: true })))) : null));
      }

      select(state.sel);
      return { update(id) { if (ix.themes[id]) select(id); }, destroy() { if (graph) graph.destroy(); window.removeEventListener("resize", onResize); } };
    },
  });

  function abbrev(label) {
    return label.replace(/^(First|Second|Third|Fourth|Fifth) /, (m) => ({ "First ": "1", "Second ": "2", "Third ": "3", "Fourth ": "4", "Fifth ": "5" }[m])).replace("Episode", "E").replace("Stasimon", "S").replace(/\s*\(.*\)/, "").replace("Prologue", "Pr").replace("Parodos", "Pa").replace("Exodos", "Ex").slice(0, 6);
  }
})();
