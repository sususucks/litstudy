/* Library & Uploads: switch works, add a work from a plain-text source, attach another source text
   to the current work, or import a full work package (.json). Uploads stay in this browser. */
(function () {
  const LS = window.LitScope, h = LS.h;
  const GENRES = { novel: ["Novel", "Chapters"], play: ["Play", "Acts & Scenes"], epic: ["Epic", "Books"], poem: ["Poem", "Stanzas & Sections"], "short-story": ["Short story", "Sections"] };
  const MAX = 4 * 1024 * 1024;

  /* ---------- Validation of imported packages ---------- */
  LS.validateWork = function (w) {
    const errors = [], warnings = [];
    if (!w || typeof w !== "object") return { errors: ["The file is not a JSON object."], warnings };
    if (!/^[a-z0-9-]{2,60}$/.test(w.id || "")) errors.push("id must be 2–60 lowercase letters, digits or hyphens.");
    if (!w.title) errors.push("title is required.");
    if (!GENRES[w.genre]) errors.push("genre must be one of: " + Object.keys(GENRES).join(", ") + ".");
    for (const k of ["characters", "themes", "events", "quotes", "relationships"]) if (w[k] != null && !Array.isArray(w[k])) errors.push(k + " must be a list.");
    if (w.structure && !Array.isArray(w.structure.units)) errors.push("structure.units must be a list.");
    const ids = (a) => new Set((a || []).map((x) => x.id));
    const C = ids(w.characters), Th = ids(w.themes), U = ids(w.structure && w.structure.units);
    (w.quotes || []).forEach((q, i) => {
      if (!q.id || !q.text) errors.push("quotes[" + i + "] needs an id and text.");
      if (q.speaker && !C.has(q.speaker)) warnings.push("Quotation " + q.id + ": unknown speaker '" + q.speaker + "'.");
      if (q.unit && !U.has(q.unit)) warnings.push("Quotation " + q.id + ": unknown section '" + q.unit + "'.");
      if (!q.ref) warnings.push("Quotation " + q.id + " has no reference (ref).");
    });
    (w.events || []).forEach((e, i) => {
      if (!e.id || !e.title) errors.push("events[" + i + "] needs an id and title.");
      if (e.narrativeAt == null || e.chrono == null) warnings.push("Event " + (e.id || i) + " needs narrativeAt and chrono to appear on the story map.");
      if (e.mode && !["enacted", "reported", "recalled", "foretold"].includes(e.mode)) warnings.push("Event " + e.id + ": unknown mode '" + e.mode + "'.");
    });
    (w.relationships || []).forEach((r) => { if (!C.has(r.source) || !C.has(r.target)) warnings.push("Relationship " + r.source + " → " + r.target + " names an unknown character."); });
    (w.themes || []).forEach((t) => (t.characters || []).forEach((c) => { if (!C.has(c)) warnings.push("Theme " + t.id + ": unknown character '" + c + "'."); }));
    return { errors, warnings };
  };

  function saveUser() {
    const works = LS.workOrder.map((id) => LS.works[id]).filter((w) => w._origin === "upload").map(strip);
    const srcs = {};
    for (const [wid, list] of Object.entries(LS.sources)) { const u = list.filter((s) => s.uploaded); if (u.length) srcs[wid] = u; }
    const ok = LS.store.set("userWorks", works) && LS.store.set("userSources", srcs);
    if (!ok) LS.toast("This browser refused to store the upload (storage may be full or blocked). It will be lost on reload.");
    return ok;
  }
  function strip(w) { const o = {}; for (const k of Object.keys(w)) if (!k.startsWith("_")) o[k] = w[k]; return o; }
  const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "work";

  function readFile(file) {
    return new Promise((res, rej) => {
      if (file.size > MAX) return rej(new Error("The file is larger than 4 MB. Split it or upload a plain-text version."));
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(new Error("The file could not be read."));
      r.readAsText(file);
    });
  }

  LS.registerView("library", {
    title: "Library & Uploads",
    render(host) {
      const app = LS.app;
      host.append(h("header", { class: "view-head" },
        h("div", { class: "eyebrow" }, "Library"),
        h("h1", null, "Your shelf"),
        h("p", { class: "lede" }, "Each work is a self-contained package. Add your own from a plain-text source, attach another translation or edition to the current work, or import a full study package.")));

      /* Shelf */
      const shelf = h("div", { class: "shelf" });
      host.append(LS.section("Works", shelf));
      function drawShelf() {
        LS.clear(shelf);
        for (const id of LS.workOrder) {
          const w = LS.works[id];
          const n = (k) => (w[k] || []).length;
          const del = h("button", { class: "btn sm ghost", hidden: w._origin !== "upload", onclick: () => confirmBox(del.parentElement, "Remove " + w.title + " and its uploaded text from this browser?", () => {
            LS.workOrder.splice(LS.workOrder.indexOf(id), 1); delete LS.works[id]; delete LS.sources[id]; saveUser();
            if (app.workId === id) app.setWork(LS.workOrder[0]); else { drawShelf(); }
            LS.toast("Removed");
          }) }, "Remove");
          shelf.append(h("article", { class: "spine" + (id === app.workId ? " current" : "") },
            h("span", { class: "eyebrow" }, (GENRES[w.genre] || [w.genre])[0] + (w._origin === "upload" ? " · uploaded" : " · bundled")),
            h("h3", null, w.title),
            h("span", { class: "small muted" }, (w.author && w.author.name) || "Author not given"),
            h("span", { class: "small muted" }, [n("characters") + " characters", n("events") + " events", n("quotes") + " quotations", (LS.sources[id] || []).length + " source text(s)"].join(" · ")),
            h("div", { class: "row" }, id === app.workId ? h("span", { class: "badge text" }, "Studying now") : h("button", { class: "btn sm primary", onclick: () => app.setWork(id) }, "Study this"), del)));
        }
      }
      drawShelf();

      /* Add from text */
      const title = h("input", { type: "text", id: "new-title", placeholder: "e.g. The Duchess of Malfi" });
      const author = h("input", { type: "text", id: "new-author", placeholder: "e.g. John Webster" });
      const genre = h("select", { class: "field", id: "new-genre" }, Object.entries(GENRES).map(([k, [l]]) => h("option", { value: k }, l)));
      const file = h("input", { type: "file", id: "new-file", accept: ".txt,.md,text/plain" });
      const paste = h("textarea", { class: "field", id: "new-paste", rows: "4", placeholder: "…or paste the text here" });
      const status = h("p", { class: "small", "aria-live": "polite" });
      const drop = h("div", { class: "drop" },
        h("div", { class: "grid-2" },
          h("label", { class: "field-label", for: "new-title" }, "Title", title),
          h("label", { class: "field-label", for: "new-author" }, "Author", author)),
        h("label", { class: "field-label", for: "new-genre" }, "Genre (decides how chapters, scenes or stanzas are detected)", genre),
        h("label", { class: "field-label", for: "new-file" }, "Plain-text file (.txt or .md, up to 4 MB)", file),
        h("label", { class: "sr-only", for: "new-paste" }, "Paste text"), paste,
        h("div", { class: "row" }, h("button", { class: "btn primary", onclick: createFromText }, "Add to library"), status));
      dragDrop(drop, (f) => { file._dropped = f; status.textContent = "Ready: " + f.name; });
      host.append(LS.section("Add a work from its text", h("p", { class: "small muted" }, "LitScope splits the text into chapters, acts and scenes, or stanzas from its headings, makes it searchable, checks quotations against it, and lets the tutor answer from it. Study notes (characters, themes, events) can be added later as a work package. Use texts you are entitled to use, such as public-domain editions."), drop));

      async function createFromText() {
        try {
          const f = file._dropped || (file.files && file.files[0]);
          const raw = f ? await readFile(f) : paste.value;
          if (!raw || raw.trim().length < 200) throw new Error("Add a file or paste at least a few paragraphs of text.");
          if (!title.value.trim()) throw new Error("Give the work a title.");
          const g = genre.value;
          const { units, paragraphs } = LS.text.detectStructure(raw, g);
          let id = slug(title.value);
          while (LS.works[id]) id += "-2";
          const w = { id, schemaVersion: 1, title: title.value.trim(), genre: g, genreLabel: GENRES[g][0], author: author.value.trim() ? { name: author.value.trim() } : null,
            structure: { scheme: GENRES[g][0] + " (sections detected from headings)", navLabel: GENRES[g][1], units },
            locator: { name: "paragraph", abbr: "para.", plural: "paras." }, characters: [], themes: [], events: [], quotes: [], relationships: [],
            overview: { intro: ["This work was added from an uploaded text. Its source text, sections, search and tutor are ready; study notes have not been written yet."] } };
          LS.registerWork(w, { origin: "upload" });
          LS.registerSource({ id: "upload-" + Date.now().toString(36), workId: id, uploaded: true, title: (f ? f.name : "Pasted text"), license: "Uploaded by you; stored only in this browser", notes: [units.length + " sections detected from headings."], paragraphs });
          saveUser();
          status.textContent = "Added " + w.title + ": " + units.length + " sections, " + paragraphs.length + " paragraphs.";
          app.setWork(id);
          location.hash = "#scenes";
        } catch (e) { status.textContent = e.message; status.style.color = "var(--oxblood)"; }
      }

      /* Attach a source to current work */
      const cur = app.work;
      const afile = h("input", { type: "file", id: "att-file", accept: ".txt,.md,text/plain" });
      const alabel = h("input", { type: "text", id: "att-label", placeholder: "e.g. Fagles translation (my notes)" });
      const astatus = h("p", { class: "small", "aria-live": "polite" });
      const attached = (LS.sources[cur.id] || []).filter((s) => s.uploaded);
      host.append(LS.section("Attach a source text to " + cur.title,
        h("p", { class: "small muted" }, "Add another edition or translation. It appears in the Source Text reader, is searched by the tutor, and is used when checking quotations."),
        h("div", { class: "drop" },
          h("div", { class: "grid-2" }, h("label", { class: "field-label", for: "att-label" }, "Label", alabel), h("label", { class: "field-label", for: "att-file" }, "Plain-text file", afile)),
          h("div", { class: "row" }, h("button", { class: "btn primary", onclick: attach }, "Attach"), astatus),
          attached.length ? h("div", { class: "stack-sm" }, h("span", { class: "small muted" }, "Attached:"), attached.map((s) => h("div", { class: "row small" }, s.title + " (" + s.paragraphs.length + " paragraphs)", h("button", { class: "btn sm ghost", onclick: (e) => confirmBox(e.currentTarget.parentElement, "Remove this source text?", () => { LS.sources[cur.id] = LS.sources[cur.id].filter((x) => x !== s); delete cur._index; saveUser(); LS.app.render(); }) }, "Remove")))) : null)));
      async function attach() {
        try {
          const f = afile.files && afile.files[0];
          if (!f) throw new Error("Choose a file first.");
          const raw = await readFile(f);
          const { paragraphs } = LS.text.detectStructure(raw, cur.genre);
          paragraphs.forEach((p) => (p.unit = null));
          LS.registerSource({ id: "upload-" + Date.now().toString(36), workId: cur.id, uploaded: true, title: alabel.value.trim() || f.name, license: "Uploaded by you; stored only in this browser", notes: ["Sections are not mapped to this work's structure."], paragraphs });
          saveUser();
          astatus.textContent = "Attached " + paragraphs.length + " paragraphs.";
          setTimeout(() => LS.app.render(), 600);
        } catch (e) { astatus.textContent = e.message; astatus.style.color = "var(--oxblood)"; }
      }

      /* Import package */
      const pfile = h("input", { type: "file", id: "pkg-file", accept: ".json,application/json" });
      const pstatus = h("div", { class: "small stack-sm", "aria-live": "polite" });
      host.append(LS.section("Import a work package",
        h("p", { class: "small muted" }, "A work package is a JSON file describing one work: overview, structure, characters, relationships, events, themes, analysis, quotations and exam questions. See the template below or docs/SCHEMA.md in the project."),
        h("div", { class: "drop" }, h("label", { class: "field-label", for: "pkg-file" }, "Work package (.json)", pfile), h("div", { class: "row" }, h("button", { class: "btn primary", onclick: importPkg }, "Validate and import")), pstatus)));
      async function importPkg() {
        LS.clear(pstatus);
        try {
          const f = pfile.files && pfile.files[0];
          if (!f) throw new Error("Choose a .json file first.");
          let data;
          try { data = JSON.parse(await readFile(f)); } catch (e) { throw new Error("This is not valid JSON: " + e.message); }
          const work = data.work || data;
          const { errors, warnings } = LS.validateWork(work);
          if (errors.length) { pstatus.append(h("p", { class: "note warn" }, "Not imported. Fix these first:"), h("ul", null, errors.map((e) => h("li", null, e)))); return; }
          if (LS.works[work.id] && LS.works[work.id]._origin !== "upload") throw new Error("A bundled work already uses the id '" + work.id + "'. Choose another id.");
          LS.registerWork(work, { origin: "upload" });
          for (const s of data.sources || []) { s.workId = work.id; s.uploaded = true; LS.registerSource(s); }
          saveUser();
          pstatus.append(h("p", { class: "note info" }, "Imported " + work.title + "."), warnings.length ? [h("p", null, warnings.length + " warnings:"), h("ul", null, warnings.slice(0, 20).map((x) => h("li", null, x)))] : null,
            h("button", { class: "btn primary", onclick: () => app.setWork(work.id) }, "Study " + work.title));
          drawShelf();
        } catch (e) { pstatus.append(h("p", { class: "note warn" }, e.message)); }
      }

      const tpl = JSON.stringify(TEMPLATE, null, 2);
      const pre = h("pre", { class: "code" }, tpl);
      host.append(h("details", { class: "exp" }, h("summary", null, h("span", { class: "sum-title" }, "Work package template")),
        h("div", { class: "exp-body" }, h("div", null, h("button", { class: "btn sm", onclick: () => LS.copy(tpl, pre) }, "Copy template")), pre,
          h("p", { class: "small muted" }, "Rules that keep packages trustworthy: every quotation must be copied word for word from a source text with its reference; mark analysis entries with basis \"text\", \"context\" or \"interpretation\"; events need both narrativeAt (where the reader meets them) and chrono (when they happen in story time)."))));
    },
  });

  function confirmBox(anchor, msg, yes) {
    const box = h("div", { class: "note warn small row" }, msg, h("button", { class: "btn sm", onclick: () => { box.remove(); yes(); } }, "Yes, remove"), h("button", { class: "btn sm ghost", onclick: () => box.remove() }, "Cancel"));
    anchor.after(box);
  }
  function dragDrop(el, onFile) {
    el.addEventListener("dragover", (e) => { e.preventDefault(); el.classList.add("over"); });
    el.addEventListener("dragleave", () => el.classList.remove("over"));
    el.addEventListener("drop", (e) => { e.preventDefault(); el.classList.remove("over"); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) onFile(f); });
  }

  const TEMPLATE = {
    id: "my-work", schemaVersion: 1, title: "Title", genre: "novel", genreLabel: "Novel",
    author: { name: "Author", dates: "", bio: ["Short biography."] },
    locator: { name: "chapter", abbr: "ch.", plural: "chs." },
    overview: { facts: [["Date", "1847"]], intro: ["Introduction."], context: [{ heading: "Context", body: "…" }], synopsis: ["…"], significance: [{ heading: "Why it matters", body: "…" }] },
    structure: { navLabel: "Chapters", extent: [1, 38], units: [{ id: "ch1", label: "Chapter 1", type: "chapter", span: [1, 1], title: "", summary: "", explanation: "", devices: [{ name: "", note: "" }], significance: "", characters: ["hero"], quotes: ["q1"] }] },
    characters: [{ id: "hero", name: "Name", role: "Role", group: "family", presence: "onstage", summary: "", personality: [], motivations: [], conflicts: [], development: "", arc: [{ unit: "ch1", note: "" }], quotes: ["q1"] }],
    characterGroups: { family: { label: "Family", color: "var(--slate)" } },
    relationshipTypes: { kin: { label: "Family", color: "var(--accent)" } },
    relationships: [{ source: "hero", target: "hero", type: "kin", label: "", note: "" }],
    eventModes: { enacted: { label: "Narrated as it happens" }, recalled: { label: "Flashback" }, reported: { label: "Reported" }, foretold: { label: "Foreshadowed" } },
    chronoEras: [{ id: "before", label: "Before chapter 1", to: 2 }, { id: "main", label: "Main action", to: 99 }],
    events: [{ id: "e1", chrono: 1, mode: "enacted", narrativeAt: 1, unit: "ch1", title: "", description: "", significance: "", characters: ["hero"], themes: ["t1"], ref: [1, 1] }],
    themes: [{ id: "t1", name: "Theme", summary: "", development: [{ unit: "ch1", weight: 2, note: "" }], characters: ["hero"], events: ["e1"], quotes: ["q1"], related: [] }],
    analysis: { sections: [{ id: "symbols", title: "Symbols & Motifs", items: [{ name: "", basis: "text", body: "", refs: ["q1"] }] }] },
    quotes: [{ id: "q1", source: "my-source", speaker: "hero", ref: [1, 1], unit: "ch1", text: "Exact words from the source.", context: "", significance: "", themes: ["t1"] }],
    exam: { short: [{ q: "", points: [""], refs: ["q1"] }], long: [{ q: "", outline: [""], refs: ["q1"] }] },
    glossary: [{ term: "", def: "" }],
  };
})();
