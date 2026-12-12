require("node:fs").mkdirSync("data", { recursive: true });
const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
const { Session } = require("./session"),
  { webServer } = require("./web"),
  { Collection } = require("discord.js");
const db = new (require("node:sqlite").DatabaseSync)(":memory:");
db.exec("CREATE TABLE rooms(id TEXT PRIMARY KEY,state TEXT NOT NULL)");
const rooms = new Map();
const a = webServer(rooms, true, 3880, "http://127.0.0.1:3880"),
  g = webServer(rooms, false, 3881, "http://127.0.0.1:3881");
const r = new Session(
  {
    guild: {
      id: "1",
      name: "ทดสอบ",
      channels: {
        cache: new Collection([
          ["1", { id: "1", type: 2, name: "ล็อบบี้", members: new Collection() }],
        ]),
      },
    },
  },
  db,
  () => {
    a.notify();
    g.notify();
  },
);
rooms.set("1", r);
r.s.voice = "1";
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 1366, height: 820 } }),
      m = await browser.newPage({ viewport: { width: 390, height: 844 } });
    for (const t of [p, m]) {
      t.setDefaultTimeout(5500);
      t.on("pageerror", (e) => console.log(e.message));
    }
    await p.goto("http://127.0.0.1:3880");
    await p.waitForSelector(".deck");
    await p.screenshot({ path: "data/desktop.png" });
    await m.goto("http://127.0.0.1:3881/?room=" + r.s.code);
    await m.waitForFunction(
      () => document.querySelector(".welcome img")?.naturalWidth > 0,
    );
    await m.screenshot({ path: "data/welcome.png" });
    await m.fill("input", "Alice");
    await m.press("input", "Enter");
    await m.waitForSelector(".deck");
    await m.fill("[name=input]", "https://youtu.be/Jg8YnXJ_kv4");
    await m.press("[name=input]", "Enter");
    await p.waitForSelector(".row");
    await m.waitForSelector(".row");
    assert.equal(await m.locator("nav").count(), 0);
    assert.ok(
      await m.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await m.waitForFunction(
      () => document.querySelector(".row img")?.naturalWidth > 0,
    );
    await m.waitForTimeout(700);
    await m.screenshot({ path: "data/mobile.png" });
    await p.fill("[name=input]", "https://youtu.be/Jg8YnXJ_kv4");
    await p.press("[name=input]", "Enter");
    await m.waitForSelector(".row:nth-child(2)");
    await m.click('[data-do="up:1"]');
    await p.waitForFunction(
      () => document.querySelector(".row .grow small")?.textContent === "MAX",
    );
    m.once("dialog", (d) => d.dismiss());
    await m.click('.row:first-child [aria-label="ลบเพลง"]');
    await m.waitForTimeout(250);
    assert.equal(r.s.queue.length, 2);
    m.once("dialog", (d) => d.accept());
    await m.click('.row:first-child [aria-label="ลบเพลง"]');
    await p.waitForFunction(
      () =>
        document.querySelectorAll(".row").length === 1 &&
        document.querySelector(".row .grow small").textContent === "Alice",
    );
    await m.locator('[data-setting="volume"]').fill("45");
    await p.waitForFunction(
      () => document.querySelector('[data-setting="volume"]').value === "45",
    );
    m.once("dialog", (d) => d.accept());
    await m.click('[data-do="clear"]');
    await p.waitForSelector(".empty");
    await p.click("header [data-do=share]");
    await p.waitForFunction(
      () => document.querySelector("dialog img")?.naturalWidth > 0,
    );
    await m.evaluate(() => events.close());
    await m.fill("[name=input]", "ข้อความทดสอบ");
    const sample = {
      url: "https://www.youtube.com/watch?v=Jg8YnXJ_kv4",
      owner: "a",
      by: "Test",
      key: "song1",
      title: "เพลงตัวอย่างหนึ่ง",
      r: { playbackDuration: 5000 },
    };
    r.current = sample;
    await m.waitForFunction(
      () => document.querySelector(".deck h2")?.textContent === "เพลงตัวอย่างหนึ่ง",
      null,
      { timeout: 12000 },
    );
    r.s.history = [{ ...sample, at: Date.now() }];
    r.current = { ...sample, title: "เพลงตัวอย่างสอง", key: "song2" };
    await m.waitForFunction(
      () => document.querySelector(".deck h2")?.textContent === "เพลงตัวอย่างสอง",
      null,
      { timeout: 12000 },
    );
    assert.equal(await m.inputValue("[name=input]"), "ข้อความทดสอบ");
    await m.click('[data-do="page:history"]');
    assert.match(await m.locator(".row").innerText(), /เพลงตัวอย่างหนึ่ง/);
    console.log(
      "PASS mobile, guest, sync, remove, QR, track change without SSE, history",
    );
  } finally {
    await browser.close();
    a.server.close();
    g.server.close();
  }
})()
  .then(() => process.exit(0))
  .catch((e) => {
    console.log(e.message);
    process.exit(1);
  });
