import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const a = {};
function add(url, file) {
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".webp": "image/webp",
    ".png": "image/png",
    ".css": "text/css",
    ".woff2": "font/woff2",
    ".js": "application/javascript",
    ".webmanifest": "application/manifest+json",
  }[path.extname(file)];
  if (!mime) throw Error(file);
  a[url] = [mime, fs.readFileSync(file).toString("base64")];
}
// every file in public/ (so new files such as theme.js, wow.js, guide-page.js are never missed)
for (const name of fs.readdirSync("../public").sort()) {
  if (!fs.statSync("../public/" + name).isFile()) continue;
  add(name === "index.html" ? "/" : "/" + name, "../public/" + name);
}
add("/icons.js", "../node_modules/lucide/dist/umd/lucide.min.js");
for (const w of [400, 600]) {
  const f = "ibm-plex-sans-thai-thai-" + w + "-normal.woff2";
  add(
    "/fonts/" + f,
    "../node_modules/@fontsource/ibm-plex-sans-thai/files/" + f,
  );
}
// command guide JSON: same data the app serves at GET /guide.json (built from controls.js + guide.js)
a["/guide.json"] = [
  "application/json; charset=utf-8",
  Buffer.from(JSON.stringify(require("../guide-data").guideData())).toString(
    "base64",
  ),
];
fs.writeFileSync("assets.generated.js", "export default " + JSON.stringify(a));
