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
  move: "ย้ายเพลงตามเลขคิว เช่น 3 ไป 1",
  volume: "ปรับระดับเสียง 0–100",
  mode: "เลือกวิธีจัดคิว",
  join: "เรียกบอตเข้าห้องเสียง",
  leave: "ออกโดยเก็บคิวไว้",
  play: "เพิ่มลิงก์ YouTube หนึ่งเพลง",
  pause: "พักเพลง",
  resume: "เล่นต่อ",
  skip: "ข้ามเพลง",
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
            .setMaxValue(30)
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
    if (name === "play")
      c.addStringOption((o) =>
        o.setName("url").setDescription("ลิงก์ YouTube").setRequired(true),
      );
    if (name === "remove")
      c.addIntegerOption((o) =>
        o
          .setName("position")
          .setDescription("ลำดับในคิว")
          .setMinValue(1)
          .setMaxValue(30)
          .setRequired(true),
      );
    return c.toJSON();
  },
);
function list(q, current) {
  return [
    "🎧 " + (current ? current.title : "ยังไม่มีเพลงที่เล่น"),
    "คิวถัดไป (" + q.length + "/30)",
    ...q.map((t, i) => i + 1 + ". " + t.title.slice(0, 46)),
  ].join("\n");
}
function panel(t, paused) {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setAuthor({ name: paused ? "MAX Music • พักเพลง" : "MAX Music • กำลังเล่น" })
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
async function title(t) {
  if (t.url === "!tone") return;
  try {
    const r = await fetch(
      "https://www.youtube.com/oembed?format=json&url=" +
        encodeURIComponent(t.url),
      { signal: AbortSignal.timeout(5000) },
    );
    if (r.ok)
      t.title = escapeMarkdown(
        (await r.json()).title.replace(/[\r\n]/g, " "),
      ).slice(0, 180);
  } catch {}
}
module.exports = { extra, commands, descriptions, list, panel, title };
function checkControl(vc, active, key, actual) {
  if (!vc) return "กรุณาเข้าห้องเสียงก่อน";
  if (active && active !== vc.id) return "กรุณาเข้าห้องเสียงเดียวกับบอต";
  if (key && actual !== key) return "ปุ่มนี้เป็นของเพลงก่อนหน้า";
}
module.exports.checkControl = checkControl;
