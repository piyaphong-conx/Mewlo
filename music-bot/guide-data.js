// Command guide for the web UI (GET /guide.json).
// One source of truth: command names, options and permissions come from controls.js,
// the Thai wording comes from guide.js (the same text /help shows in Discord).
// Only grouping, the "getting started" steps and the labels below are web-specific.
const { commands, descriptions, checkControl } = require("./controls");
const chapters = require("./guide");

// guide.js chapter titles this module relies on (a test fails if one is renamed)
const CH = {
  start: "เริ่มใช้งาน",
  queue: "คิวและเสียง",
  share: "แชร์และเชิญเพื่อน",
  web: "เว็บและมือถือ",
  admin: "ผู้ดูแล",
  fix: "แก้ปัญหา",
};
// web-only grouping of every command; a test fails if a command is missing or listed twice
const GROUPS = [
  {
    id: "play",
    title: "เล่นเพลงและควบคุม",
    icon: "play",
    names: ["play", "playlist", "playnow", "pause", "resume", "skip", "now", "volume", "tone"],
  },
  {
    id: "queue",
    title: "จัดการคิว",
    icon: "list-music",
    chapter: CH.queue,
    names: ["queue", "remove", "move", "shuffle", "clear", "loop", "mode"],
  },
  {
    id: "lists",
    title: "เพลย์ลิสต์และประวัติ",
    icon: "bookmark",
    names: ["saveplaylist", "loadplaylist", "history"],
  },
  {
    id: "voice",
    title: "ห้องเสียง",
    icon: "mic",
    names: ["join", "leave", "stop"],
  },
  {
    id: "web",
    title: "เว็บและการแชร์",
    icon: "share-2",
    chapter: CH.share,
    tips: CH.web,
    names: ["link", "share", "qr", "dashboard", "help"],
  },
  {
    id: "admin",
    title: "เฉพาะผู้ดูแล",
    icon: "shield",
    chapter: CH.admin,
    names: ["panel", "resetlink"],
  },
];

const chapter = (name) => {
  const c = chapters.find((x) => x[0] === name);
  if (!c) throw new Error("guide.js has no chapter " + name);
  return { title: c[0], intro: c[1], lines: c.slice(2) };
};
const split = (line) => {
  const i = line.indexOf("|");
  return [line.slice(0, i), line.slice(i + 1)];
};
const tips = (name) =>
  chapter(name)
    .lines.map(split)
    .filter(([k]) => k.startsWith("•"))
    .map(([k, v]) => ({ title: k.slice(1), text: v }));
const tip = (name, title) => {
  const t = tips(name).find((x) => x.title === title);
  if (!t) throw new Error("guide.js has no tip " + title);
  return t;
};
// "history page" -> detail text of /history
const details = () => {
  const map = new Map();
  for (const c of chapters)
    for (const line of c.slice(2)) {
      const [k, v] = split(line);
      if (!k.startsWith("•")) map.set(k.split(" ")[0], v);
    }
  return map;
};

function option(o) {
  return {
    name: o.name,
    description: o.description,
    required: !!o.required,
    kind: o.type === 4 ? "number" : "text",
    min: o.min_value,
    max: o.max_value,
    maxLength: o.max_length,
    choices: (o.choices || []).map((c) => ({ name: c.name, value: c.value })),
  };
}
function entry(c, detail) {
  const options = (c.options || []).map(option);
  const slash =
    "/" + c.name + options.map((o) => (o.required ? " " + o.name : " [" + o.name + "]")).join("");
  const typed = Object.hasOwn(descriptions, c.name);
  const prefix = typed
    ? "!" +
      c.name +
      options
        .map((o) =>
          o.choices.length
            ? " <" + o.choices.map((x) => x.value).join("|") + ">"
            : o.required
              ? " <" + o.name + ">"
              : " [" + o.name + "]",
        )
        .join("")
    : null;
  return {
    name: c.name,
    usage: slash,
    description: c.description,
    detail: detail || c.description,
    options,
    prefix,
    manageServer: c.default_member_permissions != null,
  };
}

function buildGuide() {
  const detail = details(),
    byName = new Map(commands.map((c) => [c.name, c]));
  const groups = GROUPS.map((g) => ({
    id: g.id,
    title: g.title,
    icon: g.icon,
    intro: g.chapter ? chapter(g.chapter).intro : "",
    commands: g.names.map((n) => entry(byName.get(n), detail.get(n))),
    notes: g.tips ? tips(g.tips) : [],
  }));
  const fix = chapter(CH.fix);
  const needVoice = checkControl(null),
    sameVoice = checkControl({ id: "a" }, "b");
  return {
    total: commands.length,
    start: {
      title: "เริ่มต้นใช้งาน: เอาบอตเข้าห้องเสียง",
      intro: chapter(CH.start).intro,
      steps: [
        {
          title: "เข้าห้องเสียงใน Discord ก่อน",
          text:
            "ต้องอยู่ในห้องเสียงก่อนสั่งบอต ถ้ายังไม่อยู่ บอตจะตอบว่า “" +
            needVoice +
            "”",
        },
        {
          title: "พิมพ์ /join ในห้องข้อความของบอต",
          text: detail.get("join"),
          command: "join",
        },
        {
          title: "เล่นต่อจากคิวที่เก็บไว้",
          text: detail.get("resume"),
          command: "resume",
        },
        {
          title: "ขอเพลง",
          text: detail.get("play"),
          command: "play",
        },
      ],
      notes: [
        {
          title: "ต้องอยู่ห้องเดียวกับบอต",
          text: chapter(CH.queue).intro + " ไม่เช่นนั้นบอตจะตอบว่า “" + sameVoice + "”",
        },
        {
          title: "บอตเข้าห้องไม่ได้",
          text:
            "ตรวจสิทธิ์ของบอตในห้องข้อความและห้องเสียงนั้น: " +
            tip(CH.admin, "สิทธิ์บอต").text,
        },
        {
          title: "เปลี่ยนห้องเสียง",
          text: tip(CH.fix, "บอตอยู่คนละห้อง").text,
        },
        {
          title: "Super Admin",
          text:
            "เฉพาะเจ้าของระบบ: " +
            tip(CH.admin, "Super Admin").text +
            " แขกบนเว็บเลือกห้องเสียงเองไม่ได้",
        },
      ],
    },
    groups,
    trouble: { title: fix.title, intro: fix.intro, items: tips(CH.fix) },
    prefix: {
      note:
        "ในห้องข้อความของบอต พิมพ์ ! นำหน้าแทน / ได้ เช่น !play ลิงก์ หรือ !skip ส่วนคำสั่งที่ไม่มี ! ใช้ / เท่านั้น",
      slashOnly: commands.filter((c) => !Object.hasOwn(descriptions, c.name)).map((c) => c.name),
    },
  };
}
let cached;
const guideData = () => (cached ||= buildGuide());
module.exports = { buildGuide, guideData, GROUPS, CH };
