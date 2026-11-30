/* Verify a work package: every quotation must appear word for word in a bundled source,
   and every cross-reference (characters, themes, units, quotes, events) must resolve.
   Usage: node tools/verify.js works/antigone */
const fs = require("fs"), path = require("path"), vm = require("vm");
const dir = process.argv[2] || "works/antigone";
const ctx = { window: {}, console };
ctx.window.window = ctx.window; ctx.LitScope = undefined;
vm.createContext(ctx);
const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
run("js/core.js"); ctx.LitScope = ctx.window.LitScope; run("js/text.js");
for (const f of fs.readdirSync(dir)) if (f.endsWith(".js") && f !== "work.js") run(path.join(dir, f));
run(path.join(dir, "work.js"));
const LS = ctx.window.LitScope;
const work = Object.values(LS.works)[0];
const srcs = LS.sources[work.id] || [];
let bad = 0;
const ids = (a) => new Set((a || []).map((x) => x.id));
const C = ids(work.characters), Th = ids(work.themes), U = ids(work.structure.units), Q = ids(work.quotes), E = ids(work.events);
const need = (set, id, where) => { if (!set.has(id)) { bad++; console.log("Missing ref", id, "in", where); } };
for (const q of work.quotes) {
  const r = LS.text.verifyQuote(q, srcs);
  if (!r || !r.ok) { bad++; console.log("UNVERIFIED", q.id, "::", q.text); }
  need(C, q.speaker, q.id); need(U, q.unit, q.id); (q.themes || []).forEach((t) => need(Th, t, q.id));
  if (r && r.ok && r.unit !== q.unit) console.log("note: unit mismatch", q.id, q.unit, "source says", r.unit);
}
for (const u of work.structure.units) { (u.characters || []).forEach((c) => need(C, c, u.id)); (u.quotes || []).forEach((x) => need(Q, x, u.id)); }
for (const c of work.characters) { (c.quotes || []).forEach((x) => need(Q, x, c.id)); (c.arc || []).forEach((a) => need(U, a.unit, c.id)); }
for (const r of work.relationships) { need(C, r.source, "rel"); need(C, r.target, "rel"); }
for (const e of work.events) { need(U, e.unit, e.id); (e.characters || []).forEach((c) => need(C, c, e.id)); (e.themes || []).forEach((t) => need(Th, t, e.id)); (e.quotes || []).forEach((x) => need(Q, x, e.id)); }
for (const t of work.themes) { (t.characters || []).forEach((c) => need(C, c, t.id)); (t.events || []).forEach((x) => need(E, x, t.id)); (t.quotes || []).forEach((x) => need(Q, x, t.id)); (t.related || []).forEach((x) => need(Th, x, t.id)); (t.development || []).forEach((d) => need(U, d.unit, t.id)); }
for (const s of work.analysis.sections) for (const it of s.items) (it.refs || []).forEach((x) => need(Q, x, s.id + "/" + it.name));
for (const s of [...work.exam.short, ...work.exam.long]) (s.refs || []).forEach((x) => need(Q, x, "exam"));
console.log(`${work.quotes.length} quotations, ${srcs.length} source(s). Problems: ${bad}`);
process.exit(bad ? 1 : 0);
