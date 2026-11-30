/* Text utilities: normalisation, quotation verification, BM25 retrieval, and structure detection
   for uploaded source texts. Nothing here calls a network. */
(function () {
  "use strict";
  const LS = window.LitScope;
  const T = (LS.text = {});

  T.norm = (s) => String(s || "")
    .toLowerCase()
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/-+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  // Looser form for matching: drop punctuation entirely.
  T.bare = (s) => T.norm(s).replace(/[^a-z0-9À-ɏͰ-Ͽ' ]+/g, " ").replace(/\s+/g, " ").trim();
  T.trim = (s, n) => { s = String(s || ""); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s; };

  /** Check that a quotation appears word for word (ignoring punctuation and case) in a source.
      Segments separated by "…" or "..." must appear in order within one unit. */
  T.verifyQuote = function (q, sources) {
    if (!sources || !sources.length) return null;
    const segs = String(q.text).split(/\s*(?:…|\.\.\.)\s*/).map(T.bare).filter((s) => s.length > 2);
    if (!segs.length) return { ok: false };
    const ordered = q.source ? sources.slice().sort((a, b) => (a.id === q.source ? -1 : b.id === q.source ? 1 : 0)) : sources;
    for (const src of ordered) {
      const paras = src.paragraphs;
      for (let i = 0; i < paras.length; i++) {
        // Allow a quotation to run across up to 3 consecutive paragraphs.
        const window = [paras[i], paras[i + 1], paras[i + 2]].filter(Boolean);
        const hay = window.map((p) => T.bare(p.text)).join(" ");
        if (!hay.includes(segs[0])) continue;
        let pos = 0, ok = true;
        for (const s of segs) { const k = hay.indexOf(s, pos); if (k < 0) { ok = false; break; } pos = k + s.length; }
        if (ok) {
          // Find the paragraph actually containing the first segment.
          const first = window.find((p) => T.bare(p.text).includes(segs[0])) || paras[i];
          return { ok: true, sourceId: src.id, sourceTitle: src.title, paraId: src.id + "-" + first.id, unit: first.unit };
        }
      }
    }
    return { ok: false };
  };

  /** Check an arbitrary quoted string (e.g. inside a tutor answer). */
  T.findInSources = function (str, sources) {
    const b = T.bare(str);
    if (b.length < 8) return null;
    for (const src of sources || []) for (const p of src.paragraphs) if (T.bare(p.text).includes(b)) return { sourceId: src.id, para: p };
    return false;
  };

  /* ---------- BM25 ---------- */
  const STOP = new Set("a an and are as at be but by for from had has have he her hers him his i if in into is it its me my no nor not of on or our she so than that the thee their them then there these they thine this thou thy to was we were what when which who whom why will with would ye you your yours do did does doth hath art shall should could can may".split(" "));
  T.tokens = function (s) {
    return T.bare(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
  };
  function stem(w) {
    if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
    if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
    if (w.length > 4 && w.endsWith("es")) return w.slice(0, -2);
    if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
    if (w.length > 4 && w.endsWith("eth")) return w.slice(0, -3);
    if (w.length > 4 && w.endsWith("est")) return w.slice(0, -3);
    return w;
  }
  T.Index = function (docs) {
    this.docs = docs;
    this.tf = docs.map((d) => { const m = new Map(); for (const t of T.tokens(d.title + " " + d.text)) m.set(t, (m.get(t) || 0) + 1); return m; });
    this.len = this.tf.map((m) => { let n = 0; m.forEach((v) => (n += v)); return n; });
    this.avg = this.len.reduce((a, b) => a + b, 0) / (this.len.length || 1);
    this.df = new Map();
    for (const m of this.tf) for (const t of m.keys()) this.df.set(t, (this.df.get(t) || 0) + 1);
  };
  T.Index.prototype.search = function (query, k, filter) {
    const q = [...new Set(T.tokens(query))];
    const N = this.docs.length, k1 = 1.4, b = 0.7;
    const scored = [];
    for (let i = 0; i < N; i++) {
      if (filter && !filter(this.docs[i])) continue;
      let s = 0;
      for (const t of q) {
        const f = this.tf[i].get(t); if (!f) continue;
        const df = this.df.get(t) || 0;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * this.len[i] / this.avg));
      }
      if (s > 0) scored.push({ doc: this.docs[i], score: s * (this.docs[i].boost || 1) });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, k || 10);
  };

  /** Build retrieval documents from everything known about a work. */
  T.corpus = function (work) {
    const ix = LS.idx(work), docs = [];
    const add = (d) => docs.push(d);
    for (const s of ix.sources) for (const p of s.paragraphs) {
      if (p.kind === "stage") continue;
      add({ kind: "text", id: s.id + "-" + p.id, title: (p.speaker || "") + " " + LS.unitLabel(work, p.unit), text: p.text,
        cite: { source: s.title, unit: LS.unitLabel(work, p.unit), speaker: p.speaker, approx: p.approxLine }, link: LS.link("text", s.id + "-" + p.id), boost: 1 });
    }
    const ov = work.overview || {};
    (ov.synopsis || []).forEach((t, i) => add({ kind: "note", id: "synopsis-" + i, title: "Synopsis", text: t, link: LS.link("overview"), boost: 1.1 }));
    (ov.context || []).forEach((c, i) => add({ kind: "note", id: "context-" + i, title: "Context: " + c.heading, text: c.body, link: LS.link("overview"), basis: "context" }));
    (ov.significance || []).forEach((c, i) => add({ kind: "note", id: "signif-" + i, title: "Significance: " + c.heading, text: c.body, link: LS.link("overview"), basis: "interpretation" }));
    if (work.author) add({ kind: "note", id: "author", title: "Author: " + work.author.name, text: [].concat(work.author.bio || []).join(" "), link: LS.link("overview"), basis: "context" });
    for (const c of work.characters || []) add({ kind: "note", id: "char-" + c.id, title: "Character: " + c.name, text: [c.role, c.summary, (c.personality || []).join(" "), (c.motivations || []).join(" "), (c.conflicts || []).join(" "), c.development].join(" "), link: LS.link("characters", c.id), boost: 1.15 });
    for (const t of work.themes || []) add({ kind: "note", id: "theme-" + t.id, title: "Theme: " + t.name, text: t.summary + " " + (t.development || []).map((d) => d.note).join(" "), link: LS.link("themes", t.id), basis: "interpretation", boost: 1.1 });
    for (const e of work.events || []) add({ kind: "note", id: "event-" + e.id, title: "Event: " + e.title, text: [e.description, e.significance, e.when].join(" "), link: LS.link("story", e.id), boost: 1.1 });
    for (const u of (work.structure && work.structure.units) || []) if (u.summary) add({ kind: "note", id: "unit-" + u.id, title: u.label + (u.title ? ": " + u.title : ""), text: [u.summary, u.explanation, u.significance].join(" "), link: LS.link("scenes", u.id), boost: 1.1 });
    for (const sec of (work.analysis && work.analysis.sections) || []) for (const it of sec.items) add({ kind: "note", id: "an-" + sec.id + "-" + it.name, title: sec.title + ": " + it.name, text: [it.body, it.critic, it.work].filter(Boolean).join(" "), link: LS.link("analysis", sec.id), basis: it.basis });
    for (const q of work.quotes || []) add({ kind: "note", id: "quote-" + q.id, title: "Quotation (" + (q.speaker || "") + ")", text: q.text + " " + q.context + " " + q.significance, link: LS.link("quotes", q.id), boost: 1.05 });
    return docs;
  };

  /* ---------- Structure detection for uploaded texts ---------- */
  const HEADINGS = {
    novel: /^\s*(chapter|book|part|letter)\s+([0-9]+|[ivxlcdm]+|[a-z-]+)\b[.:]?.{0,80}$/i,
    play: /^\s*(act|scene|prologue|epilogue|chorus)\b.{0,60}$/i,
    epic: /^\s*(book|canto|part)\s+([0-9]+|[ivxlcdm]+|[a-z-]+)\b.{0,60}$/i,
    poem: /^\s*(part|section|canto)?\s*([ivxlcdm]+|[0-9]+)\.?\s*$/i,
    "short-story": /^\s*(part\s+)?([0-9]+|[ivxlcdm]+)\.?\s*$/i,
  };
  T.detectStructure = function (raw, genre) {
    const lines = String(raw).replace(/\r\n?/g, "\n").split("\n");
    const re = HEADINGS[genre] || HEADINGS.novel;
    const units = [];
    let cur = null, buf = [], paraIx = 0;
    const paragraphs = [];
    const flush = () => {
      const t = buf.join(" ").replace(/\s+/g, " ").trim();
      if (t) { paraIx++; paragraphs.push({ id: "p" + paraIx, unit: cur ? cur.id : "u0", speaker: null, kind: "speech", lyric: null, approxLine: null, text: t }); }
      buf = [];
    };
    for (const line of lines) {
      const s = line.trim();
      if (re.test(s) && s.length < 90) {
        flush();
        cur = { id: "u" + (units.length + 1), label: s.replace(/\s+/g, " "), type: "section" };
        units.push(cur);
        continue;
      }
      if (!s) { flush(); continue; }
      buf.push(s);
    }
    flush();
    if (paragraphs.some((p) => p.unit === "u0")) units.unshift({ id: "u0", label: genre === "poem" ? "Opening" : "Front matter / opening", type: "section" });
    // Poems without headings: stanzas become units.
    if (units.length <= 1 && (genre === "poem")) {
      units.length = 0;
      paragraphs.forEach((p, i) => { const id = "s" + (i + 1); units.push({ id, label: "Stanza " + (i + 1), type: "stanza" }); p.unit = id; });
    }
    if (!units.length) units.push({ id: "u0", label: "Whole text", type: "section" });
    return { units, paragraphs };
  };

  /** Highlight query terms in a text node container (safe: works on text only). */
  T.highlight = function (text, query) {
    const frag = document.createDocumentFragment();
    const q = T.norm(query).trim();
    if (!q) { frag.appendChild(document.createTextNode(text)); return frag; }
    const words = q.split(" ").filter((w) => w.length > 2).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (!words.length) { frag.appendChild(document.createTextNode(text)); return frag; }
    const re = new RegExp("(" + words.join("|") + ")", "gi");
    let last = 0, m;
    while ((m = re.exec(text))) {
      frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      const mk = document.createElement("mark"); mk.textContent = m[0]; frag.appendChild(mk);
      last = m.index + m[0].length;
    }
    frag.appendChild(document.createTextNode(text.slice(last)));
    return frag;
  };
})();
