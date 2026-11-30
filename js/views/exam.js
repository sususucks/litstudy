/* Exam Preparation: question bank, reference-to-context drills, flashcards (Leitner boxes),
   generated quizzes and active-recall exercises. Everything is generated from the work's data,
   so it works for any work package. */
(function () {
  const LS = window.LitScope, h = LS.h;

  LS.registerView("exam", {
    title: "Exam Preparation",
    render(host, w, selId) {
      host.append(h("header", { class: "view-head" },
        h("div", { class: "eyebrow" }, "Exam preparation"),
        h("h1", null, "Revise actively"),
        h("p", { class: "lede" }, "Practise answers, drill quotations, and test yourself. Every exercise is built from the work's own data and links back to the text.")));
      const tabs = [["questions", "Exam questions"], ["rtc", "Reference to context"], ["cards", "Flashcards"], ["quiz", "Quiz"], ["recall", "Active recall"]];
      let tab = tabs.some((t) => t[0] === selId) ? selId : LS.store.get("exam.tab", "questions");
      const bar = h("div", { class: "tabs", role: "tablist" });
      const body = h("div", { class: "stack" });
      host.append(bar, body);
      function drawTabs() {
        LS.clear(bar);
        tabs.forEach(([k, l]) => bar.append(h("button", { role: "tab", "aria-selected": String(k === tab), onclick: () => { tab = k; LS.store.set("exam.tab", k); history.replaceState(null, "", LS.link("exam", k)); drawTabs(); draw(); } }, l)));
      }
      function draw() { LS.clear(body); ({ questions, rtc, cards, quiz, recall })[tab](body, w); }
      drawTabs(); draw();
      return { update(id) { if (tabs.some((t) => t[0] === id)) { tab = id; drawTabs(); draw(); } } };
    },
  });

  /* ---------- Exam questions ---------- */
  function questions(body, w) {
    const ex = w.exam || {};
    if (!(ex.short || []).length && !(ex.long || []).length) { body.append(LS.empty("No exam questions yet", "Add short and long questions to the work package, or ask the tutor to suggest some.")); return; }
    let kind = LS.store.get("exam.kind", "short");
    const seg = h("div", { class: "seg", role: "group" },
      h("button", { "aria-pressed": String(kind === "short"), onclick: () => set("short") }, "Short answer (" + (ex.short || []).length + ")"),
      h("button", { "aria-pressed": String(kind === "long"), onclick: () => set("long") }, "Long answer / essay (" + (ex.long || []).length + ")"));
    const list = h("div", { class: "panel" });
    body.append(h("div", { class: "row", style: { justifyContent: "space-between" } }, seg,
      h("span", { class: "small muted" }, "Plan your answer first, then reveal the guidance and compare.")), list);
    function set(k) { kind = k; LS.store.set("exam.kind", k); seg.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String((i === 0) === (k === "short")))); fill(); }
    function fill() {
      LS.clear(list);
      const done = new Set(LS.store.get("exam.done." + w.id, []));
      (ex[kind] || []).forEach((item, i) => {
        const key = kind + i;
        const pts = item.points || item.outline || [];
        const guide = h("div", { class: "stack-sm", hidden: true },
          h("div", { class: "row" }, h("h3", { class: "sub" }, kind === "short" ? "Points to cover" : "Suggested essay plan"), LS.basisBadge("interpretation")),
          h(kind === "short" ? "ul" : "ol", null, pts.map((p) => h("li", null, LS.rich(p)))),
          (item.refs || []).length ? h("div", { class: "stack-sm" }, h("span", { class: "small muted" }, "Evidence to use"), h("div", { class: "chips" }, item.refs.map((r) => LS.chip(w, "quote", r)))) : null);
        const draft = h("textarea", { class: "field", id: "draft-" + w.id + "-" + key, rows: "4", placeholder: "Draft your answer or plan here (kept in this browser only)", hidden: true, oninput: (e) => LS.store.set("draft." + w.id + "." + key, e.target.value) });
        draft.value = LS.store.get("draft." + w.id + "." + key, "");
        const fb = h("div", { class: "stack-sm" });
        const tutorBtn = h("button", { class: "btn sm", hidden: true, onclick: async () => {
          if (!draft.value.trim()) { LS.toast("Write a draft first"); return; }
          LS.tutor.feedback(w, item, draft.value, fb);
        } }, "Ask the tutor for feedback");
        LS.tutor && LS.tutor.available().then((ok) => { tutorBtn.hidden = !ok || draft.hidden; tutorBtn.dataset.ok = ok ? "1" : ""; });
        list.append(h("div", { class: "qa" },
          h("div", { class: "row", style: { justifyContent: "space-between", alignItems: "flex-start" } },
            h("p", { class: "q" }, h("span", { class: "muted tnum" }, (i + 1) + ". "), item.q),
            h("label", { class: "row small muted", style: { gap: "5px", flex: "none" } }, h("input", { type: "checkbox", checked: done.has(key), onchange: (e) => { e.target.checked ? done.add(key) : done.delete(key); LS.store.set("exam.done." + w.id, [...done]); } }), "Practised")),
          h("div", { class: "row" },
            h("button", { class: "btn sm", onclick: (e) => { guide.hidden = !guide.hidden; e.currentTarget.textContent = guide.hidden ? "Show answer guidance" : "Hide guidance"; } }, "Show answer guidance"),
            h("button", { class: "btn sm ghost", onclick: () => { draft.hidden = !draft.hidden; tutorBtn.hidden = draft.hidden || !tutorBtn.dataset.ok; if (!draft.hidden) draft.focus(); } }, "Write a draft"),
            tutorBtn),
          draft, fb, guide));
      });
    }
    fill();
  }

  /* ---------- Reference to context ---------- */
  function rtc(body, w) {
    const qs = (w.quotes || []).filter((q) => q.context);
    if (!qs.length) { body.append(LS.empty("No quotations to drill", "Reference-to-context drills are built from the quotation library.")); return; }
    const order = LS.shuffle(qs.map((q) => q.id));
    let i = 0;
    const card = h("div", { class: "panel stack" });
    body.append(h("p", { class: "small muted" }, "A common examination format: identify the speaker and the situation, explain the meaning, and comment on the significance. Answer aloud or on paper, then reveal."), card);
    function show() {
      const q = LS.idx(w).quotes[order[i % order.length]];
      const ans = h("div", { class: "stack-sm", hidden: true },
        h("dl", { class: "kv" },
          h("dt", null, "Speaker"), h("dd", null, (LS.idx(w).characters[q.speaker] || {}).name || q.speaker),
          h("dt", null, "Where"), h("dd", null, LS.unitLabel(w, q.unit) + (q.ref ? " · " + LS.locate(w, q.ref) : "")),
          h("dt", null, "Situation"), h("dd", null, q.context),
          h("dt", null, "Significance"), h("dd", null, q.significance)),
        LS.chips(w, "theme", q.themes));
      LS.clear(card).append(
        h("div", { class: "row", style: { justifyContent: "space-between" } }, h("span", { class: "eyebrow" }, "Passage " + ((i % order.length) + 1) + " of " + order.length), LS.verifiedBadge(q)),
        h("blockquote", { class: "cloze", style: { margin: 0 } }, "“" + q.text + "”"),
        h("ol", { class: "small muted", style: { margin: 0, paddingLeft: "18px" } }, h("li", null, "Who speaks, and to whom?"), h("li", null, "What is happening at this point?"), h("li", null, "What does it mean, and why does it matter?")),
        h("div", { class: "row" },
          h("button", { class: "btn primary", onclick: (e) => { ans.hidden = !ans.hidden; e.currentTarget.textContent = ans.hidden ? "Reveal answer" : "Hide answer"; } }, "Reveal answer"),
          h("button", { class: "btn", onclick: () => { i++; show(); } }, "Next passage →")),
        ans);
    }
    show();
  }

  /* ---------- Flashcards with Leitner boxes ---------- */
  function decks(w) {
    const ix = LS.idx(w);
    const d = {};
    if ((w.characters || []).length) d.characters = { label: "Characters", cards: w.characters.filter((c) => c.summary).map((c) => ({ id: "c-" + c.id, front: c.name, frontLabel: "Who is this?", back: c.role, extra: c.summary })) };
    if ((w.quotes || []).length) d.quotes = { label: "Who said it?", cards: w.quotes.map((q) => ({ id: "q-" + q.id, front: "“" + q.text + "”", frontLabel: "Who says this, and when?", back: ((ix.characters[q.speaker] || {}).name || q.speaker) + " · " + LS.unitLabel(w, q.unit) + (q.ref ? " (" + LS.locate(w, q.ref) + ")" : ""), extra: q.context + " " + q.significance })) };
    if ((w.events || []).length) d.events = { label: "Events", cards: w.events.map((e) => ({ id: "e-" + e.id, front: e.title, frontLabel: "What happens, where and why does it matter?", back: e.description, extra: LS.unitLabel(w, e.unit) + (e.ref ? " · " + LS.locate(w, e.ref) : "") + ". " + (e.significance || "") })) };
    const units = ((w.structure && w.structure.units) || []).filter((u) => u.summary);
    if (units.length) d.units = { label: (w.structure.navLabel || "Sections"), cards: units.map((u) => ({ id: "u-" + u.id, front: u.label + (u.span ? " · " + LS.locate(w, u.span) : ""), frontLabel: "Summarise this section", back: u.title || "", extra: u.summary })) };
    if ((w.glossary || []).length) d.terms = { label: "Terms", cards: w.glossary.map((g) => ({ id: "g-" + g.term, front: g.term, frontLabel: "Define", back: g.def })) };
    const saved = LS.savedQuotes.get(w);
    d.saved = { label: "My saved quotations", cards: (w.quotes || []).filter((q) => saved.has(q.id)).map((q) => ({ id: "q-" + q.id, front: "“" + q.text + "”", frontLabel: "Who says this, and when?", back: ((ix.characters[q.speaker] || {}).name || q.speaker) + " · " + LS.unitLabel(w, q.unit), extra: q.significance })) };
    return d;
  }
  function cards(body, w) {
    const D = decks(w);
    let deck = D[LS.store.get("cards.deck", "quotes")] ? LS.store.get("cards.deck", "quotes") : Object.keys(D)[0];
    const boxesKey = "cards.boxes." + w.id;
    const boxes = LS.store.get(boxesKey, {});
    const sel = h("select", { class: "field", id: "deck-pick", onchange: (e) => { deck = e.target.value; LS.store.set("cards.deck", deck); start(); } }, Object.entries(D).map(([k, v]) => h("option", { value: k, selected: k === deck }, v.label + " (" + v.cards.length + ")")));
    const stats = h("span", { class: "small muted" });
    const stage = h("div", { class: "stack" });
    body.append(h("div", { class: "row", style: { justifyContent: "space-between" } }, h("div", { class: "row" }, h("label", { for: "deck-pick", class: "small muted" }, "Deck"), sel), stats), stage);
    let queue = [], cur = null, flipped = false;
    function start() {
      const cs = D[deck].cards;
      queue = LS.shuffle(cs.slice()).sort((a, b) => (boxes[a.id] || 1) - (boxes[b.id] || 1));
      next();
    }
    function updateStats() {
      const cs = D[deck].cards;
      const m = cs.filter((c) => (boxes[c.id] || 1) >= 3).length;
      stats.textContent = cs.length ? m + " of " + cs.length + " mastered · box 1 = new or missed, box 3 = mastered" : "";
    }
    function next() {
      updateStats();
      LS.clear(stage);
      if (!D[deck].cards.length) { stage.append(LS.empty("This deck is empty", deck === "saved" ? "Add quotations with “Add to flashcards” in the Quotation Library." : "No cards in this deck.")); return; }
      if (!queue.length) { stage.append(LS.empty("Round complete", "You have been through every card in this deck.", h("button", { class: "btn primary", onclick: start }, "Start another round"))); return; }
      cur = queue.shift(); flipped = false;
      const box = boxes[cur.id] || 1;
      const fc = h("div", { class: "flashcard", tabindex: "0", role: "button", "aria-label": "Flashcard. Press to turn over.", onclick: flip, onkeydown: (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); } } },
        h("div", { class: "inner" },
          h("div", { class: "face front" }, h("span", { class: "eyebrow fc-label" }, cur.frontLabel + " · box " + box), h("div", { class: "fc-main" }, cur.front), h("span", { class: "small muted" }, "Recall the answer, then select the card to check.")),
          h("div", { class: "face back" }, h("span", { class: "eyebrow fc-label" }, "Answer"), h("div", { class: "fc-main", style: { fontSize: "18px" } }, cur.back), cur.extra ? h("p", { class: "small", style: { color: "var(--ink-2)" } }, cur.extra) : null)));
      const grade = h("div", { class: "row", hidden: true },
        h("button", { class: "btn", onclick: () => mark(1) }, "Missed it (back to box 1)"),
        h("button", { class: "btn primary", onclick: () => mark(Math.min(3, box + 1)) }, "Got it (box " + Math.min(3, box + 1) + ")"));
      stage.append(fc, grade, h("p", { class: "small muted" }, queue.length + " cards left in this round."));
      function flip() { flipped = !flipped; fc.classList.toggle("flipped", flipped); grade.hidden = !flipped; }
    }
    function mark(b) { boxes[cur.id] = b; LS.store.set(boxesKey, boxes); if (b === 1) queue.push(cur); next(); }
    start();
  }

  /* ---------- Quiz ---------- */
  function makeQuiz(w, n) {
    const ix = LS.idx(w), qs = [];
    const chars = (w.characters || []).filter((c) => c.presence !== "referenced");
    const units = (w.structure && w.structure.units) || [];
    const pick = (arr, k, not) => LS.shuffle(arr.filter((x) => x !== not)).slice(0, k);
    for (const q of LS.shuffle((w.quotes || []).slice()).slice(0, 5)) {
      const right = ix.characters[q.speaker]; if (!right) continue;
      const opts = LS.shuffle([right, ...pick(chars, 3, right)]);
      qs.push({ prompt: "Who says this?", body: "“" + q.text + "”", options: opts.map((c) => c.name), answer: opts.indexOf(right), explain: (right.name) + ", " + LS.unitLabel(w, q.unit) + (q.ref ? " (" + LS.locate(w, q.ref) + ")" : "") + ". " + q.context, link: LS.link("quotes", q.id) });
    }
    for (const e of LS.shuffle((w.events || []).filter((e) => ix.units[e.unit])).slice(0, 3)) {
      const right = ix.units[e.unit];
      const opts = LS.shuffle([right, ...pick(units, 3, right)]);
      qs.push({ prompt: e.mode === "enacted" ? "In which section is this staged?" : "In which section does the audience learn of this?", body: e.title, options: opts.map((u) => u.label), answer: opts.indexOf(right), explain: e.description, link: LS.link("story", e.id) });
    }
    const evs = (w.events || []).filter((e) => e.chrono != null);
    for (let k = 0; k < 2 && evs.length > 3; k++) {
      const [a, b] = LS.shuffle(evs.filter((e) => e.mode !== "enacted").concat(LS.shuffle(evs).slice(0, 4))).slice(0, 2);
      if (!a || !b || a === b || a.chrono === b.chrono) continue;
      const first = a.chrono < b.chrono ? 0 : 1;
      qs.push({ prompt: "Which happened first in story time?", body: "Not which is shown or told first: which actually happened first?", options: [a.title, b.title], answer: first, explain: (first === 0 ? a : b).title + " comes earlier in the story. " + (a.narrativeAt > b.narrativeAt === (first === 0) ? "Notice that it is revealed later in the text." : ""), link: LS.link("story", (first === 0 ? a : b).id) });
    }
    for (const e of LS.shuffle(evs.filter((e) => e.mode !== "enacted")).slice(0, 1)) {
      const modes = w.eventModes || {};
      const keys = Object.keys(modes);
      qs.push({ prompt: "How does the audience encounter this event?", body: e.title, options: keys.map((k) => modes[k].label), answer: keys.indexOf(e.mode), explain: e.description, link: LS.link("story", e.id) });
    }
    for (const c of LS.shuffle((w.characters || []).filter((c) => c.role)).slice(0, 2)) {
      const opts = LS.shuffle([c, ...pick(w.characters, 3, c)]);
      qs.push({ prompt: "Which character is this?", body: c.role, options: opts.map((x) => x.name), answer: opts.indexOf(c), explain: c.summary, link: LS.link("characters", c.id) });
    }
    return LS.shuffle(qs).slice(0, n);
  }
  function quiz(body, w) {
    let qs = makeQuiz(w, 10), i = 0, score = 0;
    const stage = h("div", { class: "panel stack" });
    body.append(stage);
    if (!qs.length) { LS.clear(stage).append(LS.empty("Not enough data for a quiz", "Add quotations, events and characters to this work.")); return; }
    function show() {
      LS.clear(stage);
      if (i >= qs.length) {
        const best = Math.max(score, LS.store.get("quiz.best." + w.id, 0)); LS.store.set("quiz.best." + w.id, best);
        stage.append(h("div", { class: "stack" }, h("h2", { class: "section-title" }, "You scored " + score + " out of " + qs.length),
          h("p", { class: "muted" }, "Best so far in this browser: " + best + ". Each new quiz draws different questions."),
          h("div", null, h("button", { class: "btn primary", onclick: () => { qs = makeQuiz(w, 10); i = 0; score = 0; show(); } }, "New quiz"))));
        return;
      }
      const q = qs[i];
      const fb = h("div", { class: "stack-sm" });
      const opts = q.options.map((o, k) => h("button", { class: "quiz-opt", onclick: () => answer(k) }, o));
      stage.append(
        h("div", { class: "progress", "aria-hidden": "true" }, h("span", { style: { width: (100 * i / qs.length) + "%" } })),
        h("div", { class: "row", style: { justifyContent: "space-between" } }, h("span", { class: "eyebrow" }, "Question " + (i + 1) + " of " + qs.length), h("span", { class: "small muted tnum" }, "Score " + score)),
        h("h3", { class: "sub", style: { fontSize: "16px" } }, q.prompt),
        h("p", { class: "cloze", style: { fontSize: "17px" } }, q.body),
        h("div", { class: "stack-sm" }, opts), fb);
      function answer(k) {
        opts.forEach((b, j) => { b.disabled = true; if (j === q.answer) b.classList.add("correct"); else if (j === k) b.classList.add("wrong"); });
        const ok = k === q.answer; if (ok) score++;
        fb.append(h("p", { class: "note " + (ok ? "info" : "warn") }, h("strong", null, ok ? "Correct. " : "Not quite. "), q.explain),
          h("div", { class: "row" }, h("button", { class: "btn primary", onclick: () => { i++; show(); } }, i + 1 < qs.length ? "Next question →" : "See score"), h("a", { class: "btn ghost", href: q.link }, "Look it up")));
      }
    }
    show();
  }

  /* ---------- Active recall ---------- */
  function recall(body, w) {
    const kinds = [["cloze", "Complete the quotation"], ["sequence", "Put events in order"], ["blurt", "Recall a section"]];
    let k = LS.store.get("recall.kind", "cloze");
    const seg = h("div", { class: "seg", role: "group" }, kinds.map(([id, l]) => h("button", { "aria-pressed": String(id === k), onclick: () => { k = id; LS.store.set("recall.kind", k); seg.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(kinds[i][0] === k))); run(); } }, l)));
    const stage = h("div", { class: "panel stack" });
    body.append(seg, stage);
    function run() { LS.clear(stage); ({ cloze, sequence, blurt })[k](stage, w); }
    run();
  }
  function cloze(stage, w) {
    const pool = (w.quotes || []).filter((q) => q._check && q._check.ok);
    if (!pool.length) { stage.append(LS.empty("No verified quotations", "Cloze exercises use only quotations found in the source text.")); return; }
    const q = pool[Math.floor(Math.random() * pool.length)];
    const words = q.text.split(/(\s+)/);
    const cands = words.map((t, i) => ({ t, i, c: t.replace(/[^A-Za-z'-]/g, "") })).filter((x) => x.c.length >= 5 && !/^(which|their|there|these|shall|would|thou|hath|that|with)$/i.test(x.c));
    const gaps = LS.shuffle(cands).slice(0, Math.min(2, cands.length)).map((x) => x.i);
    const inputs = [];
    const line = h("p", { class: "cloze" }, words.map((t, i) => {
      if (!gaps.includes(i)) return t;
      const clean = t.replace(/[^A-Za-z'-]/g, "");
      const inp = h("input", { type: "text", "aria-label": "Missing word", autocomplete: "off", style: { width: Math.max(6, clean.length + 1) + "ch" } });
      inp.dataset.ans = clean; inputs.push(inp);
      const tail = t.slice(t.indexOf(clean) + clean.length);
      return [t.slice(0, t.indexOf(clean)), inp, tail];
    }));
    const fb = h("div", { class: "stack-sm" });
    stage.append(h("span", { class: "eyebrow" }, "Fill the gaps from memory"), line,
      h("div", { class: "small muted" }, ((LS.idx(w).characters[q.speaker] || {}).name || q.speaker) + " · " + LS.unitLabel(w, q.unit)),
      h("div", { class: "row" }, h("button", { class: "btn primary", onclick: check }, "Check"), h("button", { class: "btn", onclick: () => { LS.clear(stage); cloze(stage, w); } }, "Another quotation")), fb);
    inputs[0] && setTimeout(() => inputs[0].focus(), 30);
    function check() {
      let right = 0;
      inputs.forEach((inp) => { const ok = LS.text.bare(inp.value) === LS.text.bare(inp.dataset.ans); inp.style.borderBottomColor = ok ? "var(--good)" : "var(--oxblood)"; if (ok) right++; });
      LS.clear(fb).append(h("p", { class: "note " + (right === inputs.length ? "info" : "warn") }, right + " of " + inputs.length + " correct."), LS.quoteCard(w, q, { compact: true }));
    }
  }
  function sequence(stage, w) {
    const evs = (w.events || []).filter((e) => e.chrono != null);
    if (evs.length < 4) { stage.append(LS.empty("Not enough events", "Sequencing needs at least four events.")); return; }
    let by = LS.store.get("seq.by", "chrono");
    const pick = LS.shuffle(evs).slice(0, 6);
    let order = LS.shuffle(pick.slice());
    const list = h("div", { class: "stack-sm" });
    const fb = h("div");
    const toggle = h("div", { class: "seg", role: "group" },
      h("button", { "aria-pressed": String(by === "chrono"), onclick: () => setBy("chrono") }, "Story order"),
      h("button", { "aria-pressed": String(by === "narrative"), onclick: () => setBy("narrative") }, "Order in the text"));
    function setBy(b) { by = b; LS.store.set("seq.by", b); toggle.querySelectorAll("button").forEach((x, i) => x.setAttribute("aria-pressed", String((i === 0) === (b === "chrono")))); LS.clear(fb); draw(); }
    const key = (e) => (by === "chrono" ? e.chrono : e.narrativeAt * 100 + e.chrono);
    function draw(checked) {
      LS.clear(list);
      const correct = pick.slice().sort((a, b) => key(a) - key(b));
      order.forEach((e, i) => list.append(h("div", { class: "seq-item" + (checked ? (correct[i] === e ? " ok" : " bad") : "") },
        h("span", { class: "n" }, String(i + 1)), h("span", null, e.title, checked && correct[i] !== e ? h("span", { class: "small muted" }, " (belongs at " + (correct.indexOf(e) + 1) + ")") : null),
        h("span", { class: "row", style: { gap: "4px" } },
          h("button", { class: "btn sm", "aria-label": "Move up", disabled: i === 0, onclick: () => { [order[i - 1], order[i]] = [order[i], order[i - 1]]; draw(); } }, "↑"),
          h("button", { class: "btn sm", "aria-label": "Move down", disabled: i === order.length - 1, onclick: () => { [order[i + 1], order[i]] = [order[i], order[i + 1]]; draw(); } }, "↓")))));
    }
    stage.append(h("div", { class: "row", style: { justifyContent: "space-between" } }, h("span", { class: "eyebrow" }, "Arrange these six events"), toggle), list,
      h("div", { class: "row" },
        h("button", { class: "btn primary", onclick: () => { draw(true); const correct = pick.slice().sort((a, b) => key(a) - key(b)); const n = order.filter((e, i) => correct[i] === e).length; LS.clear(fb).append(h("p", { class: "note " + (n === 6 ? "info" : "warn") }, n + " of 6 in the right place. " + (by === "chrono" ? "Story order is when things happen, including offstage and before the play." : "Text order is when the reader or audience first meets each event."))); } }, "Check order"),
        h("button", { class: "btn", onclick: () => { LS.clear(stage); sequence(stage, w); } }, "New set")), fb);
    draw();
  }
  function blurt(stage, w) {
    const units = ((w.structure && w.structure.units) || []).filter((u) => u.summary);
    if (!units.length) { stage.append(LS.empty("No section summaries", "This exercise compares your recall with the section summaries.")); return; }
    const u = units[Math.floor(Math.random() * units.length)];
    const ta = h("textarea", { class: "field", rows: "6", id: "blurt-text", placeholder: "Write everything you remember: who is on stage, what happens, key lines, devices, why it matters." });
    const reveal = h("div", { class: "stack-sm", hidden: true },
      h("h3", { class: "sub" }, "Compare with the summary"), h("div", { class: "prose" }, LS.paras(u.summary)),
      (u.devices || []).length ? h("p", { class: "small" }, h("strong", null, "Devices: "), u.devices.map((d) => d.name).join("; ")) : null,
      h("a", { class: "btn ghost", href: LS.link("scenes", u.id) }, "Open the full section notes →"));
    stage.append(h("span", { class: "eyebrow" }, "Recall without looking"),
      h("h2", { class: "section-title" }, u.label + (u.span ? " (" + LS.locate(w, u.span) + ")" : "")),
      h("label", { class: "sr-only", for: "blurt-text" }, "Your recall"), ta,
      h("div", { class: "row" }, h("button", { class: "btn primary", onclick: () => (reveal.hidden = false) }, "Reveal and compare"), h("button", { class: "btn", onclick: () => { LS.clear(stage); blurt(stage, w); } }, "Another section")), reveal);
  }
})();
