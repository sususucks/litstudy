/* Literature Tutor. Retrieves the most relevant source passages and study notes for each question,
   asks Claude to answer only from them (when the viewer allows it), separates textual facts from
   interpretation, and checks every quotation in the answer against the source text.
   Without Claude it still answers with the retrieved evidence. */
(function () {
  const LS = window.LitScope, h = LS.h;
  let samplePromise = null;
  const indexes = {};

  const T = (LS.tutor = {
    available() {
      if (!samplePromise) {
        samplePromise = (window.claude && typeof window.claude.use === "function")
          ? window.claude.use("sample").catch(() => null)
          : Promise.resolve(null);
      }
      return samplePromise.then((s) => !!s);
    },
    sample() { return T.available().then(() => samplePromise); },
    index(w) {
      const key = w.id + ":" + LS.idx(w).sources.map((s) => s.id).join(",");
      if (!indexes[key]) indexes[key] = new LS.text.Index(LS.text.corpus(w));
      return indexes[key];
    },
    retrieve(w, query, unit) {
      const idx = T.index(w);
      const filter = unit ? (d) => d.kind !== "text" || (LS.idx(w).paragraphs[d.id] || {}).unit === unit : null;
      const hits = idx.search(query, 40, filter);
      const text = hits.filter((x) => x.doc.kind === "text").slice(0, 9);
      const notes = hits.filter((x) => x.doc.kind === "note").slice(0, 7);
      return { text, notes };
    },
  });

  const RULES = (w) => [
    `You are LitScope's literature tutor, helping a first-year BA English Honours student study ${w.title}${w.author ? " by " + w.author.name : ""}.`,
    "Answer ONLY from the MATERIAL below. It contains passages of the source text (tagged T1, T2, ...) and study notes (tagged N1, N2, ...).",
    "Rules:",
    "1. Support every factual claim about the work (what happens, who says or does what, where) with a citation tag in square brackets, e.g. [T3] or [N2].",
    "2. Put words in quotation marks ONLY if they appear word for word in a T passage, and cite that passage. Never paraphrase inside quotation marks. Never quote critics.",
    "3. Never invent events, characters, quotations, line numbers or critics. If the material does not answer the question, say so plainly and suggest which part of the work to read.",
    "4. Structure the answer with these exact headings, in this order:",
    "## From the text",
    "(what the text itself shows, with citations)",
    "## Interpretation",
    "(readings, arguments and your own analysis; mark these as interpretation; name a critic only if a N note names them)",
    "5. Be clear and concise: 120 to 280 words unless the student asks for more. Use British spelling. Use short paragraphs or '-' bullets; no tables.",
  ].join("\n");

  function material(w, r) {
    const lines = [];
    r.text.forEach((x, i) => { const c = x.doc.cite || {}; x.tag = "T" + (i + 1); lines.push(`[${x.tag}] (${c.source || "Source"}; ${c.unit || ""}${c.approx ? ", approx. line " + c.approx : ""}${c.speaker ? "; speaker: " + c.speaker : ""})\n${x.doc.text}`); });
    r.notes.forEach((x, i) => { x.tag = "N" + (i + 1); lines.push(`[${x.tag}] (Study notes: ${x.doc.title}${x.doc.basis ? "; basis: " + x.doc.basis : ""})\n${x.doc.text}`); });
    return lines.join("\n\n");
  }

  /** Render a tutor answer safely: headings, bullets, **bold**, citation tags and quotation checks. */
  function renderAnswer(w, text, r) {
    const tags = {};
    [...r.text, ...r.notes].forEach((x) => (tags[x.tag] = x));
    const root = h("div", { class: "answer" });
    let list = null;
    const sources = LS.idx(w).sources;
    for (const raw of String(text).split("\n")) {
      const line = raw.trim();
      if (!line) { list = null; continue; }
      const hm = line.match(/^#{1,4}\s*(.+)$/);
      if (hm) {
        list = null;
        const title = hm[1].replace(/\*+/g, "");
        const basis = /interpret/i.test(title) ? "interpretation" : /text/i.test(title) ? "text" : null;
        root.append(h("h4", null, title, basis ? LS.basisBadge(basis) : null));
        continue;
      }
      const bm = line.match(/^[-*•]\s+(.+)$/);
      if (bm) { if (!list) { list = h("ul"); root.append(list); } list.append(h("li", null, inline(bm[1]))); continue; }
      list = null;
      root.append(h("p", null, inline(line)));
    }
    return root;
    function inline(s) {
      const frag = document.createDocumentFragment();
      // Split on citation tags and quoted passages.
      const re = /(\[(?:[TN]\d+)(?:\s*,\s*[TN]\d+)*\])|(“[^”]{6,}”|"[^"]{6,}")|(\*\*[^*]+\*\*)/g;
      let last = 0, m;
      while ((m = re.exec(s))) {
        frag.append(document.createTextNode(s.slice(last, m.index)));
        if (m[1]) {
          for (const tag of m[1].slice(1, -1).split(/\s*,\s*/)) {
            const x = tags[tag];
            frag.append(x ? h("a", { class: "cite", href: x.doc.link, title: x.doc.kind === "text" ? LS.text.trim(x.doc.text, 160) : x.doc.title }, tag) : h("span", { class: "cite", title: "Unknown citation" }, tag + "?"));
          }
        } else if (m[2]) {
          const inner = m[2].slice(1, -1);
          frag.append(document.createTextNode(m[2]));
          const found = LS.text.findInSources(inner, sources);
          if (found) frag.append(h("a", { class: "qcheck ok", href: LS.link("text", found.sourceId + "-" + found.para.id), title: "Found word for word in the source text" }, "✓ in text"));
          else if (found === false) frag.append(h("span", { class: "qcheck no", title: "These words were not found in the loaded source text. Treat as paraphrase, not quotation." }, "not in text"));
        } else if (m[3]) frag.append(h("strong", null, m[3].slice(2, -2)));
        last = m.index + m[0].length;
      }
      frag.append(document.createTextNode(s.slice(last)));
      return frag;
    }
  }

  function evidenceList(w, r, open) {
    return h("details", { class: "exp", open: !!open },
      h("summary", null, h("span", { class: "sum-title small" }, "Passages consulted (" + (r.text.length + r.notes.length) + ")")),
      h("div", { class: "exp-body" }, h("ol", { class: "evidence", style: { paddingLeft: "20px", margin: 0 } },
        r.text.map((x) => h("li", null, h("a", { href: x.doc.link }, (x.tag ? "[" + x.tag + "] " : "") + (x.doc.cite.speaker || "") + " · " + x.doc.cite.unit + (x.doc.cite.approx ? " · ≈" + x.doc.cite.approx : "")), h("div", { class: "muted" }, LS.text.trim(x.doc.text, 260)))),
        r.notes.map((x) => h("li", null, h("a", { href: x.doc.link }, (x.tag ? "[" + x.tag + "] " : "") + x.doc.title), x.doc.basis ? [" ", LS.basisBadge(x.doc.basis)] : null)))));
  }

  const ERR = {
    not_granted: "Claude is turned off for this page, so the tutor shows the matching passages instead.",
    sampling_disabled: "Claude is not available for this account. The tutor shows the matching passages instead.",
    rate_limited: "Too many questions in a short time. Wait a little, then ask again.",
    session_expired: "Your session has expired. Sign in again to use the tutor.",
    refused: "Claude declined to answer this. Try rephrasing the question.",
    prompt_too_large: "The question and material were too long. Ask about a smaller part of the work.",
  };
  const PERMANENT = new Set(["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed"]);

  /** Feedback on an exam draft (used by Exam Preparation). */
  T.feedback = async function (w, item, draft, out) {
    const sample = await T.sample();
    if (!sample) { LS.clear(out).append(h("p", { class: "note small" }, "The tutor needs Claude, which is not available in this view.")); return; }
    const r = T.retrieve(w, item.q + " " + (item.points || item.outline || []).join(" "));
    const quoteRefs = (item.refs || []).map((id) => LS.idx(w).quotes[id]).filter(Boolean).map((q) => "- \"" + q.text + "\" (" + q.speaker + ", " + LS.unitLabel(w, q.unit) + ")").join("\n");
    const prompt = RULES(w) + "\n\nTASK: Give feedback on a student's draft exam answer. Use these headings instead of the ones above: '## Strengths', '## Gaps and corrections', '## Next step'. Flag any claim in the draft that the material contradicts or does not support. Do not rewrite the whole answer. Under 220 words.\n\nQUESTION: " + item.q +
      "\n\nMARKING GUIDANCE (points a good answer covers):\n" + (item.points || item.outline || []).map((p) => "- " + p).join("\n") + (quoteRefs ? "\n\nUSEFUL QUOTATIONS:\n" + quoteRefs : "") +
      "\n\nMATERIAL:\n" + material(w, r) + "\n\nSTUDENT DRAFT:\n" + draft.slice(0, 6000);
    LS.clear(out).append(h("div", { class: "thinking" }, "Reading your draft", h("i"), h("i"), h("i")));
    try {
      const res = await sample(prompt, { cache: false, onText: ({ text }) => { LS.clear(out).append(h("div", { class: "msg bot" }, renderAnswer(w, text, r))); } });
      LS.clear(out).append(h("div", { class: "msg bot" }, renderAnswer(w, res.text, r)));
    } catch (e) {
      LS.clear(out).append(h("p", { class: "note warn small" }, ERR[e && e.code] || "The tutor could not answer just now. Try again in a moment."));
    }
  };

  LS.registerView("tutor", {
    title: "Literature Tutor",
    render(host, w) {
      const ix = LS.idx(w);
      host.append(h("header", { class: "view-head" },
        h("div", { class: "eyebrow" }, "Literature tutor"),
        h("h1", null, "Ask about " + w.title),
        h("p", { class: "lede" }, "Answers are built only from this work's source text and study notes. Each claim is cited, textual facts are kept apart from interpretation, and any words in quotation marks are checked against the text.")));
      const banner = h("div", { class: "note info small" }, h("span", { class: "thinking" }, "Checking whether Claude is available", h("i"), h("i"), h("i")));
      host.append(banner);
      if (!ix.sources.length && !(w.characters || []).length) { host.append(LS.empty("Nothing to answer from yet", "Upload a source text for this work so the tutor has material to ground its answers in.", h("a", { class: "btn primary", href: LS.link("library") }, "Upload a source text"))); return {}; }

      const units = (w.structure && w.structure.units) || [];
      const focus = h("select", { class: "field", id: "tutor-focus" }, h("option", { value: "" }, "Whole work"), units.map((u) => h("option", { value: u.id }, u.label)));
      const suggestions = w.tutorSuggestions || [
        "Summarise what happens in the opening section.",
        "Who are the main characters, and how are they related?",
        "What are the most important themes, with evidence?",
        "Which passages would be useful for an essay on the ending?",
      ];
      const chat = h("div", { class: "chat", "aria-live": "polite" });
      const ta = h("textarea", { class: "field", id: "tutor-q", rows: "2", placeholder: "Ask a question about the work…", onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } } });
      const askBtn = h("button", { class: "btn primary", onclick: () => send() }, "Ask");
      const stopBtn = h("button", { class: "btn", hidden: true, onclick: () => ctl && ctl.abort() }, "Stop");
      host.append(
        h("div", { class: "row" }, h("label", { class: "small muted", for: "tutor-focus" }, "Focus"), focus,
          h("button", { class: "btn ghost sm", onclick: () => { turns.length = 0; LS.clear(chat); intro(); } }, "Clear conversation")),
        chat,
        h("div", { class: "composer" }, h("label", { class: "sr-only", for: "tutor-q" }, "Your question"), ta, askBtn, stopBtn));

      const turns = [];
      let ctl = null, live = null;
      function intro() {
        chat.append(h("div", { class: "msg bot" }, h("div", { class: "answer" },
          h("p", null, "Ask about events, characters, themes, language or critical debates. Try one of these:"),
          suggestions.length ? h("div", { class: "chips" }, suggestions.map((s) => h("button", { class: "chip", onclick: () => { ta.value = s; send(); } }, s))) : null)));
      }
      intro();

      T.available().then((ok) => {
        live = ok;
        LS.clear(banner).append(ok
          ? h("span", null, h("strong", null, "Claude is available. "), "Your first question will ask your permission to use Claude, which uses your own Claude account.")
          : h("span", null, h("strong", null, "Evidence mode. "), "Claude is not available in this view (for example, when the page is opened as a local file). The tutor will show the most relevant passages and study notes for your question instead of writing an answer."));
      });

      async function send() {
        const q = ta.value.trim();
        if (!q) return;
        ta.value = "";
        chat.append(h("div", { class: "msg user" }, q));
        const prior = turns.slice(-2).map((t) => t.q).join(" ");
        const r = T.retrieve(w, q + " " + prior, focus.value || null);
        const bubble = h("div", { class: "msg bot" });
        chat.append(bubble);
        bubble.scrollIntoView({ block: "nearest" });
        const sample = live ? await T.sample() : null;
        if (!sample) { offline(bubble, r, q); return; }
        material(w, r);
        const history = turns.slice(-3).map((t) => "Student: " + t.q + "\nTutor: " + LS.text.trim(t.a, 900)).join("\n\n");
        const prompt = RULES(w) + (focus.value ? "\n\nThe student is focusing on: " + LS.unitLabel(w, focus.value) + "." : "") +
          "\n\nMATERIAL:\n" + material(w, r) + (history ? "\n\nEARLIER IN THIS CONVERSATION (for context only; cite the MATERIAL, not this):\n" + history : "") +
          "\n\nSTUDENT'S QUESTION:\n" + q;
        const out = h("div", null, h("span", { class: "thinking" }, "Reading the text", h("i"), h("i"), h("i")));
        bubble.append(out);
        ctl = new AbortController();
        askBtn.disabled = true; stopBtn.hidden = false;
        try {
          const res = await sample(prompt, { cache: false, signal: ctl.signal, onText: ({ text }) => { LS.clear(out).append(renderAnswer(w, text, r)); } });
          LS.clear(out).append(renderAnswer(w, res.text, r));
          if (res.truncated) out.append(h("p", { class: "small muted" }, "The answer was cut short. Ask a narrower question for the rest."));
          bubble.append(evidenceList(w, r));
          turns.push({ q, a: res.text });
        } catch (e) {
          const code = e && e.code;
          if (code === "cancelled") { if (e.text) { LS.clear(out).append(renderAnswer(w, e.text, r), h("p", { class: "small muted" }, "Stopped.")); } else LS.clear(out).append(h("p", { class: "small muted" }, "Stopped.")); }
          else if (PERMANENT.has(code)) { live = false; LS.clear(bubble); offline(bubble, r, q, ERR[code]); }
          else { if (e && e.text) LS.clear(out).append(renderAnswer(w, e.text, r)); out.append(h("p", { class: "note warn small" }, ERR[code] || "The tutor was interrupted. Ask again to retry.")); bubble.append(evidenceList(w, r)); }
        } finally { askBtn.disabled = false; stopBtn.hidden = true; ctl = null; }
      }

      function offline(bubble, r, q, why) {
        if (!r.text.length && !r.notes.length) {
          bubble.append(h("div", { class: "answer" }, h("p", null, "Nothing in this work's text or notes matches that question. Try different words, such as a character's name or a key phrase.")));
          return;
        }
        r.text.forEach((x, i) => (x.tag = "T" + (i + 1)));
        r.notes.forEach((x, i) => (x.tag = "N" + (i + 1)));
        bubble.append(h("div", { class: "answer" },
          why ? h("p", { class: "small muted" }, why) : null,
          h("h4", null, "Most relevant study notes", LS.basisBadge("interpretation")),
          r.notes.length ? h("ul", null, r.notes.slice(0, 4).map((x) => h("li", null, h("a", { href: x.doc.link }, h("strong", null, x.doc.title)), " — " + LS.text.trim(x.doc.text, 320)))) : h("p", { class: "muted" }, "No notes match."),
          h("h4", null, "Most relevant passages of the text", LS.basisBadge("text")),
          r.text.length ? h("ul", null, r.text.slice(0, 5).map((x) => h("li", null, h("a", { href: x.doc.link }, (x.doc.cite.speaker ? x.doc.cite.speaker + ", " : "") + x.doc.cite.unit + (x.doc.cite.approx ? " (≈ l. " + x.doc.cite.approx + ")" : "")), ": ", LS.text.highlight(LS.text.trim(x.doc.text, 420), q)))) : h("p", { class: "muted" }, "No passages match.")));
      }
      return { destroy() { if (ctl) ctl.abort(); } };
    },
  });
})();
