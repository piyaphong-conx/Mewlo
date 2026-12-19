const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const v = require("@discordjs/voice");
const { spawn } = require("node:child_process");
function parse(s) {
  if (s === "!tone") return s;
  let u;
  try {
    u = new URL(s.trim());
  } catch {
    return;
  }
  if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
    return;
  if (
    ![
      "www.youtube.com",
      "youtube.com",
      "music.youtube.com",
      "m.youtube.com",
      "youtu.be",
    ].includes(u.hostname)
  )
    return;
  const id =
    u.hostname === "youtu.be" ? u.pathname.slice(1) : u.searchParams.get("v");
  if (/^[a-zA-Z0-9_-]{11}$/.test(id || ""))
    return "https://www.youtube.com/watch?v=" + id;
}
function audio(url, offset = 0, report = () => {}, metadata = () => {}, media) {
  const { DISCORD_TOKEN, RELAY_SECRET, ...safeEnv } = process.env;
  const tone = url === "!tone";
  const metaDir = tone || media ? null : fs.mkdtempSync(path.join(os.tmpdir(), "mewlo-meta-"));
  const metaFile = metaDir && path.join(metaDir, "metadata.json");
  let readMetadata = false;
  const collectMetadata = () => {
    if (!metaFile || readMetadata) return;
    try {
      const info = JSON.parse(fs.readFileSync(metaFile, "utf8").trim());
      readMetadata = true;
      metadata(info);
    } catch {}
  };
  const child = (cmd, args, opts = {}) =>
    spawn(cmd, args, { windowsHide: true, env: safeEnv, ...opts });
  const ff = child("ffmpeg", [
    "-v",
    "error",
    ...(media ? ["-protocol_whitelist","pipe","-format_whitelist","mp3,flac,ogg,wav,mov,matroska,webm,m4a,3gp,3g2,mj2"] : []),
    ...(tone
      ? ["-f", "lavfi", "-i", "sine=frequency=440:duration=2"]
      : ["-i", "pipe:0"]),
    ...(offset > 0 ? ["-ss", String(offset)] : []),
    "-ac",
    "2",
    "-ar",
    "48000",
    "-f",
    "s16le",
    "pipe:1",
  ]);
  const yt = tone || media
    ? null
    : child(
        "python",
        [
          "-m",
          "yt_dlp",
          "--ignore-config",
          "--quiet",
          "--no-playlist",
          "--no-simulate",
          "--print-to-file",
          'before_dl:{"title":%(title)j,"duration":%(duration)j,"live_status":%(live_status)j}',
          metaFile,
          "--retries", "3",
          "--retry-sleep", "http:exp=1:4",
          "--fragment-retries", "3",
          "--retry-sleep", "fragment:exp=1:4",
          "--extractor-retries", "1",
          "--socket-timeout", "15",
          "--js-runtimes",
          "node",
          "-f",
          "bestaudio/best",
          "-o",
          "-",
          url,
        ],
        { env: { ...safeEnv, PYTHONPATH: __dirname + "/vendor" } },
      );
  const controller = new AbortController();
  ff.stdin.on("error", () => {});
  yt?.stdout.once("data", collectMetadata);
  // Read ahead compressed audio, bounded per session. Never store it on disk.
  const buffer = yt && new (require("node:stream").PassThrough)({highWaterMark: 1024 * 1024});
  if (yt) yt.stdout.pipe(buffer).pipe(ff.stdin);
  let cancelled = false;
  for (const [name, p] of [["ffmpeg", ff], ["yt-dlp", yt]].filter(([, p]) => p)) {
    let stderr = "";
    let reported = false;
    const failure = (code, signal) => {
      if (cancelled || reported) return;
      reported = true;
      report({process: name, code, signal,
        stderr: stderr.replace(/https?:\/\/[^\s]+/g, "[url]").slice(-4096)});
    };
    p.stderr.on("data", chunk => {
      stderr = (stderr + chunk.toString()).slice(-8192);
      // Report before FFmpeg EOF triggers resource cleanup and suppresses close.
      if (name === "yt-dlp" && /ERROR:/.test(stderr)) failure(null, null);
    });
    p.on("close", (code, signal) => {
      if (code !== 0) failure(code, signal);
    });
    p.on("error", (e) => {
      console.error(e.message);
      ff.kill();
      yt?.kill();
    });
  }
  if (media) {
    const timeout = setTimeout(() => controller.abort(), 15000);
    ff.stdout.once("data", () => clearTimeout(timeout));
    require("./sources").feed(media,ff.stdin,controller.signal).catch(error => {
      if (!cancelled) {
        report({process:media.provider,stderr:"backup stream unavailable",code:controller.signal.aborted ? "START_TIMEOUT" : error.code || error.name});
        ff.stdin.destroy();
        ff.kill();
      }
    }).finally(()=>clearTimeout(timeout));
  }
  const r = v.createAudioResource(ff.stdout, {
    inlineVolume: true,
    inputType: v.StreamType.Raw,
  });
  const close = () => {
    cancelled = true;
    controller.abort();
    buffer?.destroy();
    ff.kill();
    yt?.kill();
    if (metaFile) {
      try { fs.unlinkSync(metaFile); } catch {}
      try { fs.rmdirSync(metaDir); } catch {}
    }
  };
  r.playStream.once("close", close);
  return { r, close };
}
async function probe(url) {
  if (!url) throw Error("invalid URL");
  let info;
  const { r, close } = audio(url, 0, detail => console.error(JSON.stringify(detail)), value => {info = value;});
  const decoder = new (require("opusscript"))(48000, 2, 2049);
  let n = 0,
    peak = 0;
  const timer = setTimeout(() => {
    close();
    process.exit(2);
  }, 45000);
  try {
    for await (const packet of r.playStream) {
      const b = decoder.decode(packet);
      for (let i = 0; i < b.length; i += 2)
        peak = Math.max(peak, Math.abs(b.readInt16LE(i)));
      if (++n >= 250) break;
    }
    console.log({ url, opusFrames: n, seconds: n / 50, peak, duration: info?.duration });
    if (!peak || n < 90) process.exitCode = 1;
  } finally {
    clearTimeout(timer);
    close();
    decoder.delete();
  }
}
module.exports = { parse, audio, probe };

