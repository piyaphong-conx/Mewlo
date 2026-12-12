const root = document.querySelector("#root"),
  modal = document.querySelector("#modal"),
  toast = document.querySelector("#toast");
let room =
    new URLSearchParams(location.search).get("room") || localStorage.room,
  d,
  page = "player",
  drag,
  timer,
  version = 0,
  stamp;
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (name) => '<i data-lucide="' + name + '"></i>';
const btn = (action, i, text = "", cls = "ghost", hint = "") =>
  '<button type="button" class="' +
  cls +
  '" data-do="' +
  esc(action) +
  '" aria-label="' +
  esc(hint || text || action) +
  '">' +
  icon(i) +
  text +
  "</button>";
const img = (t) =>
  t && t.url !== "!tone"
    ? "https://i.ytimg.com/vi/" + t.url.slice(-11) + "/hqdefault.jpg"
    : "/cat.png";
const opt = (id, label, value) =>
  '<option value="' +
  esc(id) +
  '" ' +
  (id === value ? "selected" : "") +
  ">" +
  esc(label) +
  "</option>";
function tell(s) {
  toast.hidden = false;
  toast.textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => (toast.hidden = true), 3200);
}
async function api(cmd, arg) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room, cmd, arg }),
  });
  return res.json();
}
async function act(cmd, arg) {
  try {
    const r = await api(cmd, arg);
    if (r.message || r.error) tell(r.message || r.error);
    await sync();
  } catch {
    tell("เชื่อมต่อไม่ได้");
  }
}
function row(t, i, history = false) {
  const move = (d.admin || d.guest) && !d.disabled && !history;
  return (
    '<div class="row" data-key="' +
    t.key +
    '" draggable="' +
    move +
    '">' +
    (move ? icon("grip-vertical") : "") +
    "<small>" +
    (i + 1) +
    '</small><img alt="" src="' +
    img(t) +
    '"><div class="grow"><b>' +
    esc(t.title) +
    "</b><small>" +
    esc(t.by) +
    "</small></div>" +
    (history
      ? btn("again:" + t.key, "plus", "", "ghost", "เพิ่มอีกครั้ง")
      : (move
          ? (i ? btn("up:" + i, "chevron-up", "", "ghost", "เลื่อนขึ้น") : "") +
            (i < d.queue.length - 1
              ? btn("down:" + i, "chevron-down", "", "ghost", "เลื่อนลง")
              : "")
          : "") +
        (move ? btn("remove:" + t.key, "x", "", "ghost", "ลบเพลง") : "")) +
    "</div>"
  );
}
function player() {
  const t = d.current,
    a = (d.admin || d.guest) && !d.disabled;
  const wave = Array.from(
    { length: 65 },
    (_, i) =>
      '<i style="height:' +
      Math.round(5 + 22 * Math.abs(Math.sin(i * 4) * Math.cos(i * 0.19))) +
      "px;animation-delay:-" +
      i * 0.17 +
      's"></i>',
  ).join("");
  return (
    '<div class="layout"><section class="deck"><div class="spread"><span class="eyebrow">' +
    (t ? (d.paused ? "PAUSED" : "NOW PLAYING") : "MAX MUSIC • STANDBY") +
    "</span>" +
    icon("audio-lines") +
    '</div><img class="art" alt="ปกเพลง" src="' +
    img(t) +
    '"><h2 title="' +
    esc(t?.title) +
    '">' +
    esc(t?.title || "พร้อมรับเพลง") +
    '</h2><span class="sub">' +
    (t
      ? "ขอโดย " + esc(t.by)
      : d.count
        ? "เลือกเพลงแรกจาก YouTube"
        : "รอผู้ฟังเข้าห้องเสียง") +
    '</span><div class="bar"><span id="time">0:00</span><div class="wave ' +
    (t && !d.paused ? "playing" : "") +
    '">' +
    wave +
    "</div>" +
    icon("music") +
    "</div>" +
    (a
      ? '<div class="transport">' +
        btn("stop", "square", "", "ghost", "หยุดและล้างคิว") +
        btn(
          t && !d.paused ? "pause" : "resume",
          t && !d.paused ? "pause" : "play",
          "",
          "primary big",
          "เล่นหรือพัก",
        ) +
        btn("skip", "skip-forward", "", "ghost", "ข้ามเพลง") +
        '</div><div class="line volume">' +
        icon("volume-2") +
        '<input aria-label="ระดับเสียง" type="range" data-setting="volume" value="' +
        d.volume +
        '"><small>' +
        d.volume +
        "%</small></div>"
      : "") +
    '<small id="countdown"></small></section>' +
    '<section class="sheet">' +
    (a
      ? "<form>" +
        icon("link-2") +
        '<input required name="input" placeholder="วางลิงก์ YouTube เพื่อขอเพลง" aria-label="ลิงก์ YouTube"><button class="primary" aria-label="เพิ่มเพลง">' +
        icon("plus") +
        "เพิ่มเพลง</button></form>"
      : "<p>ห้องนี้ปิดการควบคุมเพลงชั่วคราว</p>") +
    '<div class="spread"><div class="line"><h2>คิวถัดไป</h2><span class="badge">' +
    d.queue.length +
    "</span></div>" +
    (a
      ? '<select aria-label="จัดคิว" data-setting="mode">' +
        opt("fair", "Fair Queue", d.mode) +
        opt("fifo", "มาก่อนเล่นก่อน", d.mode) +
        opt("manual", "จัดเอง", d.mode) +
        "</select>"
      : esc(d.mode)) +
    '</div><div class="spread tabs"><small>' +
    (d.mode === "fair"
      ? "สลับเพลงตามผู้ขอ"
      : d.mode === "manual"
        ? "เรียงตามลำดับที่เลือก"
        : "ตามเวลาเพิ่มเพลง") +
    "</small>" +
    (a && d.queue.length ? btn("clear", "list-x", "ล้างคิว") : "") +
    '</div><div class="list">' +
    (d.queue.length
      ? d.queue.map((t, i) => row(t, i)).join("")
      : '<div class="empty"><div class="disc">' +
        icon("list-music") +
        '</div><h3>ยังไม่มีเพลงในคิว</h3><p class="muted">เพิ่มเพลงจากลิงก์ YouTube หรือส่งใน Discord</p>' +
        (d.admin ? btn("share", "qr-code", "ชวนเพื่อนขอเพลง") : "") +
        "</div>") +
    "</div></section></div>"
  );
}
function other() {
  if (page === "history")
    return (
      "<h2>ประวัติการเล่น</h2>" +
      (d.history.map((t, i) => row(t, i, true)).join("") || "<p>ยังไม่มีประวัติ</p>")
    );
  if (page === "events")
    return (
      "<h2>กิจกรรมในห้อง</h2>" +
      (d.events
        .map(
          (e) =>
            '<div class="row wrap"><small>' +
            new Date(e.time).toLocaleString("th-TH") +
            "</small><b>" +
            esc(e.by) +
            "</b>" +
            esc(e.action) +
            "</div>",
        )
        .join("") || "<p>ยังไม่มีกิจกรรม</p>")
    );
  return (
    '<h2>Super Admin</h2><div class="stats">' +
    [
      [d.rooms.length, "เซิร์ฟเวอร์"],
      [d.stats.memory + " MB", "RAM ของบอต"],
      [d.stats.uptime + " นาที", "เวลาทำงาน"],
      [d.stats.cores, "CPU Threads"],
    ]
      .map(
        ([n, l]) =>
          "<div><strong>" + n + "</strong><small>" + l + "</small></div>",
      )
      .join("") +
    "</div>" +
    d.rooms
      .map(
        (r) =>
          '<div class="row wrap"><b>' +
          esc(r.name) +
          '</b><span class="grow">' +
          r.count +
          " ผู้ฟัง · " +
          r.queued +
          " เพลงในคิว</span>" +
          btn(
            "select:" + r.id,
            "settings",
            r.id === room ? "กำลังจัดการ" : "เลือก",
          ) +
          "</div>",
      )
      .join("") +
    "<br><h3>" +
    esc(d.name) +
    '</h3><div class="line wrap">' +
    btn(
      "guest",
      "users",
      d.guest ? "ปิดการควบคุมเพลงของแขก" : "เปิดให้แขกควบคุมเพลง",
    ) +
    btn("rotate", "refresh-cw", "เปลี่ยนลิงก์ห้อง") +
    btn(
      "disable",
      "power",
      d.disabled ? "เปิดใช้งาน" : "ระงับเซิร์ฟเวอร์",
      "danger",
    ) +
    "</div>"
  );
}
function draw() {
  const old = root.querySelector("input[name=input]"),
    focus = document.activeElement === old,
    scroll = root.querySelector(".list")?.scrollTop;
  const nav = [
    ["player", "audio-lines", "เครื่องเล่น"],
    ["history", "history", "ประวัติ"],
    ["events", "activity", "กิจกรรม"],
    ["admin", "shield", "จัดการ"],
  ];
  root.innerHTML =
    '<header><div class="brand"><img src="/192.png" alt=""><span>MAX <em>MUSIC</em></span></div>' +
    (d.admin
      ? "<nav>" +
        nav
          .map(([id, i, l]) =>
            btn("page:" + id, i, l, id === page ? "active" : "ghost"),
          )
          .join("") +
        '</nav><div class="line admin"><span class="dot"></span>MAX</div>' +
        btn("share", "qr-code", "แชร์ห้อง")
      : "<b>" + esc(d.user) + "</b>") +
    '</header><main><div class="spread toolbar"><div class="line">' +
    icon("headphones") +
    (d.admin
      ? '<select data-setting="room" aria-label="เซิร์ฟเวอร์">' +
        d.rooms.map((r) => opt(r.id, r.name, room)).join("") +
        '</select><select aria-label="ห้องเสียง" data-setting="voice" ' +
        (d.connected ? "disabled" : "") +
        ">" +
        d.channels.map((c) => opt(c.id, c.name, d.voiceId)).join("") +
        "</select>"
      : esc(d.name) + " / " + esc(d.voice)) +
    '</div><div class="line"><span class="dot"></span><span class="muted">' +
    (d.connected ? "เชื่อมต่อแล้ว" : "Discord") +
    "</span>" +
    icon("users") +
    d.count +
    " คน</div></div>" +
    (d.disabled ? "<h3>เซิร์ฟเวอร์ถูกระงับ</h3>" : "") +
    (page === "player"
      ? player()
      : '<section class="sheet">' + other() + "</section>") +
    "</main>";
  const input = root.querySelector("input[name=input]");
  if (input && old) {
    input.value = old.value;
    if (focus) input.focus({ preventScroll: true });
  }
  if (scroll && root.querySelector(".list"))
    root.querySelector(".list").scrollTop = scroll;
  lucide.createIcons();
  clock();
}
function clock() {
  const time = document.querySelector("#time");
  if (!time) return;
  const s =
    d.elapsed +
    (d.current && !d.paused ? Math.floor((Date.now() - stamp) / 1000) : 0);
  time.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  if (d.empty)
    document.querySelector("#countdown").textContent =
      "ออกใน " +
      Math.max(0, Math.ceil((d.empty + 900000 - Date.now()) / 1000)) +
      " วินาที";
}
async function sync() {
  const id = ++version;
  try {
    const r = await api();
    if (id !== version || drag) return;
    if (r.error) {
      root.textContent = r.error;
      if (r.error.includes("Discord")) setTimeout(sync, 2000);
      return;
    }
    if (r.join) {
      if (!document.querySelector(".welcome"))
        root.innerHTML =
          '<div class="welcome"><img src="/512.png" alt="Cyber Cat"><h2>เข้าห้อง ' +
          esc(r.name) +
          '</h2><p>ตั้งชื่อเล่นเพื่อขอเพลง</p><form><input required maxlength="24" name="input" placeholder="ชื่อเล่นของคุณ"><button class="primary">เข้าห้อง</button></form></div>';
      return;
    }
    d = r;
    room = r.room;
    localStorage.room = room;
    stamp = Date.now();
    draw();
  } catch {
    tell("ขาดการเชื่อมต่อ กำลังลองใหม่");
  }
}
root.onsubmit = (e) => {
  e.preventDefault();
  const input = e.target.elements.input;
  const val = input.value.trim();
  if (!val) return;
  input.value = "";
  act(e.target.closest(".welcome") ? "join" : "play", val);
};
root.onchange = (e) => {
  const key = e.target.dataset.setting,
    val = e.target.value;
  if (key === "room") {
    room = val;
    sync();
  } else if (key) act(key, key === "volume" ? Number(val) : val);
};
document.onclick = async (e) => {
  const action = e.target.closest("[data-do]")?.dataset.do;
  if (!action) return;
  const [cmd, arg] = action.split(":");
  if (cmd === "page") {
    page = arg;
    draw();
    return;
  }
  if (cmd === "select") {
    room = arg;
    sync();
    return;
  }
  if (cmd === "share") {
    modal.innerHTML =
      '<div class="stack"><div class="spread"><h2>ชวนเพื่อนขอเพลง</h2>' +
      btn("close", "x") +
      '</div><center><img alt="QR Code" src="/qr/' +
      d.code +
      '"></center><small>' +
      (d.link.includes("127.0.0.1")
        ? "ลิงก์ทดสอบใช้ได้เฉพาะเครื่องนี้"
        : "สแกนเพื่อเข้าห้อง") +
      "</small>" +
      btn("copy", "copy", "คัดลอกลิงก์แขก", "primary") +
      "</div>";
    lucide.createIcons();
    modal.showModal();
    return;
  }
  if (cmd === "close") {
    modal.close();
    return;
  }
  if (cmd === "copy") {
    await navigator.clipboard.writeText(d.link + "/?room=" + d.code);
    modal.close();
    tell("คัดลอกแล้ว");
    return;
  }
  if (cmd === "again") {
    act("play", d.history.find((t) => t.key === arg).url);
    return;
  }
  if (cmd === "up" || cmd === "down") {
    act("move", {
      key: d.queue[arg].key,
      target: d.queue[Number(arg) + (cmd === "up" ? -1 : 1)].key,
    });
    return;
  }
  if (
    ["clear", "stop", "disable", "rotate"].includes(cmd) &&
    !confirm("ยืนยันการดำเนินการนี้หรือไม่?")
  )
    return;
  act(cmd, arg);
};
root.ondragstart = (e) => {
  drag = e.target.closest("[data-key]")?.dataset.key;
};
root.ondragover = (e) => e.preventDefault();
root.ondrop = (e) => {
  e.preventDefault();
  const target = e.target.closest("[data-key]")?.dataset.key;
  if (drag && target) act("move", { key: drag, target });
  drag = null;
};
root.ondragend = () => (drag = null);
setInterval(clock, 1000);
const events = new EventSource("/events");
events.onmessage = sync;
events.onopen = sync;
events.onerror = () => tell("กำลังเชื่อมต่ออีกครั้ง");
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
sync();
