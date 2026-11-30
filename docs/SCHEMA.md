# LitScope work package schema

A **work package** describes one literary work. It is plain data: a bundled work is a script that calls
`LitScope.registerWork({...})`; an uploaded work is the same object saved as `.json` and imported in
**Library & Uploads**. Every field except `id`, `title` and `genre` is optional, and each view shows an
empty state when its data is missing.

A work can have one or more **source texts** (`LitScope.registerSource({...})`). Source texts are what
quotations are checked against, what the Source Text reader shows, and what the tutor answers from.

## Rules that keep a package trustworthy

1. **Quotations are copied, never written.** Every `quotes[].text` must appear word for word in a
   source text. The app re-checks each one on load and shows *Not verified* when it cannot find it
   (`node tools/verify.js works/<id>` runs the same check from the command line).
2. **Every claim has a basis.** Analysis items carry `basis`: `"text"` (checkable in the cited lines),
   `"context"` (history, biography) or `"interpretation"` (a reading to argue with).
3. **Two clocks for events.** `narrativeAt` is where the reader or audience meets the event (a line,
   page or chapter number in the work's `locator` system). `chrono` is its order in story time. Use
   `mode` to say how it reaches the audience: `enacted`, `reported`, `recalled` or `foretold`.
4. **References use the work's locator.** `ref: [start, end]` in the units named by `locator`
   (lines for a play or poem, chapters or pages for a novel).

## Top-level fields

| Field | Type | Notes |
|---|---|---|
| `id` | string | 2–60 lowercase letters, digits or hyphens. |
| `title`, `originalTitle` | string | |
| `genre` | `novel` \| `play` \| `epic` \| `poem` \| `short-story` | Controls labels and structure detection. |
| `genreLabel`, `form`, `language`, `date` | string | Display only. |
| `author` | `{name, dates, bio: string[]}` | |
| `movement` | `{label, body: string[]}` | Genre and literary tradition. |
| `locator` | `{name, abbr, plural, system}` | e.g. `{name:"line", abbr:"l.", plural:"ll."}`. |
| `refNote` | string | How references map to editions students use. |
| `overview` | `{facts: [label, value][], intro: string[], context: {heading, body}[], synopsis: string[], significance: {heading, body}[]}` | |
| `structure` | `{scheme, navLabel, extent: [first, last], unitTypes: {type: help}, units: Unit[]}` | |
| `characters` | `Character[]` | |
| `characterGroups` | `{groupId: {label, color}}` | Colours are CSS values; use the palette tokens (`var(--accent)`, `var(--slate)`, `var(--ochre)`, `var(--oxblood)`, `var(--plum)`). |
| `relationshipTypes` | `{typeId: {label, color}}` | |
| `relationships` | `{source, target, type, label, note}[]` | Character ids. |
| `eventModes` | `{enacted|reported|recalled|foretold: {label, help}}` | Rename lanes per genre (e.g. "Flashback"). |
| `chronoEras` | `{id, label, to}[]` | Bands on the chronological view; `to` is the last `chrono` value in the era. |
| `events` | `Event[]` | |
| `themes` | `Theme[]` | |
| `analysis` | `{sections: {id, title, intro, items: {name, basis, body, refs: quoteId[], critic?, work?}[]}[]}` | |
| `quotes` | `Quote[]` | |
| `exam` | `{short: {q, points[], refs[]}[], long: {q, outline[], refs[]}[]}` | |
| `glossary` | `{term, def}[]` | |
| `tutorSuggestions` | string[] | Starter questions for the tutor. |

### Unit (chapter, act/scene, episode/ode, stanza…)

`{id, label, type, span: [start, end], title, summary, explanation, devices: {name, note}[], significance, characters: id[], quotes: id[]}`

### Character

`{id, name, greek?, role, group, presence: "onstage" | "referenced", minor?, summary, personality: string[], motivations: string[], conflicts: string[], development, arc: {unit, note}[], quotes: id[]}`

`summary` and `conflicts` are shown as textual; `personality`, `motivations` and `development` as interpretation.

### Event

`{id, title, mode, narrativeAt, span?: [start, end], chrono, unit, when?, characters: id[], themes: id[], description, significance, ref: [start, end], quotes?: id[]}`

### Theme

`{id, name, short?, summary, development: {unit, weight: 0-3, note}[], characters: id[], events: id[], quotes: id[], related: themeId[]}`

### Quote

`{id, source: sourceId, speaker: characterId, ref: [start, end], unit, text, context, significance, themes: id[]}`

## Source text

```js
LitScope.registerSource({
  id: "jebb", workId: "antigone", title: "…", license: "Public domain",
  notes: ["…"],
  paragraphs: [{ id: "p1", unit: "prologue", speaker: "Antigone", kind: "speech" | "stage", lyric: null, approxLine: 1, text: "…" }]
});
```

`tools/build_source_antigone.py` shows how a plain-text edition is converted. Uploaded texts are split
into sections automatically from headings (CHAPTER, ACT/SCENE, BOOK, CANTO, roman numerals, or stanzas).

## Adding a bundled work

1. Create `works/<id>/` with `work.js` and one or more source modules.
2. Add their `<script>` tags to `index.html` (sources before `work.js`).
3. Run `node tools/verify.js works/<id>` and fix anything it reports.
