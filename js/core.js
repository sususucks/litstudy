/* LitScope core: registry, element builder, storage, cross-links and the shared index of a work.
   Every other script registers itself on window.LitScope, so files can be added without a build step. */
(function () {
  "use strict";
  const LS = (window.LitScope = window.LitScope || {});
  LS.works = LS.works || {};
  LS.sources = LS.sources || {};
  LS.views = LS.views || {};
  LS.workOrder = LS.workOrder || [];

  /* ---------- Registration ---------- */
  LS.registerWork = function (work, opts) {
    LS.works[work.id] = work;
    work._origin = (opts && opts.origin) || work._origin || "bundled";
    if (!LS.workOrder.includes(work.id)) LS.workOrder.push(work.id);
    delete work._index;
  };
  LS.registerSource = function (src) {
    const list = (LS.sources[src.workId] = LS.sources[src.workId] || []);
    const i = list.findIndex((s) => s.id === src.id);
    if (i >= 0) list[i] = src; else list.push(src);
    const w = LS.works[src.workId];
    if (w) delete w._index;
  };
  LS.registerView = function (id, def) { LS.views[id] = Object.assign({ id }, def); };

  /* ---------- DOM helpers ---------- */
  LS.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** h("div", {class: "x", onclick: fn}, child, [children], "text") */
  LS.h = function h(tag, attrs, ...kids) {
    const ns = /^(svg|g|circle|line|path|text|rect|title|tspan|defs|marker|polyline)$/.test(tag) ? "http://www.w3.org/2000/svg" : null;
    const el = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === "class") el.setAttribute("class", v);
        else if (k === "text") el.textContent = v;
        else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
        else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
        else if (k === "dataset") Object.assign(el.dataset, v);
        else if (k === "value" && !ns) el.value = v;
        else if (k === "checked" || k === "selected" || k === "disabled" || k === "open") { if (v) el.setAttribute(k, ""); el[k] = !!v; }
        else el.setAttribute(k, v === true ? "" : v);
      }
    }
    appendKids(el, kids);
    return el;
  };
  function appendKids(el, kids) {
    for (const k of kids) {
      if (k == null || k === false) continue;
      if (Array.isArray(k)) appendKids(el, k);
      else if (k instanceof Node) el.appendChild(k);
      else el.appendChild(document.createTextNode(String(k)));
    }
  }
  LS.clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };

  /** Inline emphasis for authored strings: *italic* only. Text is escaped first. */
  LS.rich = function (str) {
    const span = document.createElement("span");
    const parts = String(str == null ? "" : str).split(/(\*[^*]+\*)/g);
    for (const p of parts) {
      if (/^\*[^*]+\*$/.test(p)) span.appendChild(LS.h("em", null, p.slice(1, -1)));
      else if (p) span.appendChild(document.createTextNode(p));
    }
    return span;
  };
  LS.paras = (text) => [].concat(text || []).map((t) => LS.h("p", null, LS.rich(t)));

  LS.toast = function (msg) {
    const t = LS.h("div", { class: "toast", role: "status" }, msg);
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  };

  LS.copy = async function (text, fallbackEl) {
    try { await navigator.clipboard.writeText(text); LS.toast("Copied"); }
    catch (e) {
      if (fallbackEl) { const r = document.createRange(); r.selectNodeContents(fallbackEl); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      LS.toast("Press Ctrl+C to copy the selected text");
    }
  };

  /* ---------- Storage (per-viewer conveniences only) ---------- */
  LS.store = {
    get(key, dflt) { try { const v = localStorage.getItem("litscope:" + key); return v == null ? dflt : JSON.parse(v); } catch (e) { return dflt; } },
    set(key, val) { try { localStorage.setItem("litscope:" + key, JSON.stringify(val)); return true; } catch (e) { return false; } },
    del(key) { try { localStorage.removeItem("litscope:" + key); } catch (e) { /* ignore */ } },
  };

  /* ---------- Routing helpers ---------- */
  // Hash format: #view or #view--itemId (plain ASCII, letters/digits/hyphens).
  LS.link = (view, id) => "#" + view + (id ? "--" + id : "");
  LS.go = (view, id) => { const target = LS.link(view, id); if (location.hash === target) LS.app && LS.app.render(); else location.hash = target; };

  /* ---------- Work index ---------- */
  LS.idx = function (work) {
    if (work._index) return work._index;
    const by = (arr) => Object.fromEntries((arr || []).map((x) => [x.id, x]));
    const units = (work.structure && work.structure.units) || [];
    const ix = {
      characters: by(work.characters), themes: by(work.themes), quotes: by(work.quotes),
      events: by(work.events), units: by(units), unitOrder: units.map((u) => u.id),
      sources: LS.sources[work.id] || [],
    };
    ix.paragraphs = {};
    for (const s of ix.sources) for (const p of s.paragraphs) ix.paragraphs[s.id + "-" + p.id] = Object.assign({ sourceId: s.id }, p);
    work._index = ix;
    // Verify quotations once per index build.
    if (LS.text) for (const q of work.quotes || []) q._check = LS.text.verifyQuote(q, ix.sources);
    return ix;
  };

  LS.locate = function (work, span) {
    if (!span) return "";
    const loc = work.locator || { abbr: "l.", plural: "ll." };
    const [a, b] = Array.isArray(span) ? span : [span, span];
    return a === b || b == null ? `${loc.abbr} ${a}` : `${loc.plural} ${a}–${b}`;
  };
  LS.unitLabel = function (work, uid) { const u = LS.idx(work).units[uid]; return u ? u.label : uid; };

  /* ---------- Cross-link chips ---------- */
  LS.chip = function (work, kind, id, extra) {
    const ix = LS.idx(work);
    let label = id, view = kind, cls = "chip " + kind;
    if (kind === "character") { const c = ix.characters[id]; label = c ? c.name : id; view = "characters"; }
    else if (kind === "theme") { const t = ix.themes[id]; label = t ? t.name : id; view = "themes"; }
    else if (kind === "unit") { const u = ix.units[id]; label = u ? u.label : id; view = "scenes"; }
    else if (kind === "event") { const e = ix.events[id]; label = e ? e.title : id; view = "story"; }
    else if (kind === "quote") { const q = ix.quotes[id]; label = q ? "“" + LS.text.trim(q.text, 42) + "”" : id; view = "quotes"; }
    if (extra && extra.label) label = extra.label;
    return LS.h("a", { class: cls, href: LS.link(view, id), title: extra && extra.title }, label);
  };
  LS.chips = (work, kind, ids) => (ids && ids.length ? LS.h("div", { class: "chips" }, ids.map((id) => LS.chip(work, kind, id))) : null);

  LS.basisBadge = function (basis) {
    const map = { text: ["text", "Textual evidence"], interpretation: ["interp", "Interpretation"], context: ["context", "Context"] };
    const [c, l] = map[basis] || map.interpretation;
    return LS.h("span", { class: "badge " + c, title: basisHelp[basis] || "" }, l);
  };
  const basisHelp = {
    text: "Stated or shown in the text itself; check the cited lines.",
    interpretation: "A critical reading. Arguable: weigh it against the text.",
    context: "Historical or biographical information from outside the text.",
  };

  LS.verifiedBadge = function (q) {
    if (!q._check) return null;
    if (q._check.ok) return LS.h("a", { class: "badge verified", href: LS.link("text", q._check.paraId), title: "Found word for word in " + q._check.sourceTitle }, "✓ In source text");
    return LS.h("span", { class: "badge unverified", title: "Not found word for word in the loaded source text. Check before quoting." }, "Not verified");
  };

  LS.empty = function (title, body, action) {
    return LS.h("div", { class: "empty" }, LS.h("h3", null, title), LS.h("p", null, body), action || null);
  };

  /** Section wrapper with a title */
  LS.section = (title, ...kids) => LS.h("section", { class: "stack" }, title ? LS.h("h2", { class: "section-title" }, title) : null, kids);

  LS.shuffle = function (arr, seed) {
    const a = arr.slice();
    let s = seed == null ? Math.random() * 1e9 : seed;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
})();
