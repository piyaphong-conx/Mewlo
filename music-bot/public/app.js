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
let requestStatus = null, sending = false;
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (name) => '<i data-lucide="' + name + '"></i>';
const btn = (action, i, text = "", cls = "ghost", hint = "", disabled = false) =>
  '<button type="button" class="' +
  cls +
  (text ? "" : " icon") +
  '" data-do="' +
  esc(action) +
  '" aria-label="' +
  esc(hint || text || action) +
  (disabled ? '" disabled>' : '">') +
  icon(i) +
  text +
  "</button>";
const img = (t) =>
  t && t.url !== "!tone"
    ? "https://i.ytimg.com/vi/" + t.url.slice(-11) + "/hqdefault.jpg"
    : "/cat.png?v=pink";
// themed dropdown replacing the native <select>
const dd = (setting, label, options, value, disabled = false, cls = "", lead = "") => {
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
    ">" +
    (lead ? icon(lead) : "") +
    '<span class="ddtext">' +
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
      esc(o.title || "Mewlo") +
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
  wow.toast(s);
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
  if (cmd === "play" && sending) return;
  if (cmd === "play") {
    try {
      const u = new URL(arg), id = u.hostname === "youtu.be" ? u.pathname.slice(1) : u.searchParams.get("v");
      if (/^[a-zA-Z0-9_-]{11}$/.test(id || "")) arg = "https://www.youtube.com/watch?v=" + id;
    } catch {}
  }
  if (cmd === "play") {
    sending = true;
    requestStatus = {room, url: arg, text: "รับลิงก์แล้ว กำลังส่งคำขอ…"};
    if (d) draw();
  }
  try {
    const r = await api(cmd, arg);
    if (cmd === "play") {
      requestStatus = {room, url: arg, text: r.error || (r.message?.startsWith("เพิ่มเพลง") ? "รับลิงก์แล้ว กำลังอ่านชื่อเพลง…" : r.message), error: !!r.error};
      tell(requestStatus.text);
    } else if (r.message || r.error) tell(r.message || r.error);
    await sync();
  } catch {
    if (cmd === "play") requestStatus = {room, text:"ยังยืนยันการรับคำขอไม่ได้ ตรวจคิวก่อนส่งซ้ำ", error:true};
    tell("เชื่อมต่อไม่ได้");
  } finally {
    if (cmd === "play") { sending = false; if(d) draw(); }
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
    (history && t.at ? when(t.at) + " · " : "") +
    esc(t.by) +
    (t.notBefore > Date.now() ? " · รอลองใหม่" : "") +
    (timed(t) ? " · " + fmt(t.duration) : "") +
    "</small></div>" +
    (history
      ? btn("again:" + t.key, "list-plus", "", "ghost", "เพิ่มเข้าคิวอีกครั้ง")
      : (move ? '<span class="rowacts">' : "") +
        (move
          ? btn("playnow:" + t.key, "play", '<span class="action-label">เล่นเลย</span>', "ghost playnow", "เล่นเพลงนี้เลย").replace(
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
const emptyArt =
  '<svg class="emptyart" viewBox="0 0 220 170" role="img" aria-label="แมวน้อยใส่หูฟังรอเพลง">' +
  '<ellipse class="ea-shadow" cx="110" cy="156" rx="62" ry="8"/>' +
  '<g class="ea-cat">' +
  '<path class="ea-body" d="M58 150c0-32 22-52 52-52s52 20 52 52z"/>' +
  '<path class="ea-head" d="M62 66 56 26l30 20q24-8 48 0l30-20-6 40q8 12 8 26c0 26-24 42-56 42S54 118 54 92q0-14 8-26z"/>' +
  '<path class="ea-ear" d="M64 36l18 14-15 8zM156 36l-18 14 15 8z"/>' +
  '<path class="ea-band" d="M52 84q4-56 58-58t58 58" fill="none" stroke-width="7" stroke-linecap="round"/>' +
  '<rect class="ea-cup" x="40" y="76" width="20" height="32" rx="9"/><rect class="ea-cup" x="160" y="76" width="20" height="32" rx="9"/>' +
  '<path class="ea-eye" d="M86 92q6-7 12 0M122 92q6-7 12 0" fill="none" stroke-width="4" stroke-linecap="round"/>' +
  '<path class="ea-mouth" d="M104 104q6 5 12 0" fill="none" stroke-width="3" stroke-linecap="round"/>' +
  '<circle class="ea-blush" cx="80" cy="104" r="6"/><circle class="ea-blush" cx="140" cy="104" r="6"/>' +
  "</g>" +
  '<g class="ea-notes"><path class="ea-note n1" d="M182 40v-22l14-4v20"/><circle class="ea-dot n1" cx="179" cy="41" r="5"/><circle class="ea-dot n1" cx="193" cy="35" r="5"/>' +
  '<path class="ea-note n2" d="M30 52V36l11-3"/><circle class="ea-dot n2" cx="27" cy="53" r="4.5"/></g>' +
  '<g class="ea-petals"><path class="ea-petal p1" d="M30 112q8-10 14 0-6 9-14 0z"/><path class="ea-petal p2" d="M186 120q8-10 14 0-6 9-14 0z"/><path class="ea-petal p3" d="M170 14q7-9 12 0-5 8-12 0z"/></g>' +
  "</svg>";
function listeningInfo() {
  const url = /^https:\/\/discord\.com\/channels\/\d+\/\d+$/.test(d.discordUrl || "") ? d.discordUrl : null;
  return '<div class="listen-info"><div>' + icon("headphones") + '<span>เสียงออกใน Discord ห้อง <strong>' + esc(d.voice) + '</strong><small>เข้า Discord เพื่อฟังเพลง เว็บนี้ใช้ขอเพลงและจัดคิว</small></span></div>' +
    (url ? '<a class="discord-link" href="' + url + '" target="_blank" rel="noopener noreferrer">เปิด Discord ' + icon("external-link") + '</a>' : '') + '</div>';
}
function noticeText() {
  const wait = Math.ceil(((d.sourceResumeAt || 0) - Date.now()) / 1000);
  const retry = Math.ceil(((d.retryAt || 0) - Date.now()) / 1000);
  if(d.findingBackup) return 'กำลังค้นหาเสียงสำรองสำหรับเพลงเดิม…';
  if(d.recovering) return 'กำลังเชื่อมต่อห้องเสียง Discord อีกครั้ง…';
  if(d.current && ["archive","library"].includes(d.provider))
    return (d.provider==="library" ? "คลังเพลง" : "Internet Archive · CC0") + " · " + esc(d.current.title);
  if(!d.current && d.queue.length && d.connected === false && d.autoPending === false)
    return 'บอตไม่ได้อยู่ในห้องเสียง Discord · ใช้ /resume เพื่อเล่นคิวเดิม' +
      (wait > 0 ? ' · พักคำขอ YouTube อีก ' + fmt(wait) : '');
  if(!d.current && wait > 0) return icon("clock") + 'Mewlo พักคำขอ YouTube · ' +
    (d.count && d.queue.length ? 'ลองใหม่ใน ' : 'เหลือเวลา ') + fmt(wait);
  if(retry > 0) return icon("refresh-cw") + 'กำลังลองเปิดเพลงเดิมอีกครั้งใน ' + retry + ' วินาที';
  if(!d.current && d.queue.length && d.queue.every(t=>t.notBefore>Date.now())) return 'ยังเปิดเพลงในคิวไม่ได้ · ลองใหม่ใน ' + fmt((Math.min(...d.queue.map(t=>t.notBefore))-Date.now())/1000);
  if(sending) return 'รับลิงก์แล้ว กำลังส่งคำขอ…';
  if(requestStatus?.room === room) {
    if(requestStatus.error) return esc(requestStatus.text);
    const track = [d.current, ...d.queue].find(t=>t?.url === requestStatus.url);
    if(track && track.title === track.url.slice(-11)) return "รับคำขอแล้ว กำลังอ่านชื่อเพลง…";
    if(track) return (track === d.current ? (d.playbackState === "buffering" ? 'กำลังโหลดเสียง · ' : 'กำลังเล่น · ') : 'อยู่ในคิวแล้ว · ') + esc(track.title);
    if(d.history.some(t=>t.url===requestStatus.url)) return "เล่นเพลงที่ขอแล้ว · เพิ่มเพลงใหม่ได้เลย";
    return esc(requestStatus.text || "รับคำขอแล้ว");
  }
  if(d.playbackState === "buffering") return 'กำลังโหลดเสียง กรุณารอสักครู่…';
  if(!d.count) return 'เข้าห้องเสียง Discord ก่อน เพลงในคิวจะเริ่มเมื่อมีผู้ฟัง';
  return d.current ? 'เล่นเพลงอยู่ · เพิ่มเพลงถัดไปได้เลย' : 'วางลิงก์ YouTube เพื่อเริ่มเพลงแรก';
}
function playbackNotice() {
 return '<div class="playback-notice" role="status" aria-live="polite" id="playback-notice">' + noticeText() + '</div>';
}
function miniPlayer() {
 if(!d.current) return '';
 const control = (d.admin || d.guest) && !d.disabled;
 return '<aside class="mini-player" aria-label="เครื่องเล่นขนาดเล็ก"><img alt="" src="' + img(d.current) + '"><div class="mini-meta"><b>' + esc(d.current.title) + '</b><small id="mini-time">' + fmt(played()) + '</small></div>' +
   (control ? btn(d.paused ? "resume" : "pause", d.paused ? "play" : "pause", "", "primary", "เล่นหรือพัก") + btn("skip","skip-forward","","ghost","ข้ามเพลง") : '') + '</aside>';
}
function miniVisibility() {
 const nav = root.querySelector("nav");
 const offset = nav && getComputedStyle(nav).position === "fixed" ? nav.getBoundingClientRect().height : 0;
 document.body.style.setProperty("--mini-offset", offset + "px");
 const deck = root.querySelector(".deck");
 document.body.classList.toggle("show-mini", !!d?.current && (!deck || deck.getBoundingClientRect().bottom < 100));
}
window.addEventListener("scroll", miniVisibility, {passive:true});
window.addEventListener("resize", miniVisibility);
function player() {
  const t = d.current,
    a = (d.admin || d.guest) && !d.disabled;
  const state = t ? (d.paused ? "หยุดชั่วคราว" : d.playbackState === "buffering" ? "กำลังโหลดเสียง" : "กำลังเล่น") : d.queue.length ? (d.count ? "รอเริ่มเล่น" : "รอผู้ฟัง") : "ว่างอยู่";
  return (
    listeningInfo() + playbackNotice() + '<div class="layout"><section class="deck' +
    (t ? (d.paused ? " is-paused" : " is-playing") : "") +
    '"><div class="deckbg" aria-hidden="true"><img alt="" src="' +
    img(t) +
    '"></div><div class="deckstate">' +
    (t ? '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>' : "") +
    "<span>" +
    state +
    '</span></div><div class="artwrap"><img class="art" alt="ปกเพลง" src="' +
    img(t) +
    '"></div><div class="meta"><h2 title="' +
    esc(t?.title) +
    '">' +
    esc(t?.title || "พร้อมรับเพลง") +
    '</h2><span class="sub">' +
    (t
      ? "ขอโดย " + esc(t.by)
      : d.count
        ? "เลือกเพลงแรกจาก YouTube"
        : "รอผู้ฟังเข้าห้องเสียง") +
    "</span></div>" +
    (t
      ? '<div class="scrub"><div class="progress' +
        (timed(t) ? " timed" : " live") +
        (d.paused ? " paused" : "") +
        '" aria-hidden="true"><i></i></div><div class="times"><span id="time">0:00</span><span id="total"></span></div></div>'
      : "") +
    (a
      ? '<div class="controls"><div class="transport">' +
        btn("stop", "square", "", "ghost", "หยุดและล้างคิว", !t && !d.queue.length) +
        btn(
          t && !d.paused ? "pause" : "resume",
          t && !d.paused ? "pause" : "play",
          "",
          "primary big",
          "เล่นหรือพัก",
          !t && (!d.queue.length || !d.count),
        ) +
        btn("skip", "skip-forward", "", "ghost", "ข้ามเพลง", !t) +
        '</div><div class="volume">' +
        icon("volume-2") +
        '<input aria-label="ระดับเสียง" type="range" data-setting="volume" style="--v:' +
        d.volume +
        '%" value="' +
        d.volume +
        '"><small>' +
        d.volume +
        "%</small></div></div>"
      : "") +
    '<small id="countdown"></small></section>' +
    '<section class="sheet">' +
    (a
      ? '<form class="song-request field-composer" novalidate><label class="sr" for="song-link">ลิงก์ YouTube</label><span class="request-icon" aria-hidden="true">' + icon("link-2") + '</span><input id="song-link" required name="input" placeholder="วางลิงก์ YouTube" aria-label="ลิงก์ YouTube" aria-describedby="input-error"><button class="primary" data-add>เพิ่มเพลง</button><small class="fielderror" id="input-error" hidden></small></form>'
      : "<p>ห้องนี้ปิดการควบคุมเพลงชั่วคราว</p>") +
    '<div class="qhead"><h2>คิวถัดไป</h2><span class="badge">' +
    d.queue.length +
    "</span>" +
    // guests have no top navigation, so history stays reachable from here
    (d.admin ? "" : btn("page:history", "history", "ประวัติ", "ghost qhist")) +
    "</div>" +
    (a
      ? '<div class="qtools"><div class="line">' +
        dd(
          "mode",
          "จัดคิว",
          [
            ["fair", "สลับตามผู้ขอ"],
            ["fifo", "มาก่อนเล่นก่อน"],
            ["manual", "จัดเอง"],
          ],
          d.mode,
          false,
          "",
          "list-ordered",
        ) +
        dd(
          "loop",
          "เล่นซ้ำ",
          [
            ["off", "ไม่วนซ้ำ"],
            ["one", "วนเพลงเดียว"],
            ["queue", "วนทั้งคิว"],
          ],
          d.loop,
          false,
          "",
          "repeat",
        ) +
        '</div><div class="line tools">' +
        btn("shuffle", "shuffle", "", "ghost", "สุ่มคิว") +
        btn("library", "library", "", "ghost", "เพลย์ลิสต์") +
        (d.queue.length ? btn("clear", "list-x", "ล้างคิว", "ghost", "ล้างคิว") : "") +
        "</div></div>"
      : "") +
    '<div class="list">' +
    (d.queue.length
      ? d.queue.map((t, i) => row(t, i)).join("")
      : '<div class="empty">' +
        emptyArt +
        '<h3>ยังไม่มีเพลงในคิว</h3><p class="muted">เพิ่มเพลงจากลิงก์ YouTube หรือส่งใน Discord</p>' +
        (d.admin ? btn("share", "qr-code", "ชวนเพื่อนขอเพลง") : "") +
        "</div>") +
    "</div></section></div>"
  );
}
const when = (ts) =>
  new Date(ts).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
function adminStatus() {
 const h=d.stats?.health;
 const issues=(d.events||[]).filter(e=>/เปิดไม่ได้|เชื่อมต่อ.*ไม่ได้|เสียงหลุด|หมดเวลา|YouTube ขอ/.test(e.action)).slice(0,3);
 return '<section class="system-health"><h3>สถานะการเชื่อมต่อ</h3><div class="health-grid">' +
 (h ? [["Discord",h.discord],["เว็บ relay",h.relay],["ฐานข้อมูล",h.database]].map(([label,ok])=>
 '<div class="health-item ' + (ok ? 'ok' : 'bad') + '">' + icon(ok ? 'circle-check' : 'circle-alert') + '<span>' + label + '<small>' + (ok ? 'พร้อมใช้งาน' : 'ตรวจพบปัญหา') + '</small></span></div>').join('') : '<p>กำลังตรวจสถานะระบบ</p>') +
 '</div>' + (h?.sourceWaitMs > 0 ? '<p>พักคำขอ YouTube อีก ' + fmt(h.sourceWaitMs/1000) + '</p>' : '') +
  (h?.sources ? '<p>คลังเพลง ' + h.sources.library.count + ' ไฟล์ · Internet Archive ' +
     (h.sources.archive.waitMs ? 'พักการค้นหาชั่วคราว' : 'จับคู่ไว้ ' + h.sources.archive.mapped + ' เพลง') + '</p><p>ผลเล่นล่าสุด · ' +
     [['youtube','YouTube'],['library','คลังเพลง'],['archive','Internet Archive']].map(([key,label])=>
       label + ' ' + ({ok:'สำเร็จ',failed:'ไม่สำเร็จ'}[h.sources[key].lastPlay] || 'ยังไม่มีข้อมูล')).join(' · ') + '</p>' : '') +
  '<h3>ปัญหาล่าสุดของห้องนี้</h3>' + (issues.length ? issues.map(e=>'<p class="recent-issue"><small>' + esc(when(e.time)) + '</small> ' + esc(e.action) + '</p>').join('') : '<p class="muted">ไม่มีข้อผิดพลาดในประวัติที่แสดง</p>') + '</section>';
}
function other() {
  // guests have no top navigation, so they keep a way back
  const back = d.admin ? "" : btn("page:player", "arrow-left", "กลับ", "ghost");
  if (page === "guide")
    return guide.page(btn("page:player", "arrow-left", "กลับ", "ghost"));
  if (page === "history")
    return (
      '<div class="pagehead">' +
      back +
      "<h2>ประวัติการเล่น</h2><span class=\"badge\">" +
      d.history.length +
      "</span></div>" +
      (d.history.map((t, i) => row(t, i, true)).join("") ||
        '<p class="muted">ยังไม่มีประวัติ</p>')
    );
  if (page === "events")
    return (
      '<div class="pagehead">' +
      back +
      "<h2>กิจกรรมในห้อง</h2></div>" +
      (d.events
        .map(
          (e) =>
            '<div class="row event"><small>' +
            when(e.time) +
            "</small><span><b>" +
            esc(e.by) +
            "</b> " +
            esc(e.action) +
            "</span></div>",
        )
        .join("") || '<p class="muted">ยังไม่มีกิจกรรม</p>')
    );
  return (
    '<div class="pagehead"><h2>จัดการระบบ</h2></div>' + adminStatus() + '<h3 class="sect">ทรัพยากรระบบ</h3><div class="stats">' +
    [
      [d.rooms.length, "เซิร์ฟเวอร์"],
      [d.stats.memory + " MB", "RAM ของบอต"],
      [d.stats.uptime + " นาที", "เวลาทำงาน"],
      [d.stats.cores, "เธรด CPU"],
    ]
      .map(
        ([n, l]) =>
          "<div><strong>" + n + "</strong><small>" + l + "</small></div>",
      )
      .join("") +
    '</div><h3 class="sect">เซิร์ฟเวอร์</h3>' +
    d.rooms
      .map(
        (r) =>
          '<div class="row"><b>' +
          esc(r.name) +
          '</b><span class="grow muted">' +
          r.count +
          " ผู้ฟัง · " +
          r.queued +
          " เพลงในคิว</span>" +
          (r.id === room
            ? '<span class="badge">กำลังจัดการ</span>'
            : btn("select:" + r.id, "settings", "เลือก")) +
          "</div>",
      )
      .join("") +
    '<h3 class="sect">ตั้งค่า ' +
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
const themeBtn = () =>
  btn(
    "theme",
    wow.dark() ? "sun" : "moon",
    "",
    "ghost themebtn",
    wow.dark() ? "เปลี่ยนเป็นโหมดกลางวัน" : "เปลี่ยนเป็นโหมดกลางคืน",
  ).replace(
    "<button ",
    '<button title="' + (wow.dark() ? "โหมดกลางวัน" : "โหมดกลางคืน") + '" aria-pressed="' + wow.dark() + '" ',
  );
// header entry to the command guide; pressing it again goes back to the player
const guideBtn = (label) =>
  btn(
    "page:" + (page === "guide" ? "player" : "guide"),
    "book-open",
    label,
    page === "guide" ? "ghost active" : "ghost",
    "คู่มือคำสั่ง",
  ).replace("<button ", '<button title="คู่มือคำสั่ง" aria-pressed="' + (page === "guide") + '" ');
function draw() {
  const ddState = ddRemember();
  const gs = page === "guide" ? guide.remember() : null;
  const fx = wow.before(page);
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
    '<header><div class="brand"><img src="/192.png?v=pink" alt=""><span>Mewlo</span></div>' +
    (d.admin
      ? "<nav>" +
        nav
          .map(([id, i, l]) =>
            btn("page:" + id, i, l, id === page ? "active" : "ghost"),
          )
          .join("") +
        '</nav><div class="line tools">' +
        btn("share", "qr-code", "แชร์ห้อง") +
        guideBtn("คู่มือ") +
        themeBtn() +
        "</div>"
      : '<div class="line guesthead"><b>' + esc(d.user) + "</b>" + guideBtn("") + themeBtn() + "</div>") +
    '</header><main><div class="spread toolbar"><div class="line">' +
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
    '</div><span class="status"><span class="dot' +
    (d.connected ? "" : " off") +
    '"></span>' +
    (d.connected ? "เชื่อมต่อแล้ว" : "รอเข้าห้องเสียง") +
    " · " +
    d.count +
    " คน</span></div>" +
    (d.disabled ? "<h3>เซิร์ฟเวอร์ถูกระงับ</h3>" : "") +
    (page === "player"
      ? player()
      : '<section class="sheet">' + other() + "</section>") +
    "</main>" + miniPlayer();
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
  guide.restore(gs);
  wow.after(fx, page);
  clock();
  miniVisibility();
  root.querySelectorAll("[data-add]").forEach(b => {b.disabled = sending; b.textContent = sending ? "กำลังส่ง…" : "เพิ่มเพลง";});
}
// m:ss, or h:mm:ss from one hour up
function fmt(seconds) {
  const s = Math.max(0, Math.floor(seconds)),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = String(s % 60).padStart(2, "0");
  return h ? h + ":" + String(m).padStart(2, "0") + ":" + x : m + ":" + x;
}
// a track has a real length only when the server sent a positive number
function timed(t) {
  return !!t && typeof t.duration === "number" && t.duration > 0;
}
// seconds played: server elapsed at the last update plus local time since then
// (frozen while paused), never past the song length
function played() {
  if (!d.current) return 0;
  const base = d.elapsedMs ?? d.elapsed * 1000,
    ms = base + (d.paused || d.playbackState === "buffering" ? 0 : Math.max(0, Date.now() - stamp)),
    s = ms / 1000;
  return timed(d.current) ? Math.min(s, d.current.duration) : s;
}
let frame = 0;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function progress() {
  frame = 0;
  const time = document.querySelector("#time");
  if (!time || !d.current) return;
  const s = played(),
    t = d.current,
    bar = document.querySelector(".progress.timed i"),
    total = document.querySelector("#total");
  const text = fmt(s);
  if (time.textContent !== text) time.textContent = text;
  if (total && total.textContent !== (timed(t) ? fmt(t.duration) : ""))
    total.textContent = timed(t) ? fmt(t.duration) : "";
  if (!timed(t)) return;
  if (bar) {
    const p = (s / t.duration).toFixed(5);
    bar.style.transform = "scaleX(" + p + ")";
    bar.parentElement.style.setProperty("--p", p);
  }
  // smooth fill between server updates; reduced motion steps once a second via clock()
  if (!d.paused && !calm.matches && s < t.duration)
    frame = requestAnimationFrame(progress);
}
function clock() {
  if (!d) return;
  const notice = document.querySelector("#playback-notice");
  if(notice) notice.innerHTML = noticeText();
  const miniTime = document.querySelector("#mini-time");
  if(miniTime) miniTime.textContent = fmt(played());
  cancelAnimationFrame(frame);
  progress();
  if (d.empty && document.querySelector("#countdown"))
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
          '<div class="welcome"><img src="/sakura.webp" alt="Mewlo • Cyber Cat"><h2>เข้าห้อง ' +
          esc(r.name) +
          '</h2><p>ตั้งชื่อเล่นเพื่อขอเพลง</p><form class="field-composer" novalidate><span class="field-icon" aria-hidden="true">' + icon('user-round') + '</span><input required maxlength="24" name="input" placeholder="ชื่อเล่นของคุณ" aria-label="ชื่อเล่น" aria-describedby="input-error"><button class="primary">เข้าห้อง</button><small class="fielderror" id="input-error" hidden></small></form></div>';
      lucide.createIcons();
      return;
    }
    if (!r.room) return;
    const same =
      d &&
      JSON.stringify({ ...d, elapsed: 0, elapsedMs: 0, now: 0 }) ===
        JSON.stringify({ ...r, elapsed: 0, elapsedMs: 0, now: 0 });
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
  if (e.target.dataset.setting === "volume") {
    e.target.style.setProperty("--v", e.target.value + "%");
    e.target.nextElementSibling.textContent = e.target.value + "%";
  }
};
root.onsubmit = (e) => {
  e.preventDefault();
  if (e.target.classList.contains("gsearch")) return;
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
  if (cmd === "theme") {
    wow.toggleTheme();
    draw();
    root.querySelector('[data-do="theme"]')?.focus({ preventScroll: true });
    return;
  }
  if (cmd === "playnow") wow.fly(e.target.closest(".row"));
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
    if (arg === "guide") {
      guide.open();
      scrollTo(0, 0);
    }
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
guide.init(() => {
  if (d && page === "guide") draw();
});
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
            : j.limit === 25
              ? " • Mix สูงสุด 25 เพลง"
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
