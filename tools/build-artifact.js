/* Prepare the page for publishing as a claude.ai Artifact.
   The Artifact host wraps the page in its own <html>/<head>/<body>, so this writes dist/index.html
   with the contents of <head> (minus charset/viewport) followed by the contents of <body>.
   Script and stylesheet paths stay relative; publish them alongside the page.
   Usage: node tools/build-artifact.js */
const fs = require("fs");
const src = fs.readFileSync("index.html", "utf8");
const head = src.match(/<head>([\s\S]*?)<\/head>/i)[1]
  .replace(/<meta charset[^>]*>\s*/i, "")
  .replace(/<meta name="viewport"[^>]*>\s*/i, "");
const body = src.match(/<body>([\s\S]*?)<\/body>/i)[1];
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/index.html", head.trim() + "\n" + body.trim() + "\n");
const files = [...src.matchAll(/(?:src|href)="((?:js|css|works)\/[^"]+)"/g)].map((m) => m[1]);
fs.writeFileSync("dist/files.json", JSON.stringify(files, null, 2));
console.log("dist/index.html written;", files.length, "supporting files");
