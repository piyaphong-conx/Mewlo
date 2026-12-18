const sourceHealth = require("./source-health");
const { randomUUID } = require("node:crypto");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const { escapeMarkdown } = require("discord.js");
const { parse } = require("./audio");
const dur = require("./duration");
const MIX_LIMIT = 25;
const jobs = new Map();
let active = 0;
function source(input) {
  try {
    const u = new URL(input);
    if (
      ![
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
      ].includes(u.hostname) ||
      !["http:", "https:"].includes(u.protocol) ||
      u.username ||
      u.password
    )
      return;
    const id = u.searchParams.get("list");
    if (!/^[\w-]{2,100}$/.test(id || "")) return;
    const single = parse(input),
      mix = id.startsWith("RD");
    const seed =
      single ||
      (mix && id.length === 13
        ? "https://www.youtube.com/watch?v=" + id.slice(2)
        : null);
    return {
      id,
      single,
      mix,
      limit: mix ? MIX_LIMIT : null,
      url:
        mix && seed
          ? seed + "&list=" + id
          : "https://www.youtube.com/playlist?list=" + id,
    };
  } catch {}
}
function start(r, user, input) {
  if (sourceHealth.remaining()) return {error: "YouTube จำกัดคำขอ กรุณารอ " + Math.ceil(sourceHealth.remaining()/1000) + " วินาที"};
  const src = source(input);
  if (!src) return { error: "กรุณาใช้ลิงก์ YouTube หรือ YouTube Music ที่มี list=" };
  for (const job of jobs.values()) {
    if (!job.done && job.guild === r.id && job.owner === user.id && job.sourceUrl === src.url)
      return job;
  }
  if (
    active >= 2 ||
    [...jobs.values()].some((j) => j.guild === r.id && !j.done)
  )
    return { error: "กำลังอ่านรายการอื่น กรุณารอสักครู่" };
  if (jobs.size >= 40) return { error: "รายการตัวอย่างเต็ม ลองอีกครั้งภายหลัง" };
  const job = {
    id: randomUUID(),
    guild: r.id,
    sourceUrl: src.url,
    owner: user.id,
    name: src.mix ? "YouTube Mix" : "YouTube Playlist",
    single: src.single,
    limit: src.limit,
    items: [],
    read: 0,
    done: false,
  };
  jobs.set(job.id, job);

  const { DISCORD_TOKEN, RELAY_SECRET, ...env } = process.env;
  const child = spawn(
    "python",
    [
      "-m",
      "yt_dlp",
      "--ignore-config",
      "--flat-playlist",
      "--lazy-playlist",
      ...(src.mix ? ["--playlist-end", String(MIX_LIMIT)] : []),
      "--dump-json",
      "--quiet",
      "--no-warnings",
      "--socket-timeout",
      "10",
      "--retries",
      "1",
      src.url,
    ],
    {
      windowsHide: true,
      env: { ...env, PYTHONPATH: __dirname + "/vendor" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  active++;
  let stderr = "", timedOut = false, cancelled = false;
  child.stderr.on("data", chunk => { stderr = (stderr + chunk.toString()).slice(-4096); });
  const timeout = setTimeout(() => { timedOut = true; child.kill(); }, 60000);
  job.cancel = () => {
    cancelled = true;
    if (!job.done) child.kill();
    jobs.delete(job.id);
  };
  createInterface({ input: child.stdout }).on("line", (line) => {
    try {
      const x = JSON.parse(line);
      timeout.refresh();
      if (src.mix && job.read >= MIX_LIMIT) return;
      job.read++;
      if (x.playlist_title) job.name = String(x.playlist_title).slice(0, 110);
      if (
        !/^[\w-]{11}$/.test(x.id || "") ||
        ["private", "premium_only", "subscriber_only", "needs_auth"].includes(
          x.availability,
        ) ||
        /^\[?(deleted|private) video\]?$/i.test(x.title || "")
      )
        return;
      const item = {
        url: "https://www.youtube.com/watch?v=" + x.id,
        title: escapeMarkdown(
          String(x.title || x.id).replace(/[\r\n]/g, " "),
        ).slice(0, 180),
      };
      // flat playlists already carry "duration"; live streams have none
      const live = ["is_live", "is_upcoming"].includes(x.live_status);
      if (live) item.duration = null;
      else if (x.duration != null) item.duration = dur.clean(x.duration);
      job.items.push(item);
    } catch {}
  });
  child.on("error", () => {
    job.failed = true;
  });
  child.on("close", (code) => {
    clearTimeout(timeout);
    active--;
    job.done = true;
    setTimeout(() => jobs.delete(job.id), 600000).unref();
    job.failed = !!job.failed || code !== 0 || !job.items.length;
    if (!cancelled && job.failed) {
      const detail = {job: job.id, code, timedOut, read: job.read, stderr: stderr.replace(/https?:\/\/[^\s]+/g, "[url]")};
      r.audit?.("playlist_error", detail);
      if (sourceHealth.limited(stderr)) sourceHealth.block();
      console.error(JSON.stringify({event: "playlist_error", room: r.id, ...detail}));
    }
  });
  return job;
}
function find(r, user, id) {
  const j = jobs.get(id);
  if (j && j.guild === r.id && j.owner === user.id) return j;
}
function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const n = Math.floor(Math.random() * (i + 1));
    [items[i], items[n]] = [items[n], items[i]];
  }
  return items;
}
function choose(items, selection) {
  if (selection === "all" || selection === "random") return items;
  const wanted = new Set();
  for (const part of String(selection).split(",")) {
    const m = /^(\d{1,9})(?:-(\d{1,9}))?$/.exec(part.trim());
    if (!m) return [];
    const first = +m[1],
      last = +(m[2] || m[1]);
    if (first < 1 || last < first || last > items.length) return [];
    for (let i = first; i <= last; i++) wanted.add(i - 1);
  }
  return items.filter((_, i) => wanted.has(i));
}
function enqueue(r, user, items, random = false) {
  const s = r.s,
    seen = new Set([r.current?.url, ...s.queue.map((t) => t.url)]);
  let fresh = [];
  for (const t of items)
    if (!seen.has(t.url)) {
      seen.add(t.url);
      fresh.push(t);
    }
  const unique = fresh.length;
  if (random) fresh = shuffle(fresh).slice(0, 10);

  for (const { title, url, duration } of fresh) {
    const item = {
      title,
      url,
      seq: ++s.seq,
      by: user.by,
      owner: user.id,
      key: randomUUID(),
    };
    const seconds = duration === undefined ? dur.known(url) : duration;
    if (seconds !== undefined && (seconds === null || Number.isFinite(seconds)))
      item.duration = seconds;
    s.queue.push(item);
    dur.remember(url, item.duration);
  }
  const msg =
    "เพิ่ม " +
    fresh.length +
    " เพลง • ซ้ำ " +
    (items.length - unique);
  if (fresh.length) {
    r.order();
    r.save(msg, user.by);
    r.hold = false;
    r.next();
  }
  return msg;
}
function commit(r, user, arg) {
  const j = find(r, user, arg?.id);
  if (!j) return "รายการหมดอายุหรือไม่ใช่ผู้ขอ";
  if (arg.selection === "cancel") {
    j.cancel();
    return "ยกเลิกแล้ว";
  }
  if (arg.selection === "one" && j.single) {
    j.cancel();
    if (
      r.current?.url === j.single ||
      r.s.queue.some((t) => t.url === j.single)
    )
      return "มีเพลงนี้ในคิวแล้ว";
    return r.act(user, "play", j.single);
  }
  if (!j.done) return "รออ่านรายการให้เสร็จก่อน";
  const items = choose(j.items, arg.selection);
  if (!items.length) return "ตรวจเลขเพลง เช่น 1,3-5";
  j.cancel();
  return enqueue(r, user, items, arg.selection === "random");
}
function library(r, user, cmd, arg) {
  const name = String(arg ?? "")
    .trim()
    .normalize()
    .slice(0, 50);
  r.db.exec(
    "CREATE TABLE IF NOT EXISTS playlists(guild TEXT,name TEXT,tracks TEXT,PRIMARY KEY(guild,name))",
  );
  const names = () =>
    r.db
      .prepare("SELECT name FROM playlists WHERE guild=? ORDER BY name")
      .all(r.id)
      .map((x) => x.name);
  if (cmd === "names") return names();
  if (!name) return "ระบุชื่อเพลย์ลิสต์";
  const saved = r.db
    .prepare("SELECT tracks FROM playlists WHERE guild=? AND name=?")
    .get(r.id, name);
  if (cmd === "loadplaylist")
    return saved
      ? enqueue(r, user, JSON.parse(saved.tracks))
      : "ไม่พบเพลย์ลิสต์ชื่อนี้";
  if (saved) return "ชื่อนี้มีอยู่แล้ว กรุณาตั้งชื่อใหม่";
  if (names().length >= 50) return "บันทึกครบ 50 รายการแล้ว";
  const tracks = [r.current, ...r.s.queue]
    .filter((t) => t && t.url !== "!tone")
    .map(({ url, title, duration }) =>
      duration === undefined ? { url, title } : { url, title, duration },
    );
  if (!tracks.length) return "ไม่มีเพลงให้บันทึก";
  r.db
    .prepare("INSERT INTO playlists VALUES(?,?,?)")
    .run(r.id, name, JSON.stringify(tracks));
  r.save("บันทึก " + name, user.by);
  return "บันทึก " + name + " แล้ว " + tracks.length + " เพลง";
}
module.exports = {
  source,
  start,
  find,
  shuffle,
  choose,
  enqueue,
  commit,
  library,
  MIX_LIMIT,
};
