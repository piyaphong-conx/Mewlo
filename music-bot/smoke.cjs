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
    // "เล่นเลย" button on every queue row (guest, mobile)
    assert.equal(await m.locator('.row [data-do^="playnow:"]').count(), 2);
    assert.equal(
      await m.getAttribute('.row:first-child [data-do^="playnow:"]', "aria-label"),
      "เล่นเพลงนี้เลย",
    );
    assert.equal(
      (await m.locator('.row:first-child [data-do^="playnow:"]').innerText()).trim(),
      "",
    );
    assert.equal(await m.locator('.row [aria-label="ลบออกจากคิว"] svg.lucide-trash-2, .row [aria-label="ลบออกจากคิว"] svg').count(), 2);
    // action icons line up in the same columns on every row
    const cols = await m.evaluate(() =>
      [...document.querySelectorAll(".sheet .row")].map((row) =>
        [...row.querySelectorAll(".rowacts > *")].map((el) =>
          Math.round(el.getBoundingClientRect().left),
        ),
      ),
    );
    assert.equal(cols.length, 2);
    assert.deepEqual(cols[0], cols[1], "row action columns misaligned");
    assert.equal(cols[0].length, 4);
    assert.ok(
      await m.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    for (const [pg, tag] of [
      [p, "desktop"],
      [m, "mobile"],
    ]) {
      await pg.waitForTimeout(500); await pg.screenshot({ path: shots + "/playnow-queue-" + tag + ".png" });
    }
    const order = r.s.queue.map((x) => x.key);
    await m.click('.row:nth-child(2) [data-do^="playnow:"]');
    await p.waitForTimeout(400);
    assert.equal(await m.locator("#ask[open]").count(), 0);
    assert.equal(r.s.queue.length, 2);
    assert.equal(r.s.queue[0].key, order[1]);
    assert.equal(r.s.queue[1].key, order[0]);
    assert.equal(r.s.mode, "fifo");
    // put the original order back for the following checks
    await m.click('.row:nth-child(2) [data-do^="playnow:"]');
    await p.waitForTimeout(400);
    assert.deepEqual(
      r.s.queue.map((x) => x.key),
      order,
    );
    await m.click('[data-do="up:1"]');
    await p.waitForFunction(
      () => document.querySelector(".row .grow small")?.textContent === "MAX",
    );
    await m.click('.row:first-child [aria-label="ลบออกจากคิว"]');
    await answer(m, "cancel");
    await m.waitForTimeout(250);
    assert.equal(r.s.queue.length, 2);
    await m.click('.row:first-child [aria-label="ลบออกจากคิว"]');
    await askOpen(m);
    await m.keyboard.press("Escape");
    await m.waitForSelector("#ask[open]", { state: "hidden" });
    await m.waitForTimeout(250);
    assert.equal(r.s.queue.length, 2);
    await m.click('.row:first-child [aria-label="ลบออกจากคิว"]');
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
    // themed dropdowns replace every native <select>
    for (const pg of [p, m]) assert.equal(await pg.locator("select").count(), 0);
    await p.goto("http://127.0.0.1:3880");
    await p.waitForSelector('.dd[data-dd="loop"] .ddbtn');
    const ddCheck = async (pg, name) => {
      const trig = pg.locator('.dd[data-dd="' + name + '"] .ddbtn');
      assert.equal(await trig.getAttribute("aria-haspopup"), "listbox");
      assert.equal(await trig.getAttribute("aria-expanded"), "false");
      return trig;
    };
    const ddOpened = async (pg, name) => {
      await pg.waitForSelector('.ddlist.show[role="listbox"]');
      assert.equal(
        await pg.getAttribute('.dd[data-dd="' + name + '"] .ddbtn', "aria-expanded"),
        "true",
      );
      assert.ok((await pg.locator('.ddlist [role="option"]').count()) >= 1);
      assert.equal(
        await pg.locator('.ddlist [role="option"][aria-selected="true"]').count(),
        1,
      );
      const box = await pg.locator(".ddlist").boundingBox();
      const vp = pg.viewportSize();
      assert.ok(box.x >= 0 && box.x + box.width <= vp.width + 1, "list outside viewport");
      assert.ok(box.y >= 0 && box.y + box.height <= vp.height + 1, "list outside viewport");
    };
    // loop: pick by click (desktop, admin)
    let trig = await ddCheck(p, "loop");
    const loop0 = r.s.loop;
    await trig.click();
    await ddOpened(p, "loop");
    await p.waitForFunction(() => getComputedStyle(document.querySelector(".ddlist")).opacity === "1"); await p.screenshot({ path: shots + "/dropdown-loop-desktop.png" });
    await p.click('.ddlist [role="option"][data-value="queue"]');
    await p.waitForSelector(".ddlist", { state: "detached" });
    await p.waitForTimeout(200);
    assert.equal(r.s.loop, "queue");
    assert.equal(await p.getAttribute('.dd[data-dd="loop"]', "data-value"), "queue");
    assert.equal(await trig.getAttribute("aria-expanded"), "false");
    // loop: keyboard (ArrowDown opens, End, Enter)
    await trig.focus();
    await p.keyboard.press("ArrowDown");
    await ddOpened(p, "loop");
    await p.keyboard.press("Home");
    await p.keyboard.press("ArrowDown");
    await p.keyboard.press("End");
    await p.keyboard.press("ArrowUp");
    await p.keyboard.press("Enter");
    await p.waitForSelector(".ddlist", { state: "detached" });
    await p.waitForTimeout(200);
    assert.equal(r.s.loop, "one");
    // Escape and outside click close without changing
    await trig.click();
    await ddOpened(p, "loop");
    await p.keyboard.press("Escape");
    await p.waitForSelector(".ddlist", { state: "detached" });
    assert.equal(await trig.getAttribute("aria-expanded"), "false");
    await trig.click();
    await ddOpened(p, "loop");
    await p.mouse.click(5, 400);
    await p.waitForSelector(".ddlist", { state: "detached" });
    assert.equal(r.s.loop, "one");
    // mode: keyboard with Space (desktop)
    trig = await ddCheck(p, "mode");
    await trig.click();
    await ddOpened(p, "mode");
    await p.waitForFunction(() => getComputedStyle(document.querySelector(".ddlist")).opacity === "1"); await p.screenshot({ path: shots + "/dropdown-mode-desktop.png" });
    await p.keyboard.press("Escape");
    await p.waitForSelector(".ddlist", { state: "detached" });
    await trig.focus();
    await p.keyboard.press(" ");
    await ddOpened(p, "mode");
    await p.keyboard.press("End");
    await p.keyboard.press(" ");
    await p.waitForSelector(".ddlist", { state: "detached" });
    await p.waitForTimeout(200);
    assert.equal(r.s.mode, "manual");
    // room + voice selects (admin toolbar)
    for (const name of ["room", "voice"]) {
      trig = await ddCheck(p, name);
      if (await trig.isDisabled()) continue;
      await trig.click();
      await ddOpened(p, name);
      await p.keyboard.press("Escape");
      await p.waitForSelector(".ddlist", { state: "detached" });
    }
    console.log("voice disabled:", await p.locator('.dd[data-dd="voice"] .ddbtn').isDisabled());
    // mobile guest: tap to open, tap option
    trig = await ddCheck(m, "loop");
    await trig.click();
    await ddOpened(m, "loop");
    await m.waitForFunction(() => getComputedStyle(document.querySelector(".ddlist")).opacity === "1"); await m.screenshot({ path: shots + "/dropdown-loop-mobile.png" });
    await m.locator('.ddlist [role="option"][data-value="off"]').click();
    await m.waitForSelector(".ddlist", { state: "detached" });
    await p.waitForTimeout(200);
    assert.equal(r.s.loop, "off");
    trig = await ddCheck(m, "mode");
    await trig.click();
    await ddOpened(m, "mode");
    await m.waitForFunction(() => getComputedStyle(document.querySelector(".ddlist")).opacity === "1"); await m.screenshot({ path: shots + "/dropdown-mode-mobile.png" });
    await m.locator('.ddlist [role="option"][data-value="fifo"]').click();
    await m.waitForSelector(".ddlist", { state: "detached" });
    await p.waitForTimeout(200);
    assert.equal(r.s.mode, "fifo");
    // playlist dropdown inside the library dialog
    r.db.exec(
      "CREATE TABLE IF NOT EXISTS playlists(guild TEXT,name TEXT,tracks TEXT,PRIMARY KEY(guild,name))",
    );
    r.db
      .prepare("INSERT OR REPLACE INTO playlists VALUES(?,?,?)")
      .run("1", "ชุดทดสอบ", JSON.stringify([{ url: "https://www.youtube.com/watch?v=Jg8YnXJ_kv4", title: "เพลง" }]));
    await p.reload();
    await p.waitForSelector('[data-do=library]');
    await p.click('[data-do="library"]');
    await p.waitForSelector('#modal[open] .dd[data-dd="playlist"] .ddbtn');
    assert.equal(await p.locator("select").count(), 0);
    await p.click('#modal .dd[data-dd="playlist"] .ddbtn');
    await ddOpened(p, "playlist");
    await p.keyboard.press("Escape");
    await p.waitForSelector(".ddlist", { state: "detached" });
    assert.equal(await p.locator("#modal[open]").count(), 1, "Escape closed the dialog");
    await p.click('#modal [data-do="close"]');
    for (const pg of [p, m]) assert.equal(await pg.locator("select").count(), 0);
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
