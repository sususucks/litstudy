# LitScope

An interactive literature explorer for first-year BA English Honours students. It turns a literary work
into linked, visual study material: an overview, a story map that separates narrative order from
story order, a character relationship graph, a theme network, a scene/chapter/stanza explorer,
literary analysis, a verified quotation library, exam preparation, and a tutor grounded in the text.

The demonstration work is **Sophocles' *Antigone***, with R. C. Jebb's public-domain translation (1891)
bundled as the source text.

## Features

Overview · Story map · Characters · Themes · Scenes · Analysis · Quotations · Source text reader ·
Exam preparation · Tutor · Library & uploads.

## Tech stack

Plain HTML, CSS and vanilla JavaScript. There is no framework, no bundler, no `package.json` and no
dependencies to install. Fonts (Cormorant Garamond, IBM Plex Sans, Source Serif 4) load from Google Fonts.
No API keys or environment variables are needed.

## Setup and run

```
git clone <this-repository-url>
cd <repository-folder>
python -m http.server 8765
```

then visit http://localhost:8765. Any static file server works (for example `npx serve`), and opening
`index.html` directly from disk also works in most browsers.

Optional tooling (Node.js and Python 3 are only needed for these scripts):

```
node tools/verify.js works/antigone     # check quotations and cross-references
python tools/build_source_antigone.py   # rebuild works/antigone/source-jebb.js from the .txt
node tools/build-artifact.js            # regenerate dist/ for publishing as a claude.ai Artifact
```

## Deploy

Because the site is fully static, it can be hosted on GitHub Pages: in the repository go to
**Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`.

## Accuracy safeguards

- **Quotations are verified.** Every quotation is checked word for word against the bundled source
  text on load; anything not found is marked *Not verified*. `node tools/verify.js works/antigone`
  runs the same check plus cross-reference checks from the command line.
- **Facts and interpretations are labelled.** Analysis, character notes and themes carry *Textual
  evidence*, *Context* or *Interpretation* badges.
- **References are kept.** Quotations and events cite Greek line numbers; the Source Text reader
  shows each passage in place. Line numbers in the reader are estimates and are labelled as such.
- **The tutor is grounded.** For each question it retrieves the most relevant passages and study
  notes, asks Claude to answer only from them with citations, separates *From the text* from
  *Interpretation*, and checks every quoted phrase in the answer against the source. Where Claude is
  not available (for example when run locally), it shows the retrieved evidence instead.

## Structure

```
index.html                 page shell; lists every script
css/litscope.css           design tokens (light and dark) and components
js/core.js                 registry, DOM helpers, storage, cross-links
js/text.js                 normalisation, quotation checking, BM25 search, structure detection
js/graph.js                force-directed SVG graph
js/app.js                  navigation rail, router, work switching
js/views/*.js              one file per feature
works/antigone/            Antigone package: work.js, source-jebb.js, jebb-antigone.txt
tools/verify.js            verify quotations and references in a work package
tools/build_source_antigone.py   convert the plain-text translation into source-jebb.js
tools/build-artifact.js    prepare dist/index.html for publishing as a claude.ai Artifact
docs/SCHEMA.md             the work package format
```

## Adding works

- **In the app:** Library & Uploads → *Add a work from its text* (a .txt file is split into chapters,
  scenes or stanzas automatically), *Attach a source text* (another edition or translation), or
  *Import a work package* (.json, see `docs/SCHEMA.md`). Uploads are stored in the browser only.
- **Bundled:** add `works/<id>/` and its script tags to `index.html`, then run `tools/verify.js`.

## Credits

The bundled source text is R. C. Jebb's 1891 translation of Sophocles' *Antigone*, which is in the
public domain. Study notes, analysis and the app code are part of this project.
