const { Client, GatewayIntentBits: I, MessageFlags } = require("discord.js");
const v = require("@discordjs/voice");
const { audio, parse, probe } = require("./audio");
const {
  commands,
  descriptions,
  list,
  panel,
  title,
  checkControl,
} = require("./controls");
const { randomUUID } = require("node:crypto");
const { DISCORD_TOKEN, TEXT_CHANNEL_ID } = process.env;
const log = (e) => console.error(new Date().toISOString(), e.code || e.name);
const client = new Client({
  intents: [I.Guilds, I.GuildMessages, I.MessageContent, I.GuildVoiceStates],
  allowedMentions: { parse: [] },
});
const player = v.createAudioPlayer();
let room,
  conn,
  current,
  timer,
  ready = false;
const queue = [];
const say = (data) => room.send(data).catch(log);
function retire(t) {
  if (t?.message)
    t.message
      .edit({ content: "จบการเล่น • " + t.title, embeds: [], components: [] })
      .catch(log);
}
function leave() {
  clearTimeout(timer);
  queue.length = 0;
  const t = current;
  current = null;
  retire(t);
  t?.close();
  player.stop(true);
  const old = conn;
  conn = null;
  if (old && old.state.status !== "destroyed") old.destroy();
}
function next() {
  if (current || !conn || conn.state.status !== "ready") return;
  clearTimeout(timer);
  if (!queue.length) {
    timer = setTimeout(leave, 60000);
    return;
  }
  const t = queue.shift();
  current = Object.assign(t, audio(t.url));
  player.play(t.r);
  timer = setTimeout(() => player.stop(true), 45000);
}
player.on("playing", async () => {
  clearTimeout(timer);
  const t = current;
  if (!t || t.posting) return;
  t.posting = true;
  await t.metadata;
  if (t !== current) return;
  t.message = await say(panel(t, player.state.status === "paused"));
  if (t !== current) retire(t);
});
player.on("error", log);
player.on("idle", () => {
  const t = current;
  if (!t) return;
  console.log("Audio ms", t.r.playbackDuration);
  if (!t.r.playbackDuration) say("เปิดเพลงไม่ได้ ตรวจลิงก์หรือลอง /tone");
  current = null;
  retire(t);
  t.close();
  next();
});
async function connect(vc) {
  let c;
  try {
    c = conn = v.joinVoiceChannel({
      channelId: vc.id,
      guildId: vc.guild.id,
      adapterCreator: vc.guild.voiceAdapterCreator,
    });
    c.on("error", log);
    c.on("disconnected", () => {
      if (conn === c) leave();
    });
    await v.entersState(c, v.VoiceConnectionStatus.Ready, 20000);
    if (conn !== c) return;
    c.subscribe(player);
    next();
  } catch (e) {
    log(e);
    if (conn === c || !c) {
      leave();
      say("เข้าห้องไม่ได้ กรุณาตรวจสิทธิ์เชื่อมต่อและพูด");
    }
  }
}
function handle(member, cmd, arg, key) {
  if (cmd === "help")
    return Object.entries(descriptions)
      .map(([k, v]) => "/" + k + " — " + v)
      .join("\n");
  if (cmd === "queue") return list(queue, current);
  if (cmd === "now") return current ? "🎧 " + current.title : "ไม่มีเพลงที่เล่น";
  const vc = member?.voice?.channel;
  const blocked = checkControl(
    vc,
    conn?.joinConfig.channelId,
    key,
    current?.key,
  );
  if (blocked) return blocked;
  if (cmd === "play" || cmd === "tone") {
    const url = cmd === "tone" ? "!tone" : parse(arg || "");
    if (!url || (cmd === "play" && url === "!tone"))
      return "กรุณาใส่ลิงก์ YouTube ของเพลง";
    if (queue.length >= 30) return "คิวเต็มแล้ว";
    const t = {
      url,
      title: url === "!tone" ? "เสียงทดสอบ" : url.slice(-11),
      key: randomUUID(),
      by: member.displayName,
    };
    queue.push(t);
    t.metadata = title(t);
    const pos = queue.length;
    if (!conn) void connect(vc);
    else next();
    return current === t || (!current && pos === 1)
      ? "กำลังเตรียมเสียง…"
      : "เพิ่มเพลงเข้าคิวลำดับที่ " + pos;
  }
  if (cmd === "stop") {
    leave();
    return "หยุดและออกจากห้องแล้ว";
  }
  if (cmd === "clear") {
    queue.length = 0;
    return "ล้างคิวแล้ว";
  }
  if (cmd === "remove") {
    const n = Number(arg);
    if (!Number.isInteger(n) || n < 1 || n > queue.length)
      return "ไม่พบลำดับนี้ในคิว";
    return "ลบแล้ว • " + queue.splice(n - 1, 1)[0].title;
  }
  if (!current) return "ไม่มีเพลงที่เล่น";
  if (cmd === "skip") {
    player.stop(true);
    return "ข้ามแล้ว";
  }
  if (cmd === "pause" || cmd === "resume") {
    const paused = cmd === "pause";
    if (!(paused ? player.pause() : player.unpause()))
      return "สถานะเพลงยังไม่พร้อมสำหรับคำสั่งนี้";
    current.message?.edit(panel(current, paused)).catch(log);
    return paused ? "พักเพลงแล้ว" : "เล่นต่อแล้ว";
  }
  return "ลอง /help";
}
client.on("messageCreate", (m) => {
  if (!ready || m.author.bot || m.channelId !== TEXT_CHANNEL_ID) return;
  const s = m.content.trim();
  if (parse(s) && s !== "!tone") return void say(handle(m.member, "play", s));
  const [cmd, arg] = s.slice(1).split(/\s+/);
  if (s.startsWith("!") && Object.hasOwn(descriptions, cmd))
    void say(handle(m.member, cmd, arg));
});
client.on("interactionCreate", (i) => {
  if (
    !i.isChatInputCommand() &&
    !(i.isButton() && i.customId.startsWith("max:"))
  )
    return;
  const [, key, button] = i.isButton() ? i.customId.split(":") : [];
  const content = !ready
    ? "กำลังเริ่มระบบ"
    : i.channelId !== TEXT_CHANNEL_ID
      ? "ใช้คำสั่งใน <#" + TEXT_CHANNEL_ID + ">"
      : handle(
          i.member,
          button || i.commandName,
          i.options?.get("url")?.value ?? i.options?.get("position")?.value,
          key,
        );
  i.reply({ content, flags: MessageFlags.Ephemeral }).catch(log);
});
client.once("clientReady", async () => {
  try {
    room = await client.channels.fetch(TEXT_CHANNEL_ID);
    if (!room?.guild || !room.isTextBased()) throw Error("Invalid channel");
    ready = true;
    console.log("Ready");
    const manager = room.guild.commands;
    const existing = await manager.fetch();
    for (const command of commands) {
      const old = existing.find((c) => c.name === command.name && c.type === 1);
      if (!old || !old.equals(command)) await manager.create(command);
    }
    const registered = await manager.fetch();
    console.log(
      "Registered",
      commands.filter((x) => registered.some((c) => c.name === x.name)).length,
    );
  } catch (e) {
    log(e);
    if (!ready) client.destroy();
  }
});
client.on("error", log);
if (process.argv[2]) probe(parse(process.argv[2]));
else
  client.login(DISCORD_TOKEN).catch((e) => {
    log(e);
    process.exit(1);
  });
