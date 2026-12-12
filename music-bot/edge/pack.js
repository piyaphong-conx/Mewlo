import fs from "node:fs";
import path from "node:path";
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
for (const name of [
  "index.html",
  "style.css",
  "app.js",
  "sw.js",
  "app.webmanifest",
  "192.png",
  "512.png",
  "sakura.webp",
])
  add(name === "index.html" ? "/" : "/" + name, "../public/" + name);
add("/icons.js", "../node_modules/lucide/dist/umd/lucide.min.js");
for (const w of [400, 600]) {
  const f = "ibm-plex-sans-thai-thai-" + w + "-normal.woff2";
  add(
    "/fonts/" + f,
    "../node_modules/@fontsource/ibm-plex-sans-thai/files/" + f,
  );
}
fs.writeFileSync("assets.generated.js", "export default " + JSON.stringify(a));
