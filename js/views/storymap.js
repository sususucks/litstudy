/* Interactive Story Map: the same events laid out in narrative order (where the audience meets them)
   or chronological story order, with lanes that separate staged, reported, recalled and foretold events. */
(function () {
  const LS = window.LitScope, h = LS.h;
  const MODES = ["enacted", "reported", "recalled", "foretold"];
  const DEFAULT_MODES = { enacted: { label: "Staged" }, reported: { label: "Reported offstage" }, recalled: { label: "Backstory recalled" }, foretold: { label: "Foretold" } };

  LS.registerView("story", {
    title: "Story Map",
    render(host, w, selId) {
      const events = w.events || [];
      host.append(h("header", { class: "view-head" },
        h("div", { class: "eyebrow" }, "Story map"),
        h("h1", null, "The story, two ways"),
        h("p", { class: "lede" }, "Narrative order follows the text as the reader or audience meets each event. Story order rebuilds what happened when. Switch between them to see how the " + (w.genre === "play" ? "play" : "work") + " withholds and reveals.")));
      if (!events.length) { host.append(LS.empty("No events authored yet", "Add an events list to this work's package to see its story map.")); return {}; }

      const modesDef = Object.assign({}, DEFAULT_MODES, w.eventModes || {});
      const lanes = MODES.filter((m) => events.some((e) => e.mode === m));
      const state = {
        order: LS.store.get("story.order", "narrative"),
        modes: new Set(lanes),
        character: "", theme: "",
        sel: selId && LS.idx(w).events[selId] ? selId : null,
      };
      const ext = (w.structure && w.structure.extent) || [Math.min(...events.map((e) => e.narrativeAt || 0)), Math.max(...events.map((e) => (e.span ? e.span[1] : e.narrativeAt) || 1))];

      /* ---------- Controls ---------- */
      const orderSeg = h("div", { class: "seg", role: "group", "aria-label": "Order" },
        h("button", { "aria-pressed": "true", dataset: { v: "narrative" }, onclick: () => setOrder("narrative") }, "Narrative order"),
        h("button", { "aria-pressed": "false", dataset: { v: "chrono" }, onclick: () => setOrder("chrono") }, "Story (chronological) order"));
      const legend = h("div", { class: "legend", role: "group", "aria-label": "Show event types" }, lanes.map((m) =>
        h("button", { "aria-pressed": "true", title: modesDef[m].help || "", onclick: (e) => { state.modes.has(m) ? state.modes.delete(m) : state.modes.add(m); e.currentTarget.setAttribute("aria-pressed", String(state.modes.has(m))); paint(); } },
          h("span", { class: "sw m-" + m }), modesDef[m].label)));
      const charSel = h("select", { class: "field", id: "story-char", onchange: (e) => { state.character = e.target.value; paint(); } },
        h("option", { value: "" }, "All characters"), (w.characters || []).filter((c) => events.some((e) => (e.characters || []).includes(c.id))).map((c) => h("option", { value: c.id }, c.name)));
      const themeSel = h("select", { class: "field", id: "story-theme", onchange: (e) => { state.theme = e.target.value; paint(); } },
        h("option", { value: "" }, "All themes"), (w.themes || []).map((t) => h("option", { value: t.id }, t.name)));
      host.append(h("div", { class: "row", style: { justifyContent: "space-between" } }, orderSeg,
        h("div", { class: "row" }, h("label", { class: "sr-only", for: "story-char" }, "Filter by character"), charSel, h("label", { class: "sr-only", for: "story-theme" }, "Filter by theme"), themeSel)));
      host.append(legend);

      /* ---------- SVG timeline ---------- */
      const W = 1120, L = 156, R = 24, TOP = 66, LANE = 52;
      const H = TOP + lanes.length * LANE + 30;
      const span = W - L - R;
      const xLine = (v) => L + ((v - ext[0]) / (ext[1] - ext[0] || 1)) * span;
      const svg = h("svg", { class: "timeline", viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": "Timeline of events" });
      const laneY = (m) => TOP + 22 + lanes.indexOf(m) * LANE;

      // Narrative bands (structure units)
      const gUnits = h("g", { class: "bands-narr" });
      for (const u of (w.structure && w.structure.units) || []) {
        if (!u.span) continue;
        const x1 = xLine(u.span[0]), x2 = xLine(u.span[1] + 1);
        gUnits.append(h("rect", { class: "unit-band t-" + (u.type || "episode"), x: x1, y: 18, width: Math.max(1, x2 - x1), height: 26 }, h("title", null, u.label + " · " + LS.locate(w, u.span))));
        if (x2 - x1 > 34) gUnits.append(h("text", { class: "unit-label", x: (x1 + x2) / 2, y: 35, "text-anchor": "middle" }, abbrev(u.label)));
      }
      // Axis ticks every 100 lines
      const tickStep = niceStep(ext[1] - ext[0]);
      for (let v = Math.ceil(ext[0] / tickStep) * tickStep; v <= ext[1]; v += tickStep) {
        gUnits.append(h("line", { class: "axis-tick", x1: xLine(v), x2: xLine(v), y1: 46, y2: 52 }), h("text", { x: xLine(v), y: 62, "text-anchor": "middle" }, String(v)));
      }
      gUnits.append(h("text", { x: L - 10, y: 62, "text-anchor": "end" }, (w.locator && w.locator.name ? w.locator.name : "position")));

      // Chronological bands (eras)
      const chronoSorted = events.slice().sort((a, b) => a.chrono - b.chrono);
      const rank = Object.fromEntries(chronoSorted.map((e, i) => [e.id, i]));
      const xRank = (i) => L + ((i + 0.5) / chronoSorted.length) * span;
      const gEras = h("g", { class: "bands-chrono" });
      const eras = w.chronoEras || [{ id: "all", label: "Story time", to: Infinity }];
      let from = -Infinity;
      eras.forEach((era, k) => {
        const inEra = chronoSorted.filter((e) => e.chrono > from && e.chrono <= era.to);
        from = era.to;
        if (!inEra.length) return;
        const x1 = xRank(rank[inEra[0].id]) - span / chronoSorted.length / 2, x2 = xRank(rank[inEra[inEra.length - 1].id]) + span / chronoSorted.length / 2;
        gEras.append(h("rect", { class: "unit-band " + (k % 2 ? "t-ode" : "t-frame"), x: x1, y: 18, width: x2 - x1, height: 26 }), h("text", { class: "unit-label", x: (x1 + x2) / 2, y: 35, "text-anchor": "middle" }, era.label));
      });
      gEras.append(h("text", { x: L - 10, y: 62, "text-anchor": "end" }, "story step"));

      // Lanes
      const gLanes = h("g");
      for (const m of lanes) {
        gLanes.append(h("line", { class: "lane-line", x1: L, x2: W - R, y1: laneY(m), y2: laneY(m) }), h("text", { class: "lane-label", x: 12, y: laneY(m) + 4 }, modesDef[m].label));
      }
      // Span bars for staged events (narrative only)
      const gBars = h("g", { class: "bars" });
      for (const e of events) if (e.span) gBars.append(h("rect", { x: xLine(e.span[0]), y: laneY(e.mode) - 3, width: Math.max(2, xLine(e.span[1]) - xLine(e.span[0])), height: 6, rx: 3, fill: "var(--accent-soft)" }));

      const gEv = h("g");
      const evEls = {};
      for (const e of events) {
        const g = h("g", { class: "ev m-" + e.mode, tabindex: "0", role: "button", "aria-label": e.title },
          h("circle", { class: "halo", r: 14 }),
          h("circle", { r: 9 }),
          h("text", { class: "num", y: 3.5, "text-anchor": "middle", style: { opacity: "1", fontSize: "9px", fill: e.mode === "enacted" ? "var(--accent-ink)" : "var(--ink-2)" } }, ""),
          h("text", { class: "lab", y: -16, "text-anchor": "middle" }, LS.text.trim(e.title, 40)),
          h("title", null, e.title));
        g.addEventListener("click", () => select(e.id));
        g.addEventListener("keydown", (k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); select(e.id); } });
        evEls[e.id] = g; gEv.append(g);
      }
      svg.append(gUnits, gEras, gLanes, gBars, gEv);
      host.append(h("div", { class: "timeline-wrap" }, svg));
      host.append(h("p", { class: "small muted" }, "Hover or focus a point to see its title; select it for detail. Numbers follow the current ordering. Filled points are staged; hollow points happen offstage, before the play, or after it."));

      /* ---------- List + detail ---------- */
      const list = h("div", { class: "event-list panel flush" });
      const detail = h("div", { class: "panel sticky-detail", "aria-live": "polite" });
      host.append(h("div", { class: "split" }, h("div", { class: "stack-sm" }, h("h2", { class: "section-title", id: "evlist-title" }, ""), list), detail));

      function ordered() {
        const arr = events.slice();
        if (state.order === "chrono") arr.sort((a, b) => a.chrono - b.chrono);
        else arr.sort((a, b) => (a.narrativeAt - b.narrativeAt) || (a.chrono - b.chrono));
        return arr;
      }
      function visible(e) {
        if (!state.modes.has(e.mode)) return false;
        if (state.character && !(e.characters || []).includes(state.character)) return false;
        if (state.theme && !(e.themes || []).includes(state.theme)) return false;
        return true;
      }
      function setOrder(o) { state.order = o; LS.store.set("story.order", o); paint(); }

      function paint() {
        orderSeg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === state.order)));
        const narr = state.order === "narrative";
        gUnits.style.opacity = narr ? "1" : "0"; gEras.style.opacity = narr ? "0" : "1"; gBars.style.opacity = narr ? "1" : "0";
        gUnits.style.transition = gEras.style.transition = gBars.style.transition = "opacity .4s";
        const ord = ordered();
        ord.forEach((e, i) => {
          const g = evEls[e.id];
          const x = narr ? xLine(e.narrativeAt) : xRank(rank[e.id]);
          // Nudge staged events that share a start so they do not overlap.
          const y = laneY(e.mode) + (narr ? jitter(e, ord) : 0);
          g.style.transform = `translate(${x.toFixed(1)}px, ${y}px)`;
          g.querySelector(".num").textContent = String(i + 1);
          g.classList.toggle("dim", !visible(e));
          g.classList.toggle("sel", e.id === state.sel);
          if (e.id === state.sel) gEv.appendChild(g);
        });
        document.getElementById("evlist-title").textContent = narr ? "Events in narrative order" : "Events in story order";
        LS.clear(list);
        ord.forEach((e, i) => {
          if (!visible(e)) return;
          list.append(h("button", { class: "event-row", "aria-current": String(e.id === state.sel), onclick: () => select(e.id) },
            h("span", { class: "n" }, String(i + 1)),
            h("span", { class: "t" }, e.title),
            h("span", { class: "badge mode-" + e.mode }, modesDef[e.mode].label)));
        });
        if (!list.children.length) list.append(h("p", { class: "muted", style: { padding: "16px" } }, "No events match these filters."));
        renderDetail();
      }
      function jitter(e, ord) {
        const same = ord.filter((o) => o.mode === e.mode && Math.abs(xLine(o.narrativeAt) - xLine(e.narrativeAt)) < 22);
        if (same.length < 2) return 0;
        const k = same.indexOf(e);
        return (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 9;
      }

      function select(id) { state.sel = id; history.replaceState(null, "", LS.link("story", id)); paint(); }

      function renderDetail() {
        LS.clear(detail);
        const ord = ordered();
        const e = LS.idx(w).events[state.sel];
        if (!e) {
          detail.append(h("div", { class: "stack" }, h("h3", { class: "sub" }, "Select an event"),
            h("p", { class: "muted small" }, "Choose a point on the timeline or a row in the list to see what happens, who is involved, why it matters, and where to find it in the text."),
            h("dl", { class: "kv" }, lanes.map((m) => [h("dt", null, h("span", { class: "badge mode-" + m }, modesDef[m].label)), h("dd", { class: "small" }, modesDef[m].help || "")]))));
          return;
        }
        const i = ord.indexOf(e);
        const nRank = events.slice().sort((a, b) => (a.narrativeAt - b.narrativeAt) || (a.chrono - b.chrono)).indexOf(e) + 1;
        const cRank = rank[e.id] + 1;
        const prev = ord[i - 1], next = ord[i + 1];
        detail.append(h("div", { class: "stack" },
          h("div", { class: "row", style: { justifyContent: "space-between" } },
            h("span", { class: "badge mode-" + e.mode }, modesDef[e.mode].label),
            h("div", { class: "row" },
              h("button", { class: "btn sm", disabled: !prev, onclick: () => prev && select(prev.id), "aria-label": "Previous event" }, "← Prev"),
              h("button", { class: "btn sm", disabled: !next, onclick: () => next && select(next.id), "aria-label": "Next event" }, "Next →"))),
          h("h2", { class: "section-title" }, e.title),
          h("dl", { class: "kv" },
            h("dt", null, "Narrative position"), h("dd", null, "No. " + nRank + " of " + events.length + " · " + LS.unitLabel(w, e.unit) + (e.ref ? " · " + LS.locate(w, e.ref) : "")),
            h("dt", null, "Story-time position"), h("dd", null, "Step " + cRank + " of " + events.length + (e.when ? " · " + e.when : "")),
            nRank !== cRank ? [h("dt", null, "Order shift"), h("dd", null, nRank > cRank ? "Revealed later than it happened" : "Presented earlier than its place in story time")] : null),
          h("p", { class: "prose", style: { fontSize: "16px" } }, LS.rich(e.description)),
          e.significance ? h("div", { class: "stack-sm" }, h("h3", { class: "sub" }, "Why it matters"), h("p", { class: "prose", style: { fontSize: "15.5px" } }, LS.rich(e.significance))) : null,
          (e.characters || []).length ? h("div", { class: "stack-sm" }, h("h3", { class: "sub" }, "Characters involved"), LS.chips(w, "character", e.characters)) : null,
          (e.themes || []).length ? h("div", { class: "stack-sm" }, h("h3", { class: "sub" }, "Themes"), LS.chips(w, "theme", e.themes)) : null,
          (e.quotes || []).length ? h("div", { class: "stack-sm" }, h("h3", { class: "sub" }, "Key quotations"), h("div", { class: "chips" }, e.quotes.map((q) => LS.chip(w, "quote", q)))) : null,
          h("div", { class: "row" },
            h("a", { class: "btn", href: LS.link("scenes", e.unit) }, "Open " + LS.unitLabel(w, e.unit)),
            LS.idx(w).sources.length ? h("a", { class: "btn ghost", href: LS.link("text", "unit-" + e.unit) }, "Read the passage") : null)));
      }

      paint();
      if (state.sel) setTimeout(() => detail.scrollIntoView({ block: "nearest" }), 50);
      return { update(id) { if (id && LS.idx(w).events[id]) { state.sel = id; paint(); } } };
    },
  });

  function abbrev(label) {
    return label.replace("First ", "1 ").replace("Second ", "2 ").replace("Third ", "3 ").replace("Fourth ", "4 ").replace("Fifth ", "5 ")
      .replace("Episode", "Ep").replace("Stasimon", "St").replace(/\s*\(.*\)/, "").replace("Prologue", "Prol.").replace("Parodos", "Par.");
  }
  function niceStep(range) { const raw = range / 10; const p = Math.pow(10, Math.floor(Math.log10(raw))); const m = raw / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }
})();
