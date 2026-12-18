require("node:fs").mkdirSync("data", { recursive: true });
const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
const { commands } = require("./controls");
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
// never start yt-dlp from the smoke test: fake lengths for the songs it adds
require("./duration").impl.fetch = async (url) => (url.endsWith("Jg8YnXJ_kv4") ? 215 : null);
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
    // sakura petals: present, behind content, never take clicks
    await p.waitForSelector("#petals", { state: "attached" });
    assert.equal(
      await p.evaluate(() => getComputedStyle(document.querySelector("#petals")).pointerEvents),
      "none",
    );
    assert.equal(await p.locator("#root[aria-busy]").count(), 0);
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
    // stacked toast slides in instead of the old single bar
    await m.waitForSelector("#toast .toastitem.in");
    assert.match(await m.locator("#toast .toastitem").first().innerText(), /รับลิงก์แล้ว/);
    // inline validation instead of the native "Please fill out this field" bubble
    assert.equal(await m.getAttribute(".sheet form", "novalidate"), "");
    await m.fill("[name=input]", "");
    await m.click('.sheet form button.primary');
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
    await p.click('.sheet form button.primary');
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
      "เล่นเลย",
    );
    assert.equal(await m.locator('.row [aria-label="ลบออกจากคิว"] svg.lucide-trash-2, .row [aria-label="ลบออกจากคิว"] svg').count(), 2);
    // action icons line up in the same columns on every row (after row motion settles)
    await m.waitForFunction(() =>
      document
        .getAnimations()
        .every((x) => x.playState !== "running" || !x.effect?.target?.closest?.(".list")),
    );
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
      () => document.querySelector(".row .grow small")?.textContent.startsWith("Mewlo"),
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
        document.querySelector(".row .grow small").textContent.startsWith("Alice"),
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
    assert.equal(await p.locator(".empty svg.emptyart").count(), 1);
    assert.match(await p.locator(".empty h3").innerText(), /ยังไม่มีเพลงในคิว/);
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
    // real progress bar: fills from elapsed/duration, formats m:ss, freezes, resets, sweeps when null
    await m.click('[data-do="page:player"]');
    await p.reload();
    await p.waitForSelector(".deck");
    const timedTrack = (key, duration, ms, title) => ({
      ...sample,
      key,
      title,
      duration,
      r: { playbackDuration: ms },
    });
    const fillOf = (pg) =>
      pg.evaluate(() => {
        const mt = new DOMMatrix(getComputedStyle(document.querySelector(".progress i")).transform);
        return mt.a;
      });
    // elapsed sits left (#time), total right (#total); live streams have no total
    // elapsed sits left (#time), total right (#total); live streams have no total
    const shown = () => {
      const t = document.querySelector("#time")?.textContent || "",
        o = document.querySelector("#total")?.textContent || "";
      return o ? t + " / " + o : t;
    };
    const timeOf = (pg) => pg.evaluate(shown);
    const waitShown = (pg, re) =>
      pg.waitForFunction((src) => {
        const t = document.querySelector("#time")?.textContent || "",
          o = document.querySelector("#total")?.textContent || "";
        return new RegExp(src).test(o ? t + " / " + o : t);
      }, re);
    r.current = timedTrack("t1", 215, 65000, "เพลงมีความยาว");
    r.save();
    for (const pg of [p, m]) {
      await waitShown(pg, "^1:0[5-9] / 3:35$");
      assert.equal(await pg.locator(".progress.timed").count(), 1);
      assert.equal(await pg.locator(".progress.live").count(), 0);
      const f = await fillOf(pg);
      assert.ok(f > 0.29 && f < 0.33, "bar fill " + f);
    }
    // keeps moving between server updates (rAF)
    const t0 = await timeOf(m), f0 = await fillOf(m);
    await m.waitForTimeout(1600);
    assert.notEqual(await timeOf(m), t0, "time text advances");
    assert.ok((await fillOf(m)) > f0, "bar keeps filling");
    // now-playing card: one progress indicator, 16:9 cover, elapsed left / total right
    for (const pg of [p, m]) {
      assert.equal(await pg.locator(".wave, .eyebrow, .deck .bar, .deck svg.lucide-music, .tabs, .playlistbar").count(), 0);
      assert.equal(await pg.locator(".deck .eq").count(), 1);
      assert.equal(await pg.locator('[data-do="page:history"]').count(), 1, "one way to history");
      const geo = await pg.evaluate(() => {
        const art = document.querySelector(".deck .art"),
          a = art.getBoundingClientRect(),
          t = document.querySelector("#time").getBoundingClientRect(),
          o = document.querySelector("#total").getBoundingClientRect(),
          pr = document.querySelector(".progress").getBoundingClientRect();
        return { ratio: a.width / a.height, fit: getComputedStyle(art).objectFit, left: t.left - pr.left, right: pr.right - o.right, below: t.top >= pr.bottom - 1, h: pr.height };
      });
      assert.ok(Math.abs(geo.ratio - 16 / 9) < 0.05, "cover is 16:9: " + geo.ratio);
      assert.equal(geo.fit, "cover");
      assert.ok(Math.abs(geo.left) < 2 && Math.abs(geo.right) < 2 && geo.below, "elapsed left, total right, under the bar");
      assert.ok(geo.h >= 6, "bar thickness");
    }
    // volume label follows the slider
    await p.locator('[data-setting="volume"]').evaluate((el) => {
      el.value = "33";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    assert.equal(await p.locator(".volume small").innerText(), "33%");
    await p.reload();
    await p.waitForSelector(".deck");
    await m.waitForTimeout(500);
    const tshot = async (pg, tag) => {
      await pg.waitForTimeout(450);
      await pg.locator(".deck").screenshot({ path: shots + "/progress-" + tag + ".png" });
    };
    await tshot(p, "desktop-light");
    await tshot(m, "mobile-light");
    for (const pg of [p, m]) await pg.click('[data-do="theme"]');
    await tshot(p, "desktop-dark");
    await tshot(m, "mobile-dark");
    assert.ok((await fillOf(m)) > 0.29, "dark mode bar still filled");
    for (const pg of [p, m]) await pg.click('[data-do="theme"]');
    // pause freezes both time and bar
    const realPlayer = r.p;
    r.p = { state: { status: "paused" } };
    r.save();
    await m.waitForSelector(".progress.paused");
    const frozen = [await timeOf(m), await fillOf(m)];
    await m.waitForTimeout(1500);
    assert.deepEqual([await timeOf(m), await fillOf(m)], frozen, "frozen while paused");
    r.p = realPlayer;
    // track change resets the bar; hour-long songs use h:mm:ss
    r.current = timedTrack("t2", 3700, 0, "เพลงยาวเกินชั่วโมง");
    r.save();
    await waitShown(m, "^0:0[0-3] / 1:01:40$");
    assert.ok((await fillOf(m)) < 0.01, "bar reset on track change");
    // unknown duration (live stream): looping sweep and elapsed only
    r.current = timedTrack("t3", null, 12000, "ไลฟ์สด");
    r.save();
    await m.waitForSelector(".progress.live");
    assert.equal(await m.locator(".progress.timed").count(), 0);
    assert.match(await timeOf(m), /^0:1[2-9]$/);
    // length shows beside queue rows
    r.s.queue = [{ ...sample, key: "q1", title: "คิวมีความยาว", duration: 3725 }, { ...sample, key: "q2", title: "คิวไม่รู้ความยาว" }];
    r.save();
    await m.waitForFunction(() => document.querySelectorAll(".list .row").length === 2);
    const small = await m.locator(".list .row small.grow, .list .row .grow small").allInnerTexts();
    assert.match(small[0], /1:02:05/);
    assert.doesNotMatch(small[1], /\d:\d\d/);
    assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no horizontal scroll");
    r.s.queue = [];
    // reduced motion: no rAF loop, still fills in 1 s steps
    const rmx = await browser.newContext({ reducedMotion: "reduce" });
    const rmp = await rmx.newPage();
    r.current = timedTrack("t4", 215, 65000, "ลดการเคลื่อนไหว");
    r.save();
    await rmp.goto("http://127.0.0.1:3880");
    await waitShown(rmp, "^1:0[5-9] / 3:35$");
    const rf0 = await fillOf(rmp), rt0 = await timeOf(rmp);
    await rmp.waitForFunction((x) => !document.querySelector("#time").textContent.startsWith(x.split(" / ")[0]), rt0, { timeout: 3500 });
    assert.ok((await fillOf(rmp)) > rf0);
    await rmx.close();
    r.current = null;
    r.save();
    // night mode toggle persists across reloads
    const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
    const tp = await tctx.newPage();
    tp.on("dialog", (dlg) => {
      native.push(dlg.type() + ": " + dlg.message());
      dlg.dismiss().catch(() => {});
    });
    await tp.goto("http://127.0.0.1:3880");
    await tp.waitForSelector('[data-do="theme"]');
    assert.equal(await tp.getAttribute("html", "data-theme"), "light");
    await tp.click('[data-do="theme"]');
    assert.equal(await tp.getAttribute("html", "data-theme"), "dark");
    assert.equal(await tp.evaluate(() => localStorage.theme), "dark");
    await tp.reload();
    assert.equal(await tp.getAttribute("html", "data-theme"), "dark");
    await tp.waitForSelector('[data-do="theme"][aria-pressed="true"]');
    assert.ok(await tp.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await tp.click('[data-do="theme"]');
    assert.equal(await tp.evaluate(() => localStorage.theme), "light");
    await tctx.close();
    // reduced motion: no petals layer
    const rctx = await browser.newContext({ reducedMotion: "reduce" });
    const rp = await rctx.newPage();
    await rp.goto("http://127.0.0.1:3880");
    await rp.waitForSelector(".deck");
    await rp.waitForTimeout(300);
    assert.equal(await rp.locator("#petals").count(), 0);
    await rctx.close();
    // loading skeleton shows until the first state arrives
    const sctx = await browser.newContext();
    const sp = await sctx.newPage();
    let release;
    const held = new Promise((res) => (release = res));
    await sp.route("**/api", async (route) => {
      await held;
      await route.continue();
    });
    await sp.goto("http://127.0.0.1:3880");
    await sp.waitForSelector(".skeleton .sk-art");
    assert.equal(await sp.locator("#root[aria-busy=true]").count(), 1);
    release();
    await sp.waitForSelector(".deck");
    assert.equal(await sp.locator(".skeleton").count(), 0);
    await sctx.close();
    // command guide: served to guests too, searchable, copyable, never overflows
    const gres = await fetch("http://127.0.0.1:3881/guide.json");
    assert.equal(gres.status, 200);
    assert.equal((await gres.json()).groups.length, 6);
    const gctx = await browser.newContext({
      viewport: { width: 320, height: 640 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const gp = await gctx.newPage();
    gp.on("dialog", (dlg) => {
      native.push(dlg.type() + ": " + dlg.message());
      dlg.dismiss().catch(() => {});
    });
    await gp.goto("http://127.0.0.1:3881/?room=" + r.s.code);
    await gp.fill("input", "Guide Guest");
    await gp.press("input", "Enter");
    await gp.waitForSelector(".deck");
    await gp.click('header [data-do="page:guide"]');
    await gp.waitForSelector(".gcmd");
    assert.equal(await gp.locator(".gcmd").count(), commands.length);
    assert.equal(await gp.locator(".gstart .gsteps li").count() > 0, true);
    await gp.waitForTimeout(600);
    assert.ok(await gp.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await gp.fill(".gsearch input", "/playnow");
    assert.equal(await gp.locator(".gcmd").count(), 1);
    await gp.click('.gcmd [data-g="copy:/playnow"]');
    await gp.waitForSelector("#toast .toastitem.in");
    assert.match(await gp.locator("#toast .toastitem").last().innerText(), /คัดลอก \/playnow แล้ว/);
    assert.equal(await gp.evaluate(() => navigator.clipboard.readText()), "/playnow");
    await gp.fill(".gsearch input", "zzzzqq");
    assert.equal(await gp.locator(".gempty").count(), 1);
    await gp.fill(".gsearch input", "");
    assert.equal(await gp.locator(".gcmd").count(), commands.length);
    await gp.screenshot({ path: shots + "/guide-mobile.png" });

    // Isolated UI states: no Discord messages or audio are sent.
    const base = await (await fetch("http://127.0.0.1:3880/api",{
      method:"POST",headers:{origin:"http://127.0.0.1:3880","content-type":"application/json"},body:"{}"
    })).json();
    let view = {...base,admin:true,count:1,connected:true,playbackState:"buffering",elapsed:0,elapsedMs:0,
      discordUrl:"https://discord.com/channels/1/1",sourceResumeAt:0,retryAt:0,events:[],
      current:{key:"ui",title:"Mewlo UI Test",url:"https://www.youtube.com/watch?v=Jg8YnXJ_kv4",duration:222,by:"Mewlo"},
      queue:[]};
    view.stats={...view.stats,health:{discord:true,relay:true,database:true,sourceWaitMs:0}};
    const testQueue=Array.from({length:8},(_,i)=>({...view.current,key:"q"+i,title:"เพลงในคิว "+(i+1)}));
    for(const width of [1366,390,320]) {
      view.queue=testQueue;
      const ux=await browser.newPage({viewport:{width,height:844}});
      ux.setDefaultTimeout(7000);
      await ux.route("**/api", route=>route.fulfill({json:view}));
      await ux.goto("http://127.0.0.1:3880");
      await ux.waitForSelector(".deck");
      await ux.waitForTimeout(650);
      await ux.screenshot({path:shots+"/player-"+width+".png"});
      assert.match(await ux.locator("#playback-notice").innerText(),/กำลังโหลดเสียง/);
      assert.equal(await ux.locator(".discord-link").getAttribute("href"),view.discordUrl);
      assert.ok(await ux.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"overflow at "+width);
      if(width<700) {
        await ux.evaluate(()=>scrollTo(0,document.body.scrollHeight));
        await ux.waitForSelector("body.show-mini .mini-player",{state:"visible"});
        assert.ok(await ux.locator(".mini-player").evaluate(el => el.getBoundingClientRect().bottom <= document.querySelector("nav").getBoundingClientRect().top + 1));
        await ux.waitForTimeout(650);
        await ux.screenshot({path:shots+"/mini-"+width+".png"});
      }
      view={...view,current:null,queue:[],playbackState:"idle"};
      await ux.reload();await ux.waitForSelector(".deck");
      assert.equal(await ux.locator('.deck [data-do="resume"]').isDisabled(),true);
      assert.equal(await ux.locator('.deck [data-do="skip"]').isDisabled(),true);
      view={...view,sourceResumeAt:Date.now()+120000};
      await ux.reload();await ux.waitForSelector(".deck");
      assert.match(await ux.locator("#playback-notice").innerText(),/พักคำขอ YouTube · เหลือเวลา/);
      const idleView = view;
      view={...view,connected:false,autoPending:false,queue:[{key:"x",title:"Test",url:"!tone"}]};
      await ux.reload();await ux.waitForSelector(".deck");
      assert.match(await ux.locator("#playback-notice").innerText(),/Discord .*resume/);
      view={...view,recovering:true};
      await ux.reload();await ux.waitForSelector(".deck");
      assert.match(await ux.locator("#playback-notice").innerText(),/เชื่อมต่อห้องเสียง Discord/);
      view=idleView;
      view={...view,sourceResumeAt:0,retryAt:Date.now()+30000};
      await ux.reload();await ux.waitForSelector(".deck");
      assert.match(await ux.locator("#playback-notice").innerText(),/ลองเปิดเพลงเดิม/);
      await ux.click('[data-do="page:admin"]');
      await ux.waitForSelector(".system-health");
      await ux.waitForTimeout(650);
      await ux.screenshot({path:shots+"/admin-"+width+".png"});
      await ux.click('[data-do="theme"]');
      await ux.waitForTimeout(650);
      await ux.screenshot({path:shots+"/admin-dark-"+width+".png"});
      assert.ok(await ux.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await ux.close();
      view={...view,retryAt:0,playbackState:"buffering",current:{key:"ui",title:"Mewlo UI Test",url:"https://www.youtube.com/watch?v=Jg8YnXJ_kv4",duration:222,by:"Mewlo"}};
    }
    await gctx.close();
    assert.deepEqual(native, [], "native browser dialog fired");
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
    console.log(String(e.stack).split("\n").filter((l) => l.includes("smoke.cjs")).slice(0, 2).join("\n"));
    process.exit(1);
  });
