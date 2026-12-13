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
    : "/cat.png?v=pink";
// themed dropdown replacing the native <select>
const dd = (setting, label, options, value, disabled = false, cls = "") => {
  const list = options.map(([id, text]) => [String(id), String(text)]);
  const current =
    list.find(([id]) => id === String(value ?? "")) || list[0] || ["", ""];
  return (
    '<div class="dd ' +
    cls +
    '" data-dd="' +
    esc(setting) +
    '"' +
    (setting ? ' data-setting="' + esc(setting) + '"' : "") +
    ' data-value="' +
    esc(current[0]) +
    '" data-options="' +
    esc(JSON.stringify(list)) +
    '"><button type="button" class="ddbtn" aria-haspopup="listbox" aria-expanded="false" aria-label="' +
    esc(label) +
    '"' +
    (disabled ? " disabled" : "") +
    '><span class="ddtext">' +
    esc(current[1]) +
    "</span>" +
    icon("chevron-down") +
    "</button></div>"
  );
};
const ask = document.querySelector("#ask");
let askDone;
const ui = {
  open(kind, message, o = {}) {
    if (askDone)
      askDone(
        kind === "confirm" ? false : kind === "prompt" ? null : undefined,
      );
    const danger = !!o.danger,
      trigger = document.activeElement,
      prompt = kind === "prompt";
    ask.className = danger ? "danger" : "";
    ask.dataset.kind = kind;
    ask.innerHTML =
      '<form method="dialog" class="stack askbox"><div class="askicon">' +
      icon(
        danger
          ? "triangle-alert"
          : prompt
            ? "pencil"
            : kind === "alert"
              ? "info"
              : "circle-help",
      ) +
      '</div><h2 id="ask-title">' +
      esc(o.title || "MAX Music") +
      '</h2><p id="ask-text">' +
      esc(message) +
      "</p>" +
      (prompt
        ? '<input name="value" maxlength="' +
          (o.maxLength || 50) +
          '" value="' +
          esc(o.value || "") +
          '" placeholder="' +
          esc(o.placeholder || "") +
          '" aria-label="' +
          esc(o.label || message) +
          '" autocomplete="off">'
        : "") +
      '<div class="askbuttons">' +
      (kind === "alert"
        ? ""
        : '<button type="button" class="ghost" data-ask="cancel">' +
          esc(o.cancelText || "ยกเลิก") +
          "</button>") +
      '<button type="submit" class="' +
      (danger ? "dangerbtn" : "primary") +
      '" data-ask="ok">' +
      esc(o.okText || (kind === "alert" ? "ตกลง" : "ยืนยัน")) +
      "</button></div></form>";
    lucide.createIcons();
    if (!ask.open) ask.showModal();
    const input = ask.querySelector("input");
    (
      input ||
      ask.querySelector('[data-ask="cancel"]') ||
      ask.querySelector('[data-ask="ok"]')
    ).focus();
    if (input) input.select();
    return new Promise((resolve) => {
      askDone = (ok) => {
        askDone = null;
        const value = input ? input.value.trim() : undefined;
        if (ask.open) ask.close();
        ask.innerHTML = "";
        if (trigger && trigger.isConnected && trigger !== document.body)
          trigger.focus({ preventScroll: true });
        resolve(
          kind === "confirm"
            ? ok
            : kind === "prompt"
              ? ok
                ? value
                : null
              : undefined,
        );
      };
    });
  },
  confirm(message, o) {
    return ui.open("confirm", message, o);
  },
  alert(message, o) {
    return ui.open("alert", message, o);
  },
  prompt(message, o) {
    return ui.open("prompt", message, o);
  },
};
ask.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ask]");
  if (b) askDone?.(b.dataset.ask === "ok");
  else if (e.target === ask && ask.dataset.kind !== "alert") askDone?.(false);
  else if (e.target === ask) askDone?.(true);
});
ask.addEventListener("submit", (e) => {
  e.preventDefault();
  askDone?.(true);
});
ask.addEventListener("cancel", (e) => {
  e.preventDefault();
  askDone?.(ask.dataset.kind === "alert");
});
ask.addEventListener("keydown", (e) => {
  if (e.key !== "Tab") return;
  const f = [...ask.querySelectorAll("button, input")];
  if (!f.length) return;
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) {
    e.preventDefault();
    f[f.length - 1].focus();
  } else if (!e.shiftKey && i === f.length - 1) {
    e.preventDefault();
    f[0].focus();
  }
});
function tell(s) {
  toast.hidden = false;
  toast.textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => (toast.hidden = true), 3200);
}
async function api(cmd, arg) {
  const res = await fetch("/api", {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(9500),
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
    '</small><img loading="lazy" alt="" src="' +
    img(t) +
    '"><div class="grow"><b>' +
    esc(t.title) +
    "</b><small>" +
    (history && t.at ? new Date(t.at).toLocaleString("th-TH") + " · " : "") +
    esc(t.by) +
    "</small></div>" +
    (history
      ? btn("again:" + t.key, "plus", "", "ghost", "เพิ่มอีกครั้ง")
      : (move ? '<span class="rowacts">' : "") +
        (move
          ? btn("playnow:" + t.key, "play", "", "ghost playnow", "เล่นเพลงนี้เลย").replace(
              "<button ",
              '<button title="เล่นเพลงนี้เลย" ',
            )
          : "") +
        (move
          ? (i
              ? btn("up:" + i, "chevron-up", "", "ghost", "เลื่อนขึ้น")
              : '<span class="slot" aria-hidden="true"></span>') +
            (i < d.queue.length - 1
              ? btn("down:" + i, "chevron-down", "", "ghost", "เลื่อนลง")
              : '<span class="slot" aria-hidden="true"></span>')
          : "") +
        (move
          ? btn("remove:" + t.key, "trash-2", "", "ghost remove", "ลบออกจากคิว").replace(
              "<button ",
              '<button title="ลบออกจากคิว" ',
            )
          : "") +
        (move ? "</span>" : "")) +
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
      ? "<form novalidate>" +
        icon("link-2") +
        '<input required name="input" placeholder="วางลิงก์ YouTube เพื่อขอเพลง" aria-label="ลิงก์ YouTube" aria-describedby="input-error"><button class="primary" aria-label="เพิ่มเพลง">' +
        icon("plus") +
        'เพิ่มเพลง</button><small class="fielderror" id="input-error" hidden></small></form>'
      : "<p>ห้องนี้ปิดการควบคุมเพลงชั่วคราว</p>") +
    '<div class="line wrap playlistbar">' +
    btn("page:history", "history", "ประวัติ") +
    (a
      ? btn("library", "library", "เพลย์ลิสต์") +
        btn("shuffle", "shuffle", "", "ghost", "สุ่มคิว") +
        dd(
          "loop",
          "เล่นซ้ำ",
          [
            ["off", "ไม่วนซ้ำ"],
            ["one", "วนเพลงเดียว"],
            ["queue", "วนทั้งคิว"],
          ],
          d.loop,
        )
      : "") +
    "</div>" +
    '<div class="spread"><div class="line"><h2>คิวถัดไป</h2><span class="badge">' +
    d.queue.length +
    "</span></div>" +
    (a
      ? dd(
          "mode",
          "จัดคิว",
          [
            ["fair", "Fair Queue"],
            ["fifo", "มาก่อนเล่นก่อน"],
            ["manual", "จัดเอง"],
          ],
          d.mode,
        )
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
      : '<div class="empty"><img class="banner" src="/sakura.webp" alt="MAX Music"><h3>ยังไม่มีเพลงในคิว</h3><p class="muted">เพิ่มเพลงจากลิงก์ YouTube หรือส่งใน Discord</p>' +
        (d.admin ? btn("share", "qr-code", "ชวนเพื่อนขอเพลง") : "") +
        "</div>") +
    "</div></section></div>"
  );
}
function other() {
  if (page === "history")
    return (
      btn("page:player", "arrow-left", "กลับหน้าเล่นเพลง") +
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
  const ddState = ddRemember();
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
    '<header><div class="brand"><img src="/192.png?v=pink" alt=""><span>MAX <em>MUSIC</em></span></div>' +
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
      ? dd(
        "room",
        "เซิร์ฟเวอร์",
        d.rooms.map((r) => [r.id, r.name]),
        room,
      ) +
      dd(
        "voice",
        "ห้องเสียง",
        d.channels.map((c) => [c.id, c.name]),
        d.voiceId,
        d.connected,
      )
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
    const oldErr = old.form?.querySelector(".fielderror");
    if (oldErr && !oldErr.hidden) showFieldError(input, oldErr.textContent);
    if (focus) input.focus({ preventScroll: true });
  }
  if (scroll && root.querySelector(".list"))
    root.querySelector(".list").scrollTop = scroll;
  lucide.createIcons();
  ddRestore(ddState);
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
      if (r.error.includes("เชื่อมต่อ")) setTimeout(sync, 2000);
      return;
    }
    if (r.join) {
      d = null;
      page = "player";
      if (!document.querySelector(".welcome"))
        root.innerHTML =
          '<div class="welcome"><img src="/sakura.webp" alt="MAX Music • Cyber Cat"><h2>เข้าห้อง ' +
          esc(r.name) +
          '</h2><p>ตั้งชื่อเล่นเพื่อขอเพลง</p><form novalidate><input required maxlength="24" name="input" placeholder="ชื่อเล่นของคุณ" aria-label="ชื่อเล่น" aria-describedby="input-error"><button class="primary">เข้าห้อง</button><small class="fielderror" id="input-error" hidden></small></form></div>';
      return;
    }
    if (!r.room) return;
    const same =
      d &&
      JSON.stringify({ ...d, elapsed: 0 }) ===
        JSON.stringify({ ...r, elapsed: 0 });
    d = r;
    room = r.room;
    localStorage.room = room;
    stamp = Date.now();
    lastGood = stamp;
    if (same && root.querySelector("main")) {
      clock();
      return;
    }
    draw();
  } catch {
    tell("ขาดการเชื่อมต่อ กำลังลองใหม่");
  }
}
function showFieldError(input, msg) {
  const box = input.form?.querySelector(".fielderror");
  if (!box) return;
  box.textContent = msg;
  box.hidden = false;
  input.setAttribute("aria-invalid", "true");
  input.form.classList.add("invalid");
}
function clearFieldError(input) {
  const box = input.form?.querySelector(".fielderror");
  if (box) {
    box.textContent = "";
    box.hidden = true;
  }
  input.removeAttribute("aria-invalid");
  input.form?.classList.remove("invalid");
}
function youtubeLink(val) {
  if (val === "!tone") return true;
  let u;
  try {
    u = new URL(val);
  } catch {
    return false;
  }
  if (
    !["http:", "https:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    ![
      "www.youtube.com",
      "youtube.com",
      "music.youtube.com",
      "m.youtube.com",
      "youtu.be",
    ].includes(u.hostname)
  )
    return false;
  if (/^[\w-]{2,100}$/.test(u.searchParams.get("list") || "")) return true;
  const id =
    u.hostname === "youtu.be" ? u.pathname.slice(1) : u.searchParams.get("v");
  return /^[a-zA-Z0-9_-]{11}$/.test(id || "");
}
root.oninput = (e) => {
  if (e.target.name === "input") clearFieldError(e.target);
};
root.onsubmit = (e) => {
  e.preventDefault();
  if (e.target.closest("#ask")) return;
  const input = e.target.elements.input;
  const val = input.value.trim();
  const welcome = !!e.target.closest(".welcome");
  if (!val) {
    showFieldError(input, welcome ? "กรุณากรอกชื่อเล่น" : "กรุณาวางลิงก์ YouTube");
    input.focus();
    return;
  }
  if (!welcome && !youtubeLink(val)) {
    showFieldError(input, "ลิงก์ YouTube ไม่ถูกต้อง");
    input.focus();
    return;
  }
  clearFieldError(input);
  input.value = "";
  if (!e.target.closest(".welcome") && /[?&]list=/.test(val))
    return playlist(val);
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
// ---- themed dropdown (replaces native <select>) ----
let ddOpen = null;
const ddOptions = (box) => JSON.parse(box.dataset.options || "[]");
function ddPlace() {
  if (!ddOpen) return;
  const { box, list } = ddOpen,
    b = box.querySelector(".ddbtn").getBoundingClientRect(),
    vw = document.documentElement.clientWidth,
    vh = window.innerHeight,
    gap = 6,
    edge = 8;
  list.style.maxHeight = "";
  list.style.minWidth = Math.max(b.width, 140) + "px";
  const below = vh - b.bottom - gap - edge,
    above = b.top - gap - edge,
    h = list.scrollHeight + 2,
    up = h > below && above > below;
  list.style.maxHeight = Math.max(80, up ? above : below) + "px";
  const lh = list.offsetHeight,
    lw = list.offsetWidth;
  let left = b.left;
  if (left + lw > vw - edge) left = b.right - lw;
  list.style.left = Math.max(edge, left) + "px";
  list.style.top = (up ? b.top - gap - lh : b.bottom + gap) + "px";
  list.classList.toggle("up", up);
}
function ddActive(i) {
  if (!ddOpen) return;
  const opts = [...ddOpen.list.querySelectorAll('[role="option"]')];
  if (!opts.length) return;
  i = Math.max(0, Math.min(opts.length - 1, i));
  opts.forEach((o, n) => o.classList.toggle("active", n === i));
  ddOpen.index = i;
  ddOpen.list.setAttribute("aria-activedescendant", opts[i].id);
  opts[i].scrollIntoView({ block: "nearest" });
}
function ddClose(focus = false) {
  if (!ddOpen) return;
  const { box, list } = ddOpen;
  ddOpen = null;
  const trigger = box.querySelector(".ddbtn");
  trigger?.setAttribute("aria-expanded", "false");
  box.classList.remove("open");
  list.classList.remove("show");
  const remove = () => list.remove();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) remove();
  else setTimeout(remove, 160);
  if (focus && trigger?.isConnected) trigger.focus({ preventScroll: true });
}
function ddShow(box, focusEdge) {
  if (ddOpen?.box === box) return;
  ddClose();
  const trigger = box.querySelector(".ddbtn");
  if (!trigger || trigger.disabled) return;
  const options = ddOptions(box),
    value = box.dataset.value,
    name = box.dataset.dd,
    list = document.createElement("div");
  list.className = "ddlist";
  list.id = "ddlist-" + name;
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", trigger.getAttribute("aria-label") || "");
  list.tabIndex = -1;
  list.innerHTML = options
    .map(
      ([id, text], n) =>
        '<div role="option" id="ddopt-' +
        name +
        "-" +
        n +
        '" data-value="' +
        esc(id) +
        '" aria-selected="' +
        (id === value) +
        '"><span>' +
        esc(text) +
        "</span>" +
        icon("check") +
        "</div>",
    )
    .join("");
  (box.closest("dialog") || document.body).appendChild(list);
  lucide.createIcons();
  ddOpen = { box, list, name, index: 0 };
  box.classList.add("open");
  trigger.setAttribute("aria-expanded", "true");
  trigger.setAttribute("aria-controls", list.id);
  ddPlace();
  requestAnimationFrame(() => ddOpen?.list === list && list.classList.add("show"));
  const sel = options.findIndex(([id]) => id === value);
  ddActive(focusEdge === "last" ? options.length - 1 : Math.max(0, sel));
  list.focus({ preventScroll: true });
}
function ddPick(value) {
  if (!ddOpen) return;
  const { box } = ddOpen,
    key = box.dataset.setting,
    changed = box.dataset.value !== value;
  ddClose(true);
  if (!changed) return;
  box.dataset.value = value;
  const label = ddOptions(box).find(([id]) => id === value)?.[1];
  if (label !== undefined) box.querySelector(".ddtext").textContent = label;
  if (key === "room") {
    room = value;
    sync();
  } else if (key) act(key, value);
}
document.addEventListener("click", (e) => {
  const trigger = e.target.closest(".ddbtn");
  if (trigger) {
    const box = trigger.closest(".dd");
    if (ddOpen?.box === box) ddClose(true);
    else ddShow(box);
    return;
  }
  const option = e.target.closest('.ddlist [role="option"]');
  if (option) return ddPick(option.dataset.value);
  if (ddOpen && !e.target.closest(".ddlist")) ddClose();
});
document.addEventListener("pointerover", (e) => {
  const option = e.target.closest?.('.ddlist [role="option"]');
  if (option && ddOpen)
    ddActive([...ddOpen.list.querySelectorAll('[role="option"]')].indexOf(option));
});
document.addEventListener("keydown", (e) => {
  const trigger = e.target.closest?.(".ddbtn");
  if (!ddOpen) {
    if (!trigger) return;
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      ddShow(trigger.closest(".dd"), e.key === "ArrowUp" ? "last" : undefined);
    }
    return;
  }
  const n = ddOpen.list.querySelectorAll('[role="option"]').length;
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    ddClose(true);
  } else if (e.key === "ArrowDown") {
    e.preventDefault();
    ddActive(ddOpen.index + 1);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    ddActive(ddOpen.index - 1);
  } else if (e.key === "Home") {
    e.preventDefault();
    ddActive(0);
  } else if (e.key === "End") {
    e.preventDefault();
    ddActive(n - 1);
  } else if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    const o = ddOpen.list.querySelectorAll('[role="option"]')[ddOpen.index];
    if (o) ddPick(o.dataset.value);
  } else if (e.key === "Tab") ddClose();
});
document.addEventListener(
  "cancel",
  (e) => {
    if (ddOpen) {
      e.preventDefault();
      ddClose(true);
    }
  },
  true,
);
document.addEventListener(
  "close",
  (e) => {
    if (ddOpen && e.target.contains(ddOpen.box)) ddClose();
  },
  true,
);
window.addEventListener("resize", () => ddPlace());
window.addEventListener("scroll", () => ddPlace(), true);
// keep an open list (and keyboard focus) across redraws from server updates
function ddRemember() {
  if (!ddOpen) return null;
  return {
    name: ddOpen.name,
    index: ddOpen.index,
    value: ddOpen.box.dataset.value,
  };
}
function ddRestore(state) {
  if (!state) return;
  ddOpen.list.remove();
  ddOpen = null;
  const box = [...document.querySelectorAll(".dd")].find(
    (x) => x.dataset.dd === state.name,
  );
  if (!box || box.querySelector(".ddbtn").disabled) return;
  ddShow(box);
  if (ddOpen) {
    ddOpen.list.classList.add("show");
    ddActive(state.index);
  }
}
document.onclick = async (e) => {
  const action = e.target.closest("[data-do]")?.dataset.do;
  if (!action) return;
  const [cmd, arg] = action.split(":");
  if (cmd === "library") return library();
  if (cmd === "saveplaylist" || cmd === "loadplaylist") {
    const name = (cmd === "saveplaylist"
      ? modal.querySelector("input")?.value
      : modal.querySelector(".dd")?.dataset.value
    )?.trim();
    if (!name) return;
    modal.close();
    return act(cmd, name);
  }
  if (cmd === "import") {
    const id = modal.dataset.job;
    const selection =
      arg === "selected"
        ? Array.from(
            modal.querySelectorAll("input:checked"),
            (x) => x.value,
          ).join(",")
        : arg;
    if (!selection) return;
    modal.close();
    return act("import", { id, selection });
  }
  if (["remove", "stop", "clear"].includes(cmd)) {
    const a = await api(cmd, arg);
    if (!a.id) return tell(a.error || "กรุณาลองใหม่");
    const ok = await ui.confirm(a.question, {
      danger: true,
      okText: { clear: "ล้างคิว", stop: "หยุดและล้างคิว", remove: "ลบเพลง" }[cmd],
    });
    if (ok) return act("confirm", a.id);
    return;
  }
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
    page = "player";
    draw();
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
    ["disable", "rotate"].includes(cmd) &&
    !(await ui.confirm(
      cmd === "rotate"
        ? "เปลี่ยนลิงก์ห้องหรือไม่? ลิงก์เดิมของแขกจะใช้ไม่ได้"
        : d.disabled
          ? "เปิดใช้งานเซิร์ฟเวอร์นี้อีกครั้งหรือไม่?"
          : "ระงับเซิร์ฟเวอร์นี้หรือไม่? ผู้ใช้จะควบคุมเพลงไม่ได้",
      cmd === "disable" && !d.disabled
        ? { danger: true, okText: "ระงับเซิร์ฟเวอร์" }
        : { okText: cmd === "rotate" ? "เปลี่ยนลิงก์" : "เปิดใช้งาน" },
    ))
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
let lastGood = 0,
  busy = false;
async function refresh() {
  if (busy || drag || document.hidden) return;
  busy = true;
  try {
    await sync();
  } finally {
    busy = false;
  }
}
setInterval(() => {
  if (d && Date.now() - lastGood >= 4500) refresh();
}, 2500);
window.addEventListener("online", refresh);
window.addEventListener("pageshow", refresh);
window.addEventListener("focus", refresh);
document.addEventListener("visibilitychange", refresh);
const events = new EventSource("/events");
events.onmessage = refresh;
events.onopen = sync;
events.onerror = () => tell("กำลังเชื่อมต่ออีกครั้ง");
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
sync();
function library() {
  modal.innerHTML =
    '<div class="stack"><div class="spread"><h2>เพลย์ลิสต์ของห้อง</h2>' +
    btn("close", "x") +
    '</div><input maxlength="50" placeholder="ชื่อรายการใหม่" aria-label="ชื่อเพลย์ลิสต์">' +
    btn("saveplaylist", "save", "บันทึกเพลงปัจจุบันและคิว", "primary") +
    (d.playlists?.length
      ? '<div class="dd" data-dd="playlist" data-value="' +
        esc(d.playlists[0]) +
        '" data-options="' +
        esc(JSON.stringify(d.playlists.map((name) => [name, name]))) +
        '"><button type="button" class="ddbtn" aria-haspopup="listbox" aria-expanded="false" aria-label="รายการที่บันทึก"><span class="ddtext">' +
        esc(d.playlists[0]) +
        "</span>" +
        icon("chevron-down") +
        "</button></div>" +
        btn("loadplaylist", "list-plus", "เพิ่มรายการเข้าคิว")
      : "<small>ยังไม่มีรายการที่บันทึก</small>") +
    "</div>";
  modal.showModal();
  lucide.createIcons();
}
async function playlist(input) {
  const initialRoom = room;
  const marker = crypto.randomUUID();
  modal.dataset.preview = marker;
  modal.innerHTML = "<p>กำลังอ่านเพลย์ลิสต์…</p>" + btn("close", "x", "ปิด");
  modal.showModal();
  lucide.createIcons();
  try {
    let j = await api("preview", input);
    while (
      modal.open &&
      modal.dataset.preview === marker &&
      room === initialRoom
    ) {
      if (j.error || !j.id) {
        modal.close();
        tell(j.error || "อ่านรายการไม่ได้");
        return;
      }
      modal.dataset.job = j.id;
      if (j.done) {
        modal.innerHTML =
          '<div class="stack"><div class="spread"><b>' +
          esc(j.name) +
          "</b>" +
          btn("import:cancel", "x", "", "ghost", "ยกเลิก") +
          "</div><small>" +
          j.items.length +
          " เพลง • ข้าม " +
          (j.read - j.items.length) +
          " รายการ" +
          (j.failed
            ? " • อ่านได้ไม่ครบ"
            : j.read === 500
              ? " • จำกัด 500 รายการ"
              : "") +
          '</small><div class="choices">' +
          j.items
            .map(
              (t, i) =>
                '<label><input type="checkbox" value="' +
                (i + 1) +
                '">' +
                (i + 1) +
                ". " +
                esc(t.title) +
                "</label>",
            )
            .join("") +
          "</div>" +
          (j.items.length
            ? btn("import:all", "list-plus", "เพิ่มทั้งหมด", "primary") +
              btn("import:selected", "check", "เพิ่มที่เลือก") +
              btn("import:random", "shuffle", "สุ่ม 10 เพลง")
            : "") +
          (j.single ? btn("import:one", "music", "เฉพาะเพลงนี้") : "") +
          "</div>";
        lucide.createIcons();
        return;
      }
      modal.querySelector("p").textContent = "อ่านแล้ว " + j.read + " รายการ…";
      await new Promise((resolve) => setTimeout(resolve, 1200));
      if (!modal.open || modal.dataset.preview !== marker) return;
      j = await api("progress", j.id);
    }
  } catch {
    modal.close();
    tell("โหลดเพลย์ลิสต์ไม่สำเร็จ");
  }
}
