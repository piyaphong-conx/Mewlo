const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
} = require("discord.js");
const QR = require("qrcode");
const guide = require("./guide");
const { extra } = require("./controls");
const privateFlag = MessageFlags.Ephemeral;
const row = (...items) => new ActionRowBuilder().addComponents(...items);
const button = (id, label, style = ButtonStyle.Secondary) =>
  new ButtonBuilder()
    .setCustomId("max:room:" + id)
    .setLabel(label)
    .setStyle(style);
const url = (r) =>
  (process.env.GUEST_ORIGIN || "http://127.0.0.1:3781") + "/?room=" + r.s.code;
const open = (r) =>
  new ButtonBuilder()
    .setLabel("เปิดเว็บขอเพลง")
    .setURL(url(r))
    .setStyle(ButtonStyle.Link);
const page = (n = 0) => {
  const [name, intro, ...lines] = guide[n];
  return {
    embeds: [
      new EmbedBuilder()
        .setColor(0xec5495)
        .setTitle("MAX Music • " + name)
        .setDescription(
          intro +
            "\n\n" +
            lines
              .map((l) => {
                const [k, v] = l.split("|");
                return (
                  (k.startsWith("•")
                    ? "**" + k.slice(1) + "**"
                    : "`/" + k + "`") +
                  "  " +
                  v
                );
              })
              .join("\n\n"),
        ),
    ],
    components: [0, 3].map((start) =>
      row(
        ...guide
          .slice(start, start + 3)
          .map(([label], i) =>
            button(
              "guide" + (start + i),
              label,
              start + i === n ? ButtonStyle.Primary : ButtonStyle.Secondary,
            ),
          ),
      ),
    ),
  };
};
function permanent(r) {
  return {
    embeds: [
      new EmbedBuilder()
        .setColor(0xec5495)
        .setTitle("MAX MUSIC • " + r.room.guild.name)
        .setDescription(
          "เข้าห้องเสียงใน Discord เพื่อฟังเพลง\nวางลิงก์ YouTube ที่นี่ หรือกดเปิดเว็บเพื่อตั้งชื่อแล้วขอเพลง",
        ),
    ],
    components: [
      row(
        button("dashboard", "เปิดเว็บ", ButtonStyle.Primary),
        button("queue", "ดูคิว"),
        button("qr", "QR Code"),
        button("help", "คู่มือ"),
      ),
    ],
  };
}
async function publish(r) {
  if (r.publishing) return "กำลังสร้างแผงอยู่";
  r.publishing = true;
  try {
    const data = permanent(r);
    if (r.s.panelId) {
      try {
        await r.room.messages.edit(r.s.panelId, data);
        return "อัปเดตแผงเดิมแล้ว";
      } catch (e) {
        if (e.code !== 10008) throw e;
      }
    }
    const m = await r.room.send(data);
    r.s.panelId = m.id;
    r.save("สร้างแผงขอเพลง");
    return "สร้างแผงแล้ว สามารถปักหมุดข้อความของบอตได้";
  } finally {
    r.publishing = false;
  }
}
async function route(i, r) {
  const [, key, action] = i.isButton() ? i.customId.split(":") : [];
  const cmd = action || i.commandName;
  const reply = (data) =>
    i.reply({
      flags: privateFlag,
      ...(typeof data === "string" ? { content: data } : data),
    });
  if (!r) return reply("กำลังเริ่มระบบหรือยังไม่ได้ตั้งค่าเซิร์ฟเวอร์นี้");
  if (i.channelId !== r.room.id) return reply("ใช้คำสั่งใน <#" + r.room.id + ">");
  if (i.customId?.startsWith("max:music:"))
    return require("./music-actions").click(i, r);
  const input = i.options?.data?.[0]?.value;
  if (
    require("./confirmation").destructive(cmd) ||
    cmd === "playlist" ||
    (cmd === "play" && require("./playlists").source(input))
  ) {
    return require("./music-actions").initiate(
      r,
      i.member,
      cmd,
      input,
      key,
      async (data) => {
        await i.reply({ ...data, flags: privateFlag });
        return { edit: (update) => i.editReply(update) };
      },
    );
  }
  if (cmd === "help") return reply(page());
  if (/^guide[0-5]$/.test(cmd)) return i.update(page(+cmd.slice(-1)));
  if (!Object.hasOwn(extra, cmd) && cmd !== "rotate") {
    return reply(
      r.discord(
        i.member,
        cmd,
        cmd === "move"
          ? [i.options.getInteger("from"), i.options.getInteger("to")].join(" ")
          : i.options?.data?.[0]?.value,
        key === "room" ? undefined : key,
      ),
    );
  }
  if (
    ["panel", "resetlink", "rotate"].includes(cmd) &&
    !i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)
  )
    return reply("ต้องมีสิทธิ์จัดการเซิร์ฟเวอร์");
  if (r.s.disabled) return reply("เซิร์ฟเวอร์ถูกระงับ");
  if (cmd === "panel") {
    await i.deferReply({ flags: privateFlag });
    return i.editReply(await publish(r));
  }
  if (cmd === "resetlink")
    return reply({
      content: "ลิงก์และ QR เดิมจะใช้ไม่ได้ ยืนยันภายใน 60 วินาที?",
      components: [
        row(
          button(
            "rotate:" + r.s.code + ":" + Date.now(),
            "ยืนยันเปลี่ยนลิงก์",
            ButtonStyle.Danger,
          ),
        ),
      ],
    });
  if (cmd === "rotate") {
    const [, , , code, time] = i.customId.split(":");
    if (code !== r.s.code || !(Date.now() - Number(time) < 60000))
      return i.update({
        content: "หมดอายุแล้ว ใช้ /resetlink อีกครั้ง",
        components: [],
      });
    r.act({ admin: true, by: i.member.displayName }, "rotate");
    return i.update({
      content: "เปลี่ยนลิงก์แล้ว ใช้ /share เพื่อส่งให้เพื่อน\n" + url(r),
      components: [],
    });
  }
  if (cmd === "link") return reply(url(r));
  const info =
    "ห้องเสียง <#" +
    r.s.voice +
    "> • " +
    r.count +
    " ผู้ฟัง • รอ " +
    r.s.queue.length +
    " เพลง";
  if (cmd === "dashboard")
    return reply({ content: info, components: [row(open(r))] });
  const shared = cmd === "share";
  await i.deferReply(shared ? {} : { flags: privateFlag });
  const data = {
    content:
      "**MAX Music** • " + info + "\nตั้งชื่อเล่นบนเว็บแล้วเพิ่มเพลง ฟังเสียงใน Discord",
    components: [row(open(r), button("queue", "ดูคิว"), button("help", "คู่มือ"))],
  };
  if (i.appPermissions?.has(PermissionFlagsBits.AttachFiles))
    data.files = [
      {
        attachment: await QR.toBuffer(url(r), { width: 420 }),
        name: "MAX-Music-QR.png",
      },
    ];
  else data.content += "\nต้องเปิดสิทธิ์แนบไฟล์ให้บอตเพื่อแสดง QR";
  return i.editReply(data);
}
module.exports = { route, page, permanent, url, publish };
