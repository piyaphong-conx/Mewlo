const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  escapeMarkdown,
} = require("discord.js");
const extra = {
  link: "รับลิงก์ส่วนตัว",
  share: "แชร์เว็บและ QR ให้ทั้งห้อง",
  qr: "ดู QR ประจำเซิร์ฟเวอร์",
  dashboard: "เปิดเว็บขอเพลง",
  resetlink: "เปลี่ยนลิงก์แขก",
  panel: "สร้างหรืออัปเดตแผงขอเพลง",
};
const descriptions = {
  history: "ประวัติเพลง",
  playlist: "นำเข้า YouTube Playlist",
  shuffle: "สุ่มเพลงที่รอ",
  loop: "ตั้งค่าเล่นซ้ำ",
  saveplaylist: "บันทึกคิว",
  loadplaylist: "โหลดเพลย์ลิสต์",
  move: "ย้ายเพลงตามเลขคิว เช่น 3 ไป 1",
  volume: "ปรับระดับเสียง 0–100",
  mode: "เลือกวิธีจัดคิว",
  join: "เรียกบอตเข้าห้องเสียง",
  leave: "ออกโดยเก็บคิวไว้",
  play: "เพิ่มลิงก์ YouTube หนึ่งเพลง",
  pause: "พักเพลง",
  resume: "เล่นต่อ",
  skip: "ข้ามเพลง",
  playnow: "เล่นเพลงในคิวทันทีตามลำดับ",
  stop: "ล้างคิวและออกจากห้อง",
  queue: "ดูคิวเพลง",
  remove: "ลบเพลงในคิวตามลำดับ",
  clear: "ล้างคิวโดยเล่นเพลงปัจจุบันต่อ",
  now: "ดูเพลงที่กำลังเล่น",
  help: "ดูคำสั่งทั้งหมด",
  tone: "เล่นเสียงทดสอบสองวินาที",
};
const commands = Object.entries({ ...descriptions, ...extra }).map(
  ([name, desc]) => {
    const c = new SlashCommandBuilder().setName(name).setDescription(desc);
    if (["panel", "resetlink"].includes(name))
      c.setDefaultMemberPermissions(
        require("discord.js").PermissionFlagsBits.ManageGuild,
      );
    if (name === "move")
      for (const [key, label] of [
        ["from", "ลำดับเดิม"],
        ["to", "ลำดับใหม่"],
      ])
        c.addIntegerOption((o) =>
          o
            .setName(key)
            .setDescription(label)
            .setMinValue(1)
            .setMaxValue(500)
            .setRequired(true),
        );
    if (name === "volume")
      c.addIntegerOption((o) =>
        o
          .setName("level")
          .setDescription("ระดับเสียงรวม 0–100")
          .setMinValue(0)
          .setMaxValue(100)
          .setRequired(true),
      );
    if (name === "mode")
      c.addStringOption((o) =>
        o
          .setName("order")
          .setDescription("เรียงคิว")
          .setRequired(true)
          .addChoices(
            { name: "Fair Queue", value: "fair" },
            { name: "มาก่อนเล่นก่อน", value: "fifo" },
            { name: "จัดเอง", value: "manual" },
          ),
      );
    if (["queue", "history"].includes(name))
      c.addIntegerOption((o) =>
        o
          .setName("page")
          .setDescription("หน้าละ 25 เพลง")
          .setMinValue(1)
          .setMaxValue(20),
      );
    if (name === "loop")
      c.addStringOption((o) =>
        o
          .setName("mode")
          .setDescription("เล่นซ้ำ")
          .setRequired(true)
          .addChoices(
            { name: "เพลงเดียว", value: "one" },
            { name: "ทั้งคิว", value: "queue" },
            { name: "ปิด", value: "off" },
          ),
      );
    if (["saveplaylist", "loadplaylist"].includes(name))
      c.addStringOption((o) =>
        o
          .setName("name")
          .setDescription("ชื่อรายการ")
          .setMaxLength(50)
          .setRequired(true),
      );
    if (name === "play" || name === "playlist")
      c.addStringOption((o) =>
        o.setName("url").setDescription("ลิงก์ YouTube").setRequired(true),
      );
    if (name === "remove" || name === "playnow")
      c.addIntegerOption((o) =>
        o
          .setName("position")
          .setDescription("ลำดับในคิว")
          .setMinValue(1)
          .setMaxValue(500)
          .setRequired(true),
      );
    return c.toJSON();
  },
);
function list(q, current, page, history = false) {
  const total = Math.max(1, Math.ceil(q.length / 25)),
    n = Math.min(total, Math.max(1, parseInt(page) || 1)),
    offset = (n - 1) * 25;
  return [
    history
      ? "ประวัติเพลงล่าสุด"
      : "🎧 " + (current ? current.title : "ยังไม่มีเพลงที่เล่น"),
    q.length + " เพลง • หน้า " + n + "/" + total,
    ...q
      .slice(offset, offset + 25)
      .map((t, i) => offset + i + 1 + ". " + t.title.slice(0, 46)),
  ].join("\n");
}
function panel(t, paused) {
  const embed = new EmbedBuilder()
    .setColor(0xec5495)
    .setAuthor({ name: paused ? "Mewlo • พักเพลง" : "Mewlo • กำลังเล่น" })
    .setTitle(t.title)
    .setFooter({ text: "ขอโดย " + t.by });
  if (t.url !== "!tone")
    embed
      .setURL(t.url)
      .setThumbnail(
        "https://i.ytimg.com/vi/" + t.url.slice(-11) + "/hqdefault.jpg",
      );
  const row = new ActionRowBuilder();
  for (const [name, label] of [
    [paused ? "resume" : "pause", paused ? "เล่นต่อ" : "พัก"],
    ["skip", "ข้าม"],
    ["queue", "ดูคิว"],
    ["stop", "หยุด"],
  ]) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId("max:" + t.key + ":" + name)
        .setLabel(label)
        .setStyle(name === "stop" ? ButtonStyle.Danger : ButtonStyle.Secondary),
    );
  }
  return { embeds: [embed], components: [row] };
}
const titleCache = new Map(), titlePending = new Map();
async function title(t) {
  if (t.url === "!tone") return;
  const cached = titleCache.get(t.url);
  if (cached && cached.expires > Date.now()) {
    if (cached.title) t.title = cached.title;
    return;
  }
  if (require("./source-health").remaining()) return;
  let task = titlePending.get(t.url);
  if (!task) {
    task = (async () => {
      let name = null;
      try {
        const r = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(t.url),
          {signal: AbortSignal.timeout(5000)});
        if (r.ok) name = escapeMarkdown((await r.json()).title.replace(/[\r\n]/g," ")).slice(0,180);
      } catch {}
      titleCache.set(t.url,{title:name,expires:Date.now()+(name ? 3600000 : 30000)});
      if (titleCache.size > 2000) titleCache.delete(titleCache.keys().next().value);
      return name;
    })().finally(()=>titlePending.delete(t.url));
    titlePending.set(t.url,task);
  }
  const name = await task;
  if (name) t.title = name;
}
module.exports = { extra, commands, descriptions, list, panel, title };
function checkControl(vc, active, key, actual) {
  if (!vc) return "กรุณาเข้าห้องเสียงก่อน";
  if (active && active !== vc.id) return "กรุณาเข้าห้องเสียงเดียวกับบอต";
  if (key && actual !== key) return "ปุ่มนี้เป็นของเพลงก่อนหน้า";
}
module.exports.checkControl = checkControl;
