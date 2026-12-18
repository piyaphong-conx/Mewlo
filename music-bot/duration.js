const { spawn } = require("node:child_process");
// Song lengths in whole seconds, read from yt-dlp's "duration" field.
// A number is a known length; null means live or unknown; undefined means not asked yet.
const cache = new Map();
const CACHE_MAX = 2000;
let busy = false;
const waiting = [];
const pending = new Map();
function clean(v) {
  const n = Number(v);
  return v != null && v !== "" && Number.isFinite(n) && n > 0 && n < 172800
    ? Math.round(n)
    : null;
}
function known(url) {
  return cache.get(url);
}
function remember(url, seconds) {
  if (seconds === undefined || !url) return;
  cache.delete(url);
  cache.set(url, seconds);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
}
function parseLine(line) {
  const [value, status, live] = String(line).trim().split("|");
  if (status === "is_live" || status === "is_upcoming" || live === "True")
    return null;
  return clean(value);
}
// one yt-dlp process at a time, only for the few tracks that need it
function run(url) {
  if (require("./source-health").remaining()) return Promise.resolve(null);
  return new Promise((resolve) => {
    const { DISCORD_TOKEN, RELAY_SECRET, ...env } = process.env;
    let out = "",
      child;
    try {
      child = spawn(
        "python",
        [
          "-m",
          "yt_dlp",
          "--ignore-config",
          "--no-playlist",
          "--skip-download",
          "--no-warnings",
          "--quiet",
          "--socket-timeout",
          "10",
          "--retries",
          "1",
          "--print",
          "%(duration)s|%(live_status)s|%(is_live)s",
          url,
        ],
        {
          windowsHide: true,
          env: { ...env, PYTHONPATH: __dirname + "/vendor" },
          stdio: ["ignore", "pipe", "ignore"],
        },
      );
    } catch {
      return resolve(null);
    }
    const timer = setTimeout(() => child.kill(), 30000);
    child.stdout.on("data", (b) => {
      if (out.length < 400) out += b;
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve(null);
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolve(parseLine(out.split(/\r?\n/)[0]));
    });
  });
}
const impl = { fetch: run };
async function drain() {
  if (busy) return;
  busy = true;
  while (waiting.length) {
    const { url, resolve } = waiting.shift();
    let seconds = null;
    try {
      seconds = await impl.fetch(url);
    } catch {}
    resolve(seconds == null ? null : clean(seconds));
  }
  busy = false;
}
function lookup(url) {
  if (cache.has(url)) return Promise.resolve(cache.get(url));
  if (pending.has(url)) return pending.get(url);
  const request = new Promise((resolve) => {
    waiting.push({ url, resolve });
    drain();
  }).finally(() => pending.delete(url));
  pending.set(url, request);
  return request;
}
// Fill t.duration when it is still undefined. Never throws; resolves true if it changed.
async function fill(t) {
  if (!t || t.duration !== undefined) return false;
  if (t.url === "!tone") {
    t.duration = 2;
    return true;
  }
  const seconds = await lookup(t.url);
  if (t.duration !== undefined) return false;
  t.duration = seconds;
  if (seconds !== null) remember(t.url, seconds);
  return true;
}
module.exports = { clean, known, remember, fill, parseLine, impl };
