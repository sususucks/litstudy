/* App shell: navigation rail, hash router, work switching, theme, and loading of works the viewer uploaded. */
(function () {
  "use strict";
  const LS = window.LitScope, h = LS.h;

  const NAV = [
    { group: "Understand", items: [
      ["overview", "Overview"], ["story", "Story Map", (w) => (w.events || []).length], ["characters", "Characters", (w) => (w.characters || []).length],
      ["themes", "Themes", (w) => (w.themes || []).length], ["scenes", (w) => (w.structure && w.structure.navLabel) || "Sections", (w) => ((w.structure && w.structure.units) || []).length],
    ] },
    { group: "Analyse", items: [["analysis", "Literary Analysis"], ["quotes", "Quotations", (w) => (w.quotes || []).length], ["text", "Source Text"]] },
    { group: "Revise", items: [["exam", "Exam Preparation"], ["tutor", "Literature Tutor"]] },
    { group: "Collection", items: [["library", "Library & Uploads"]] },
  ];

  const app = (LS.app = {
    workId: null,
    get work() { return LS.works[this.workId]; },
    setWork(id) { if (!LS.works[id]) return; this.workId = id; LS.store.set("work", id); buildRail(); if (location.hash && !location.hash.startsWith("#overview")) location.hash = "#overview"; else this.render(); },
    render,
  });

  function loadUserWorks() {
    const works = LS.store.get("userWorks", []);
    for (const w of works) { try { LS.registerWork(w, { origin: "upload" }); } catch (e) { console.warn("Skipped stored work", e); } }
    const srcs = LS.store.get("userSources", {});
    for (const wid of Object.keys(srcs)) for (const s of srcs[wid]) LS.registerSource(s);
  }

  function parseHash() {
    const raw = (location.hash || "").replace(/^#/, "");
    const i = raw.indexOf("--");
    const view = i < 0 ? raw : raw.slice(0, i);
    const id = i < 0 ? null : raw.slice(i + 2);
    return { view: LS.views[view] ? view : "overview", id };
  }

  let railEl, mainEl, topTitle, topView, appEl;
  function buildShell() {
    const root = document.getElementById("litscope");
    LS.clear(root);
    appEl = h("div", { class: "app" });
    railEl = h("aside", { class: "rail", id: "rail", "aria-label": "Navigation" });
    mainEl = h("main", { class: "main", id: "main", tabindex: "-1" });
    topTitle = h("span", { class: "t-title" }, "LitScope");
    topView = h("span", { class: "t-view" });
    const top = h("div", { class: "topbar" },
      h("button", { class: "btn sm", "aria-controls": "rail", "aria-label": "Open navigation", onclick: () => toggleNav(true) }, "Menu"), topTitle, topView);
    const wrap = h("div", { style: { minWidth: "0" } }, top, mainEl);
    appEl.append(railEl, wrap);
    root.appendChild(appEl);
  }
  function toggleNav(open) {
    appEl.classList.toggle("nav-open", open);
    const ex = appEl.querySelector(".scrim"); if (ex) ex.remove();
    if (open) appEl.appendChild(h("div", { class: "scrim", onclick: () => toggleNav(false) }));
  }

  function buildRail() {
    const w = app.work;
    LS.clear(railEl);
    railEl.append(
      h("div", { class: "brand" }, h("span", { class: "brand-mark" }, "Lit", h("em", null, "Scope")), h("span", { class: "brand-sub" }, "Literature explorer")),
      h("div", { class: "workcard" },
        h("div", { class: "eyebrow" }, "Now studying"),
        h("div", { class: "workcard-title" }, w.title),
        h("div", { class: "workcard-meta" }, [w.author && w.author.name, w.genreLabel || w.genre].filter(Boolean).join(" · ")),
        h("label", { class: "sr-only", for: "work-switch" }, "Switch work"),
        h("select", { id: "work-switch", onchange: (e) => app.setWork(e.target.value) },
          LS.workOrder.map((id) => h("option", { value: id, selected: id === app.workId }, LS.works[id].title + (LS.works[id]._origin === "upload" ? " (uploaded)" : ""))))),
      h("nav", { class: "nav" }, NAV.map((g) => h("div", null,
        h("div", { class: "nav-group-label" }, g.group),
        g.items.map(([id, label, count]) => {
          const n = count ? count(w) : null;
          return h("a", { href: "#" + id, dataset: { view: id }, onclick: () => toggleNav(false) },
            h("span", null, typeof label === "function" ? label(w) : label), n ? h("span", { class: "count" }, n) : null);
        })))),
      h("div", { class: "rail-foot" },
        themeToggle(),
        h("div", null, "Quotations are checked word for word against the loaded source text."))
    );
    markNav();
  }

  function themeToggle() {
    const cur = LS.store.get("theme", "system");
    const set = (v) => { LS.store.set("theme", v); applyTheme(v); buildRail(); };
    return h("div", { class: "theme-toggle", role: "group", "aria-label": "Colour theme" },
      [["system", "Auto"], ["light", "Light"], ["dark", "Dark"]].map(([v, l]) => h("button", { "aria-pressed": String(cur === v), onclick: () => set(v) }, l)));
  }
  function applyTheme(v) { if (v === "light" || v === "dark") document.documentElement.setAttribute("data-theme", v); else document.documentElement.removeAttribute("data-theme"); }

  function markNav() {
    const { view } = parseHash();
    railEl.querySelectorAll(".nav a").forEach((a) => { if (a.dataset.view === view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  }

  let current = null, lastView = null;
  function render() {
    const { view, id } = parseHash();
    const w = app.work;
    markNav();
    const def = LS.views[view];
    topTitle.textContent = w.title;
    const a = railEl.querySelector(`.nav a[data-view="${view}"] span`);
    topView.textContent = a ? a.textContent : "";
    // Same view, new item: let the view update in place if it can.
    if (current && lastView === view && current.workId === w.id && current.update) { current.update(id); return; }
    if (current && current.destroy) current.destroy();
    LS.clear(mainEl);
    const host = h("div", { class: "view" });
    mainEl.appendChild(host);
    try {
      current = def.render(host, w, id) || {};
      current.workId = w.id;
    } catch (e) {
      console.error(e);
      host.appendChild(LS.empty("This view could not be shown", "Something in this work's data did not match what the view expects: " + e.message));
      current = null;
    }
    lastView = view;
    document.title = (def.title ? def.title + " · " : "") + w.title + " · LitScope";
    if (!id) window.scrollTo(0, 0);
  }

  function boot() {
    applyTheme(LS.store.get("theme", "system"));
    loadUserWorks();
    const saved = LS.store.get("work", null);
    app.workId = LS.works[saved] ? saved : LS.workOrder[0];
    buildShell();
    buildRail();
    render();
    window.addEventListener("hashchange", render);
  }
  LS.boot = boot;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else setTimeout(boot, 0);
})();
