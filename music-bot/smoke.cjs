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
    const native = [];
    for (const t of [p, m]) {
      t.setDefaultTimeout(5500);
      t.on("pageerror", (e) => console.log(e.message));
      t.on("dialog", (dlg) => {
        native.push(dlg.type() + ": " + dlg.message());
        dlg.dismiss().catch(() => {});
      });
    }
    const shots = "data/shots";
    require("node:fs").mkdirSync(shots, { recursive: true });
    const askOpen = async (t) => {
      await t.waitForSelector("#ask[open]", { state: "visible" });
      await t.waitForFunction(() => {
        const d = document.querySelector("#ask");
        return (
          getComputedStyle(d).opacity === "1" &&
          d.getAnimations().every((x) => x.playState === "finished")
        );
      });
    };
    const answer = async (t, which) => {
      await askOpen(t);
      await t.click('#ask [data-ask="' + which + '"]');
      await t.waitForSelector("#ask[open]", { state: "hidden" });
    };
    await p.goto("http://127.0.0.1:3880");
    await p.waitForSelector(".deck");
    await p.screenshot({ path: "data/desktop.png" });
    await m.goto("http://127.0.0.1:3881/?room=" + r.s.code);
    await m.waitForFunction(
      () => document.querySelector(".welcome img")?.naturalWidth > 0,
    );
    await m.screenshot({ path: "data/welcome.png" });
    assert.equal(await m.getAttribute(".welcome form", "novalidate"), "");
    await m.click(".welcome button");
    await m.waitForSelector(".welcome .fielderror:not([hidden])");
    assert.equal(
      await m.locator(".welcome .fielderror").innerText(),
      "กรุณากรอกชื่อเล่น",
    );
    assert.equal(
      await m.getAttribute(".welcome input", "aria-invalid"),
      "true",
    );
    assert.equal(
      await m.evaluate(
        () => document.querySelector(".welcome input").validity.valid,
      ),
      false,
    );
    await m.screenshot({ path: shots + "/inline-error-nickname-mobile.png" });
    await m.fill("input", "Alice");
    await m.press("input", "Enter");
    await m.waitForSelector(".deck");
    await m.fill("[name=input]", "https://youtu.be/Jg8YnXJ_kv4");
    await m.press("[name=input]", "Enter");
    await p.waitForSelector(".row");
    // inline validation instead of the native "Please fill out this field" bubble
    assert.equal(await m.getAttribute(".sheet form", "novalidate"), "");
    await m.fill("[name=input]", "");
    await m.click('.sheet form button[aria-label="เพิ่มเพลง"]');
    await m.waitForSelector("#input-error:not([hidden])");
    assert.equal(
      await m.locator("#input-error").innerText(),
      "กรุณาวางลิงก์ YouTube",
    );
    assert.equal(
      await m.getAttribute(".sheet input[name=input]", "aria-invalid"),
      "true",
    );
    assert.equal(
      await m.getAttribute(".sheet input[name=input]", "aria-describedby"),
      "input-error",
    );
    assert.equal(await m.locator(".sheet form.invalid").count(), 1);
    await m.screenshot({ path: shots + "/inline-error-mobile.png" });
    await p.fill("[name=input]", "");
    await p.click('.sheet form button[aria-label="เพิ่มเพลง"]');
    await p.waitForSelector("#input-error:not([hidden])");
    assert.equal(
      await p.locator("#input-error").innerText(),
      "กรุณาวางลิงก์ YouTube",
    );
    await p.screenshot({ path: shots + "/inline-error-desktop.png" });
    await m.fill("[name=input]", "https://example.com/x");
    assert.equal(await m.locator("#input-error").isVisible(), false);
    await m.press("[name=input]", "Enter");
    await m.waitForSelector("#input-error:not([hidden])");
    assert.equal(
      await m.locator("#input-error").innerText(),
      "ลิงก์ YouTube ไม่ถูกต้อง",
    );
    await m.screenshot({ path: shots + "/inline-error-invalid-mobile.png" });
    await m.fill("[name=input]", "");
    assert.equal(r.s.queue.length, 1);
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
    await m.click('.row:first-child [aria-label="ลบเพลง"]');
    await answer(m, "cancel");
    await m.waitForTimeout(250);
    assert.equal(r.s.queue.length, 2);
    await m.click('.row:first-child [aria-label="ลบเพลง"]');
    await askOpen(m);
    await m.keyboard.press("Escape");
    await m.waitForSelector("#ask[open]", { state: "hidden" });
    await m.waitForTimeout(250);
    assert.equal(r.s.queue.length, 2);
    await m.click('.row:first-child [aria-label="ลบเพลง"]');
    await answer(m, "ok");
    await p.waitForFunction(
      () =>
        document.querySelectorAll(".row").length === 1 &&
        document.querySelector(".row .grow small").textContent === "Alice",
    );
    await m.locator('[data-setting="volume"]').fill("45");
    await p.waitForFunction(
      () => document.querySelector('[data-setting="volume"]').value === "45",
    );
    await m.click('[data-do="clear"]');
    await askOpen(m);
    assert.equal(await m.getAttribute("#ask", "role"), "dialog");
    assert.equal(await m.getAttribute("#ask", "aria-modal"), "true");
    assert.match(
      await m.locator("#ask-text").innerText(),
      /ล้างคิวที่รอ \d+ เพลงหรือไม่\?/,
    );
    assert.equal(await m.locator("#ask .dangerbtn").count(), 1);
    assert.ok(
      await m.evaluate(() =>
        document.querySelector("#ask").contains(document.activeElement),
      ),
    );
    await m.screenshot({ path: shots + "/dialog-clear-mobile.png" });
    await answer(m, "cancel");
    await m.waitForTimeout(250);
    assert.equal(r.s.queue.length, 1);
    await m.setViewportSize({ width: 1366, height: 820 });
    await m.click('[data-do="clear"]');
    await askOpen(m);
    await m.screenshot({ path: shots + "/dialog-clear-desktop.png" });
    await m.setViewportSize({ width: 390, height: 844 });
    await answer(m, "ok");
    await p.waitForSelector(".empty");
    // prompt and alert variants (helpers for future use)
    for (const [page, tag] of [
      [p, "desktop"],
      [m, "mobile"],
    ]) {
      await page.evaluate(() => {
        window.__promptResult = "pending";
        ui.prompt("ตั้งชื่อเพลย์ลิสต์", {
          placeholder: "ชื่อเพลย์ลิสต์",
          okText: "บันทึก",
        }).then((v) => (window.__promptResult = v));
      });
      await askOpen(page);
      await page.fill("#ask input", "เพลงโปรด");
      await page.screenshot({ path: shots + "/dialog-prompt-" + tag + ".png" });
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => window.__promptResult !== "pending");
      assert.equal(
        await page.evaluate(() => window.__promptResult),
        "เพลงโปรด",
      );
      await page.evaluate(() => {
        ui.alert("บันทึกเพลย์ลิสต์เรียบร้อยแล้ว");
      });
      await askOpen(page);
      assert.equal(await page.locator('#ask [data-ask="cancel"]').count(), 0);
      await page.screenshot({ path: shots + "/dialog-alert-" + tag + ".png" });
      await answer(page, "ok");
    }
    assert.deepEqual(native, [], "native browser dialog fired");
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
      "PASS mobile, guest, sync, remove, QR, track change without SSE, history, custom dialogs, no native dialog",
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
