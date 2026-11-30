/* Character Explorer: relationship graph plus a full profile for the selected character. */
(function () {
  const LS = window.LitScope, h = LS.h;

  LS.registerView("characters", {
    title: "Characters",
    render(host, w, selId) {
      const chars = w.characters || [];
      host.append(h("header", { class: "view-head" },
        h("div", { class: "eyebrow" }, "Character explorer"),
        h("h1", null, "Who is bound to whom"),
        h("p", { class: "lede" }, "Drag the figures to untangle the web; select one to open their profile. Figures who never appear on stage are drawn smaller and outlined.")));
      if (!chars.length) { host.append(LS.empty("No characters authored yet", "Add characters and relationships to this work's package to see the explorer.")); return {}; }

      const ix = LS.idx(w);
      const types = w.relationshipTypes || {};
      const groups = w.characterGroups || {};
      const state = { sel: ix.characters[selId] ? selId : LS.store.get("char.sel." + w.id, chars[0].id), showRef: LS.store.get("char.showRef", true), types: new Set(Object.keys(types)) };

      const speaks = {};
      for (const s of ix.sources) for (const p of s.paragraphs) if (p.speaker) speaks[p.speaker] = (speaks[p.speaker] || 0) + 1;
      const speakCount = (c) => speaks[c.name] || (c.id === "chorus" ? (speaks["Chorus"] || 0) + (speaks["Leader of the Chorus"] || 0) : 0);

      const graphHost = h("div", { class: "graph-wrap" });
      const typeBar = h("div", { class: "legend", role: "group", "aria-label": "Relationship types" },
        Object.entries(types).map(([k, t]) => h("button", { "aria-pressed": "true", onclick: (e) => { state.types.has(k) ? state.types.delete(k) : state.types.add(k); e.currentTarget.setAttribute("aria-pressed", String(state.types.has(k))); drawGraph(); } },
          h("span", { class: "sw", style: { borderColor: t.color, background: t.color, borderRadius: "2px", height: "4px", width: "16px" } }), t.label)),
        h("label", { class: "row small", style: { gap: "6px", marginLeft: "auto" } },
          h("input", { type: "checkbox", id: "show-ref", checked: state.showRef, onchange: (e) => { state.showRef = e.target.checked; LS.store.set("char.showRef", state.showRef); drawGraph(); } }), "Show figures who never appear"));
      const groupLegend = h("div", { class: "legend small" }, Object.values(groups).map((g) => h("span", null, h("span", { class: "sw", style: { borderColor: g.color, background: g.color } }), " " + g.label)));
      const profile = h("div", { class: "panel sticky-detail", "aria-live": "polite" });
      const grid = h("div", { class: "char-grid" });

      host.append(h("div", { class: "split" }, h("div", { class: "stack" }, typeBar, graphHost, groupLegend, h("h3", { class: "sub" }, "All characters"), grid), profile));

      let graph = null;
      function drawGraph() {
        if (graph) graph.destroy();
        LS.clear(graphHost);
        const shown = chars.filter((c) => state.showRef || c.presence !== "referenced");
        const ids = new Set(shown.map((c) => c.id));
        const nodes = shown.map((c) => {
          const n = speakCount(c);
          return { id: c.id, label: c.name.replace(/ \(.*\)/, "").replace("Chorus of Theban Elders", "Chorus"),
            r: c.presence === "referenced" ? 9 : c.minor ? 8 : Math.min(26, 11 + Math.sqrt(n) * 1.4),
            color: c.presence === "referenced" ? "var(--surface)" : (groups[c.group] || {}).color || "var(--accent)",
            cls: (c.presence === "referenced" ? "minor ref-node" : "") + (c.minor ? " minor" : "") };
        });
        const links = (w.relationships || []).filter((r) => state.types.has(r.type) && ids.has(r.source) && ids.has(r.target)).map((r) => ({
          source: r.source, target: r.target, color: (types[r.type] || {}).color, dashed: r.type === "counsel", title: r.label, distance: r.type === "kin" ? 95 : 130,
        }));
        const gw = Math.max(340, Math.min(900, graphHost.clientWidth || 760));
        graph = LS.ForceGraph({ nodes, links, width: gw, height: Math.round(gw < 600 ? gw * 1.1 : gw * 0.72), label: "Character relationship graph", selected: state.sel, onSelect: (id) => select(id), physics: { charge: 3200, linkDist: 115 } });
        graphHost.append(graph.el, h("div", { class: "graph-hint" }, "Drag to rearrange · select to focus"));
        // Outline for figures who never appear.
        graph.el.querySelectorAll(".ref-node circle").forEach((c) => { c.style.stroke = "var(--muted)"; c.style.strokeDasharray = "3 2"; c.style.strokeWidth = "1.5"; });
        graph.select(state.sel);
      }

      function drawGrid() {
        LS.clear(grid);
        for (const c of chars) grid.append(h("button", { class: "char-card", "aria-pressed": String(c.id === state.sel), onclick: () => select(c.id) },
          h("span", { class: "nm" }, c.name), h("span", { class: "rl" }, LS.text.trim(c.role, 70))));
      }

      function select(id) {
        state.sel = id; LS.store.set("char.sel." + w.id, id);
        history.replaceState(null, "", LS.link("characters", id));
        if (graph) graph.select(id);
        drawGrid(); drawProfile();
      }

      function drawProfile() {
        const c = ix.characters[state.sel];
        LS.clear(profile);
        if (!c) return;
        const rels = (w.relationships || []).filter((r) => r.source === c.id || r.target === c.id);
        const n = speakCount(c);
        const tabs = [["about", "Profile"], ["arc", "Development"], ["rel", "Relationships (" + rels.length + ")"], ["quotes", "Quotations (" + (c.quotes || []).length + ")"]];
        let tab = LS.store.get("char.tab", "about");
        const body = h("div", { class: "stack" });
        const tabBar = h("div", { class: "tabs", role: "tablist" }, tabs.map(([k, l]) => h("button", { role: "tab", "aria-selected": String(k === tab), onclick: () => { tab = k; LS.store.set("char.tab", k); tabBar.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-selected", String(tabs[i][0] === k))); fill(); } }, l)));
        profile.append(h("div", { class: "stack" },
          h("div", null,
            h("div", { class: "eyebrow" }, (groups[c.group] || {}).label || ""),
            h("div", { class: "profile-name" }, c.name, c.greek ? h("span", { class: "greek", style: { fontSize: "18px", marginLeft: "10px" }, lang: "grc" }, c.greek) : null),
            h("p", { class: "muted", style: { marginTop: "4px" } }, c.role)),
          h("div", { class: "row small" },
            h("span", { class: "badge " + (c.presence === "referenced" ? "context" : "text") }, c.presence === "referenced" ? "Never on stage" : "On stage"),
            n ? h("span", { class: "muted" }, "Speaks in " + n + " passages of the source text") : null),
          tabBar, body));
        function fill() {
          LS.clear(body);
          if (tab === "about") {
            body.append(
              h("div", { class: "stack-sm" }, h("div", { class: "row" }, h("h3", { class: "sub" }, "In the text"), LS.basisBadge("text")), h("p", { class: "prose", style: { fontSize: "15.5px" } }, LS.rich(c.summary))),
              list("Personality", c.personality, "interpretation"),
              list("Motivations", c.motivations, "interpretation"),
              list("Conflicts", c.conflicts, "text"));
          } else if (tab === "arc") {
            if (c.development) body.append(h("div", { class: "stack-sm" }, h("div", { class: "row" }, h("h3", { class: "sub" }, "How the character develops"), LS.basisBadge("interpretation")), h("p", { class: "prose", style: { fontSize: "15.5px" } }, LS.rich(c.development))));
            if ((c.arc || []).length) body.append(h("div", { class: "stack-sm" }, h("h3", { class: "sub" }, "Important scenes"),
              h("div", { class: "arc" }, c.arc.map((a) => { const u = ix.units[a.unit]; return h("div", { class: "arc-step" }, h("a", { href: LS.link("scenes", a.unit), class: "ref" }, (u ? u.label : a.unit) + (u && u.span ? " · " + LS.locate(w, u.span) : "")), h("span", { class: "small" }, a.note)); }))));
            const evs = (w.events || []).filter((e) => (e.characters || []).includes(c.id));
            if (evs.length) body.append(h("div", { class: "stack-sm" }, h("h3", { class: "sub" }, "On the story map"), LS.chips(w, "event", evs.map((e) => e.id))));
          } else if (tab === "rel") {
            if (!rels.length) body.append(h("p", { class: "muted" }, "No relationships recorded."));
            body.append(h("div", { class: "rel-list" }, rels.map((r) => {
              const other = r.source === c.id ? r.target : r.source;
              const t = types[r.type] || {};
              return h("div", { class: "rel-item" }, h("span", { class: "sw2", style: { background: t.color } }),
                h("div", { class: "stack-sm", style: { gap: "2px" } },
                  h("div", null, h("a", { href: LS.link("characters", other), onclick: (e) => { e.preventDefault(); select(other); } }, (ix.characters[other] || {}).name || other), h("span", { class: "muted" }, " · " + r.label + " · " + (t.label || r.type))),
                  r.note ? h("span", { class: "small muted" }, r.note) : null));
            })));
          } else if (tab === "quotes") {
            const qs = (c.quotes || []).map((id) => ix.quotes[id]).filter(Boolean);
            if (!qs.length) body.append(h("p", { class: "muted" }, "No quotations recorded for this character."));
            body.append(h("div", null, qs.map((q) => LS.quoteCard(w, q, { compact: true }))));
          }
        }
        fill();
      }
      function list(title, items, basis) {
        if (!items || !items.length) return null;
        return h("div", { class: "stack-sm" }, h("div", { class: "row" }, h("h3", { class: "sub" }, title), LS.basisBadge(basis)), h("ul", { class: "small", style: { margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "4px" } }, items.map((t) => h("li", null, LS.rich(t)))));
      }

      drawGraph(); drawGrid(); drawProfile();
      let lastW = graphHost.clientWidth, rt = null;
      const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { if (Math.abs(graphHost.clientWidth - lastW) > 60) { lastW = graphHost.clientWidth; drawGraph(); } }, 200); };
      window.addEventListener("resize", onResize);
      return { update(id) { if (ix.characters[id]) select(id); }, destroy() { if (graph) graph.destroy(); window.removeEventListener("resize", onResize); } };
    },
  });
})();
