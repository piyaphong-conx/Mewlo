const pl = require("./playlists");
const express = require("express"),
  QR = require("qrcode"),
  os = require("node:os");
const { randomUUID } = require("node:crypto");
const { plain } = require("./session");
function webServer(rooms, admin, port, origin, health) {
  const app = express(),
    streams = new Set(),
    guests = new Map(),
    limits = new Map();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set({
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data: https://i.ytimg.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    });
    if (req.headers.host !== new URL(origin).host) return res.sendStatus(403);
    if (
      req.method === "POST" &&
      (req.headers.origin !== origin || !req.is("application/json"))
    )
      return res.sendStatus(403);
    next();
  });
  app.use(express.json({ limit: "4kb" }));
  if (admin && health) app.get("/health", (req, res) => {
    const state = health();
    res.status(state.discord && state.relay && state.database ? 200 : 503).json(state);
  });
  app.get("/icons.js", (req, res) =>
    res.sendFile(__dirname + "/node_modules/lucide/dist/umd/lucide.min.js"),
  );
  app.use(
    "/fonts",
    express.static(
      __dirname + "/node_modules/@fontsource/ibm-plex-sans-thai/files",
    ),
  );
  // command guide for every page: built from controls.js + guide.js, no secrets, so guests may read it too
  app.get("/guide.json", (req, res) =>
    res.json(require("./guide-data").guideData()),
  );
  app.use(express.static(__dirname + "/public"));
  app.get("/events", (req, res) => {
    res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
    res.flushHeaders();
    streams.add(res);
    req.on("close", () => streams.delete(res));
  });
  app.post("/api", (req, res) => {
    const { room, cmd, arg } = req.body || {};
    const all = [...rooms.values()];
    const r = admin
      ? rooms.get(room) || all[0]
      : all.find((x) => x.s.code === room);
    if (!r)
      return res
        .status(404)
        .json({ error: admin ? "กำลังเชื่อมต่อ Discord" : "ลิงก์ใช้ไม่ได้แล้ว" });
    const s = r.s;
    const cookie = req.headers.cookie?.match(
      /(?:^|; )maxguest=([\da-f-]+)/,
    )?.[1];
    let user = admin
      ? { admin: true, id: "web-admin", by: "Mewlo" }
      : guests.get(cookie);
    if (cmd) {
      const ip =
          (!admin && process.env.RELAY_SECRET && req.headers["x-guest-ip"]) ||
          req.ip,
        n = (limits.get(ip) || 0) + 1;
      limits.set(ip, n);
      if (n > 80) return res.status(429).json({ error: "รอสักครู่แล้วลองอีกครั้ง" });
    }
    if (!admin && cmd === "join" && typeof arg === "string" && arg.trim()) {
      const id = cookie || randomUUID();
      user = {
        id,
        by: arg.trim().slice(0, 24),
        expires: Date.now() + 86400000,
      };
      guests.set(id, user);
      res.cookie("maxguest", id, {
        httpOnly: true,
        sameSite: "strict",
        secure: origin.startsWith("https:"),
        maxAge: 86400000,
      });
    }
    if (!user || user.expires < Date.now())
      return res.json({ join: true, name: r.room.guild.name });
    if (cmd === "preview" || cmd === "progress") {
      if (s.disabled || (!admin && !s.guest))
        return res.json({ error: "ไม่มีสิทธิ์" });
      const job =
        cmd === "preview" ? pl.start(r, user, arg) : pl.find(r, user, arg);
      if (!job || job.error)
        return res.json({ error: job?.error || "ตัวอย่างหมดอายุ" });
      const { id, name, done, items, read, failed, single, limit } = job;
      return res.json({
        id,
        name,
        done,
        read,
        failed,
        single,
        limit,
        items: done ? items : [],
      });
    }
    const cf = require("./confirmation");
    if (cf.destructive(cmd)) return res.json(cf.ask(r, user, cmd, arg));
    if (cmd === "confirm")
      return res.json({ message: cf.confirm(r, user, arg) });
    if (cmd && cmd !== "join")
      return res.json({ message: r.act(user, cmd, arg) });
    const item = (t) => {
      if (!t) return null;
      const { owner, ...data } = plain(t);
      return { ...data, mine: owner === user.id };
    };
    res.json({
      admin,
      user: user.by,
      name: r.room.guild.name,
      room: admin ? r.id : room,
      voice: r.channel?.name,
      voiceId: s.voice,
      count: r.count,
      connected: !!r.conn,
      recovering: !!r.recovering,
      findingBackup: !!r.lookup,
      provider: r.current?.provider,
      autoPending: !!(r.nextTimer || r.waiting),
      paused: r.p.state.status === "paused",
      playbackState: r.p.state.status,
      sourceResumeAt: require("./source-health").remaining() ? Date.now() + require("./source-health").remaining() : 0,
      retryAt: r.retryAt || 0,
      discordUrl: "https://discord.com/channels/" + r.id + "/" + s.voice,
      elapsed: r.position(),
      elapsedMs: r.positionMs(),
      now: Date.now(),
      empty: r.emptySince,
      mode: s.mode,
      loop: s.loop || "off",
      playlists: pl.library(r, user, "names"),
      history: s.history
        .filter((x) => x.url !== "!tone")
        .map((t) => ({ ...item(t), at: t.at })),
      volume: s.volume,
      guest: s.guest,
      disabled: s.disabled,
      current: item(r.current),
      queue: s.queue.map(item),
      ...(admin
        ? {
            rooms: all.map((x) => ({
              id: x.id,
              name: x.room.guild.name,
              count: x.count,
              queued: x.s.queue.length,
              playing: !!x.current,
            })),
            channels: r.channels.map((x) => ({ id: x.id, name: x.name })),
            events: s.events,

            link: process.env.GUEST_ORIGIN || "http://127.0.0.1:3781",
            code: s.code,
            stats: {
              health: health?.(),
              uptime: Math.floor(process.uptime() / 60),
              memory: Math.round(process.memoryUsage().rss / 1048576),
              cores: os.cpus().length,
            },
          }
        : {}),
    });
  });
  if (admin)
    app.get("/qr/:code", async (req, res) => {
      if (![...rooms.values()].some((r) => r.s.code === req.params.code))
        return res.sendStatus(404);
      res
        .type("png")
        .send(
          await QR.toBuffer(
            (process.env.GUEST_ORIGIN || "http://127.0.0.1:3781") +
              "/?room=" +
              req.params.code,
            { width: 320 },
          ),
        );
    });
  const server = app.listen(
    port,
    admin && process.env.CONTAINER_ADMIN === "1" ? "0.0.0.0" : "127.0.0.1",
  );
  const tick = setInterval(() => {
    limits.clear();
    for (const [k, u] of guests) if (u.expires < Date.now()) guests.delete(k);
    for (const stream of streams) stream.write(": ping\n\n");
  }, 30000);
  tick.unref();
  return {
    server,
    notify: () => {
      for (const stream of streams) stream.write("data: update\n\n");
    },
  };
}
module.exports = { webServer };
