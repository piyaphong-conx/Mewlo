const { Client, GatewayIntentBits: I, MessageFlags } = require("discord.js");

const pl = require("./playlists");
const music = require("./music-actions");
const { destructive } = require("./confirmation");
const { parse, probe } = require("./audio");
const { commands, descriptions } = require("./controls");
const { DISCORD_TOKEN, TEXT_CHANNEL_ID } = process.env;
const log = (e) => console.error(new Date().toISOString(), e.code || e.name);
const client = new Client({
  intents: [I.Guilds, I.GuildMessages, I.MessageContent, I.GuildVoiceStates],
  allowedMentions: { parse: [] },
});
client.on("messageCreate", (m) => {
  const session = rooms.get(m.guildId);
  if (!session || m.author.bot || m.channelId !== session.room.id) return;
  const handle = session.discord.bind(session);
  const say = (data) => m.channel.send(data).catch(log);
  const s = m.content.trim();

  const [cmd, arg, dest] = s.slice(1).split(/\s+/);
  if (pl.source(s))
    return void music
      .initiate(session, m.member, "playlist", s, null, (data) =>
        m.channel.send(data),
      )
      .catch(log);
  if (parse(s) && s !== "!tone") return void say(handle(m.member, "play", s));
  if (
    s.startsWith("!") &&
    (destructive(cmd) ||
      cmd === "playlist" ||
      (cmd === "play" && pl.source(arg)))
  )
    return void music
      .initiate(session, m.member, cmd, arg, null, (data) =>
        m.channel.send(data),
      )
      .catch(log);
  if (s.startsWith("!") && Object.hasOwn(descriptions, cmd))
    void say(
      handle(m.member, cmd, cmd === "move" ? [arg, dest].join(" ") : arg),
    );
});
client.on("interactionCreate", (i) => {
  if (
    !i.isChatInputCommand() &&
    !((i.isButton() || i.isModalSubmit()) && i.customId.startsWith("max:"))
  )
    return;
  require("./sharing")
    .route(i, rooms.get(i.guildId))
    .catch((e) => {
      log(e);
      const content = "ดำเนินการไม่ได้ โปรดตรวจสิทธิ์บอตแล้วลองใหม่";
      if (i.deferred || i.replied) i.editReply({ content }).catch(log);
      else i.reply({ content, flags: MessageFlags.Ephemeral }).catch(log);
    });
});
client.once("clientReady", async () => {
  try {
    const registrations = [];
    for (const channelId of TEXT_CHANNEL_ID.split(",")) {
      const room = await client.channels.fetch(channelId.trim());
      if (!room?.guild || !room.isTextBased()) throw Error("Invalid channel");
      if (rooms.has(room.guild.id)) continue;
      const session = new Session(room, db, web.notify);
      rooms.set(session.id, session);
      if (!session.channel)
        session.s.voice =
          session.channels.find((c) => c.members.some((m) => !m.user.bot))
            ?.id || session.channels[0]?.id;
      session.save();
      ready = true;
      web.notify();
      console.log("Ready");
      registrations.push(
        (async () => {
          const manager = room.guild.commands;
          const existing = await manager.fetch();
          for (const command of commands) {
            const old = existing.find(
              (c) => c.name === command.name && c.type === 1,
            );
            if (!old || !old.equals(command)) await manager.create(command);
          }
          const registered = await manager.fetch();
          console.log(
            "Registered",
            commands.filter((x) => registered.some((c) => c.name === x.name))
              .length,
          );
        })().catch(log),
      );
    }
    await Promise.all(registrations);
  } catch (e) {
    log(e);
    if (!ready) {
      client.destroy();
      process.exit(1);
    }
  }
});
client.on("error", log);

const { Session } = require("./session");
const rooms = new Map();
let db,
  web,
  ready = false;
if (process.argv[2]) probe(parse(process.argv[2]));
else {
  require("node:fs").mkdirSync("data", { recursive: true });
  db = new (require("node:sqlite").DatabaseSync)("data/music.sqlite");
  db.exec(
    "CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,state TEXT NOT NULL)",
  );
  const { webServer } = require("./web");
  const health = () => {
    let database = false;
    try { database = db.prepare("SELECT 1 AS ok").get().ok === 1; } catch {}
    return {discord: client.isReady(), relay: !process.env.RELAY_SECRET || !!notifyEdge.isReady?.(),
      database, sources:require("./sources").status(), sourceWaitMs: require("./source-health").remaining()};
  };
  const a = webServer(rooms, true, 3780, "http://127.0.0.1:3780", health);
  const purge = () => db.prepare("DELETE FROM usage_log WHERE time < ?").run(Date.now() - 365 * 86400000);
  // Session creates the audit table when Discord rooms initialize.
  setTimeout(() => { try { purge(); } catch (e) { log(e); } }, 60000).unref();
  setInterval(() => { try { purge(); } catch (e) { log(e); } }, 86400000).unref();
  const g = webServer(
    rooms,
    false,
    3781,
    process.env.GUEST_ORIGIN || "http://127.0.0.1:3781",
  );
  const notifyEdge = process.env.RELAY_SECRET
    ? require("./relay").bridge(
        process.env.GUEST_ORIGIN,
        process.env.RELAY_SECRET,
      )
    : () => {};
  web = {
    notify: () => {
      a.notify();
      g.notify();
      notifyEdge();
    },
  };
  client.on("voiceStateUpdate", (old, now) =>
    rooms.get(now.guild.id)?.voiceUpdate(old, now),
  );
  setInterval(() => {
    for (const r of rooms.values()) if (r.current) r.save();
  }, 10000);
  client.login(DISCORD_TOKEN).catch((e) => {
    log(e);
    process.exit(1);
  });
}
