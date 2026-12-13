const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { commands, descriptions } = require("./controls");
const chapters = require("./guide");
const { buildGuide, GROUPS, CH } = require("./guide-data");
const guide = buildGuide();
const all = guide.groups.flatMap((g) => g.commands);

test("guide lists every Discord command exactly once, in a group", () => {
  assert.deepEqual(
    all.map((c) => c.name).sort(),
    commands.map((c) => c.name).sort(),
  );
  assert.equal(guide.total, commands.length);
  assert.equal(new Set(GROUPS.map((g) => g.id)).size, GROUPS.length);
  assert.deepEqual(
    guide.groups.map((g) => g.title),
    [
      "เล่นเพลงและควบคุม",
      "จัดการคิว",
      "เพลย์ลิสต์และประวัติ",
      "ห้องเสียง",
      "เว็บและการแชร์",
      "เฉพาะผู้ดูแล",
    ],
  );
});

test("guide text is the same text /help shows (guide.js is the single source)", () => {
  const json = JSON.stringify(guide);
  for (const c of chapters)
    for (const line of c.slice(2)) assert.ok(json.includes(JSON.stringify(line.slice(line.indexOf("|") + 1)).slice(1, -1)), line);
  for (const name of Object.values(CH)) assert.ok(chapters.some((c) => c[0] === name), name);
  // every command has Thai guide wording of its own, not just the one-line description
  for (const c of all) {
    assert.ok(
      chapters.some((ch) => ch.slice(2).some((l) => l.split("|")[0].split(" ")[0] === c.name)),
      c.name + " missing from guide.js",
    );
    assert.ok(c.detail.length >= c.description.length, c.name);
  }
});

test("options, choices and permissions come from controls.js", () => {
  const by = Object.fromEntries(all.map((c) => [c.name, c]));
  assert.equal(by.move.usage, "/move from to");
  assert.equal(by.queue.usage, "/queue [page]");
  assert.deepEqual(
    by.loop.options[0].choices.map((x) => x.value + "=" + x.name),
    ["one=เพลงเดียว", "queue=ทั้งคิว", "off=ปิด"],
  );
  assert.deepEqual(
    by.mode.options[0].choices.map((x) => x.name),
    ["Fair Queue", "มาก่อนเล่นก่อน", "จัดเอง"],
  );
  assert.equal(by.volume.options[0].max, 100);
  assert.equal(by.playnow.prefix, "!playnow <position>");
  assert.equal(by.loop.prefix, "!loop <one|queue|off>");
  assert.equal(by.move.prefix, "!move <from> <to>");
  assert.deepEqual(
    all.filter((c) => c.manageServer).map((c) => c.name),
    ["panel", "resetlink"],
  );
});

test("typed ! commands exist exactly for the commands the bot accepts with !", () => {
  for (const c of all) assert.equal(c.prefix !== null, Object.hasOwn(descriptions, c.name), c.name);
  assert.deepEqual([...guide.prefix.slashOnly].sort(), ["dashboard", "link", "panel", "qr", "resetlink", "share"]);
});

test("getting started explains joining a voice channel", () => {
  const text = JSON.stringify(guide.start);
  for (const part of ["/join", "/resume", "กรุณาเข้าห้องเสียงก่อน", "ห้องเสียงเดียวกับบอต", "Super Admin", "เชื่อมต่อ"])
    assert.ok(text.includes(part), part);
  assert.deepEqual(
    guide.trouble.items.map((x) => x.title),
    ["ไม่ได้ยินเสียง", "บอตอยู่คนละห้อง", "เข้าเว็บไม่ได้", "คำสั่งข้อความ"],
  );
});

test("GET /guide.json is public on the guest server and keeps the host/headers checks", async () => {
  const { webServer } = require("./web");
  const origin = "http://127.0.0.1:3897";
  const w = webServer(new Map(), false, 3897, origin);
  try {
    const res = await fetch(origin + "/guide.json");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /json/);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.deepEqual(await res.json(), JSON.parse(JSON.stringify(guide)));
    // a request with a foreign Host header is still refused (DNS-rebinding guard)
    const status = await new Promise((resolve, reject) =>
      require("node:http")
        .get({ host: "127.0.0.1", port: 3897, path: "/guide.json", headers: { host: "evil.example" } }, (res) => {
          res.resume();
          resolve(res.statusCode);
        })
        .on("error", reject),
    );
    assert.equal(status, 403);
  } finally {
    w.server.close();
  }
});
