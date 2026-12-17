const {
  ButtonBuilder,
  ActionRowBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
} = require("discord.js");
const pl = require("./playlists"),
  cf = require("./confirmation");
const { checkControl } = require("./controls");
const row = (...buttons) => new ActionRowBuilder().addComponents(...buttons);
const button = (id, label, danger = false) =>
  new ButtonBuilder()
    .setLabel(label)
    .setCustomId("max:music:" + id)
    .setStyle(danger ? ButtonStyle.Danger : ButtonStyle.Secondary);
function preview(j, page = 0) {
  const start = page * 18;
  const labels = j.items
    .slice(start, start + 18)
    .map((x, i) => start + i + 1 + ". " + x.title.slice(0, 58));
  const options = [];
  if (j.items.length)
    options.push(
      button("all:" + j.id, "เพิ่มทั้งหมด"),
      button("random:" + j.id, "สุ่ม 10"),
      button("choose:" + j.id, "เลือกเลขเพลง"),
    );
  if (j.single) options.push(button("one:" + j.id, "เฉพาะเพลงนี้"));
  options.push(button("cancel:" + j.id, "ยกเลิก"));
  const nav = [];
  if (page) nav.push(button("page:" + j.id + ":" + (page - 1), "ก่อนหน้า"));
  if (j.items.length > start + 18)
    nav.push(button("page:" + j.id + ":" + (page + 1), "ถัดไป"));
  return {
    content: [
      "🎧 " + j.name,
      j.items.length +
        " เพลง • ข้าม " +
        (j.read - j.items.length) +
        " รายการ" +
        (j.failed
          ? " • อ่านได้ไม่ครบ"
          : j.limit === 25
            ? " • Mix สูงสุด 25 เพลง"
            : ""),
      ...labels,
    ].join("\n"),
    components: [row(...options), ...(nav.length ? [row(...nav)] : [])],
  };
}
async function initiate(r, member, cmd, arg, key, send) {
  const block = checkControl(
    member?.voice.channel,
    r.conn?.joinConfig.channelId,
    key,
    r.current?.key,
  );
  if (block || r.s.disabled)
    return send({ content: block || "เซิร์ฟเวอร์ถูกระงับ" });
  const user = { id: member.id, discord: true };
  if (cf.destructive(cmd)) {
    const a = cf.ask(r, user, cmd, arg, key);
    return send(
      a.error
        ? { content: a.error }
        : {
            content: a.question,
            components: [
              row(
                button("yes:" + a.id, "ยืนยัน", true),
                button("no:" + a.id, "ยกเลิก"),
              ),
            ],
          },
    );
  }
  const j = pl.start(r, user, arg);
  if (j.error) return send({ content: j.error });
  const msg = await send({ content: "กำลังอ่านเพลย์ลิสต์…" });
  let last = 0;
  while (!j.done) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    if (!j.done && Date.now() - last > 3500) {
      await msg.edit({ content: "กำลังอ่านเพลย์ลิสต์ • " + j.read + " รายการ" });
      last = Date.now();
    }
  }
  return msg.edit(preview(j));
}
async function click(i, r) {
  const [, , cmd, id, n] = i.customId.split(":");
  const user = { id: i.user.id };
  const reply = (content) =>
    i.reply({ content, flags: MessageFlags.Ephemeral });
  const update = (content) => i.update({ content, components: [] });
  if (cmd === "yes" || cmd === "no") {
    const result = cf.confirm(r, user, id, i.member, cmd === "no");
    if (result === "หมดอายุหรือไม่ใช่ผู้ขอ") return reply(result);
    return update(result);
  }
  const job = pl.find(r, user, id);
  if (!job) return reply("รายการหมดอายุหรือไม่ใช่ผู้ขอ");
  if (cmd === "page") return i.update(preview(job, Number(n)));
  if (cmd === "choose")
    return i.showModal(
      new ModalBuilder()
        .setTitle("เลือกเพลง")
        .setCustomId("max:music:selected:" + id)
        .addComponents(
          row(
            new TextInputBuilder()
              .setCustomId("numbers")
              .setLabel("เลขเพลง เช่น 1,3-5,9")
              .setStyle(TextInputStyle.Short)
              .setMaxLength(1900),
          ),
        ),
    );
  const selection =
    cmd === "selected" ? i.fields.getTextInputValue("numbers") : cmd;
  const result = r.discord(i.member, "import", { id, selection });
  if (pl.find(r, user, id)) return reply(result);
  return update(result);
}
module.exports = { initiate, click, preview };
