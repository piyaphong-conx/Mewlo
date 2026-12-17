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
function audio(url, offset = 0, report = () => {}) {
  const { DISCORD_TOKEN, RELAY_SECRET, ...safeEnv } = process.env;
  const tone = url === "!tone";
  const child = (cmd, args, opts = {}) =>
    spawn(cmd, args, { windowsHide: true, env: safeEnv, ...opts });
  const ff = child("ffmpeg", [
    "-v",
    "error",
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
  const yt = tone
    ? null
    : child(
        "python",
        [
          "-m",
          "yt_dlp",
          "--ignore-config",
          "--quiet",
          "--no-playlist",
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
  ff.stdin.on("error", () => {});
  yt?.stdout.pipe(ff.stdin);
  let cancelled = false;
  for (const [name, p] of [["ffmpeg", ff], ["yt-dlp", yt]].filter(([, p]) => p)) {
    let stderr = "";
    p.stderr.on("data", chunk => { stderr = (stderr + chunk.toString()).slice(-8192); });
    p.on("close", (code, signal) => {
      if (!cancelled && code !== 0) report({process: name, code, signal,
        stderr: stderr.replace(/https?:\/\/[^\s]+/g, "[url]").slice(-4096)});
    });
    p.on("error", (e) => {
      console.error(e.message);
      ff.kill();
      yt?.kill();
    });
  }
  const r = v.createAudioResource(ff.stdout, {
    inlineVolume: true,
    inputType: v.StreamType.Raw,
  });
  const close = () => {
    cancelled = true;
    ff.kill();
    yt?.kill();
  };
  r.playStream.once("close", close);
  return { r, close };
}
async function probe(url) {
  if (!url) throw Error("invalid URL");
  const { r, close } = audio(url);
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
    console.log({ url, opusFrames: n, seconds: n / 50, peak });
    if (!peak || n < 90) process.exitCode = 1;
  } finally {
    clearTimeout(timer);
    close();
    decoder.delete();
  }
}
module.exports = { parse, audio, probe };

