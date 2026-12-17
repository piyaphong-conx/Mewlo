// Mewlo • command guide page ("คู่มือคำสั่ง")
// Renders GET /guide.json (built on the server from controls.js + guide.js, so it matches /help).
(function () {
  const esc = (x) =>
    String(x ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const icon = (name) => '<i data-lucide="' + name + '"></i>';
  const norm = (s) => String(s ?? "").toLowerCase();
  let data = null,
    state = "idle", // idle | loading | ready | error
    query = "",
    group = "all",
    onChange = () => {};

  // ---------- data ----------
  function prepare(j) {
    for (const g of j.groups)
      for (const c of g.commands)
        c.h = norm(
          [
            c.name,
            c.usage,
            c.prefix,
            c.description,
            c.detail,
            g.title,
            c.manageServer ? "ผู้ดูแล จัดการเซิร์ฟเวอร์" : "",
            ...c.options.flatMap((o) => [
              o.name,
              o.description,
              ...o.choices.flatMap((x) => [x.name, x.value]),
            ]),
          ].join(" "),
        );
    const text = (x) => (x.h = norm(x.title + " " + x.text));
    j.start.steps.forEach(text);
    j.start.notes.forEach(text);
    j.trouble.items.forEach(text);
    for (const g of j.groups) g.notes.forEach(text);
    return j;
  }
  async function load() {
    if (state === "loading" || state === "ready") return;
    state = "loading";
    try {
      const r = await fetch("/guide.json", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      data = prepare(await r.json());
      state = "ready";
    } catch {
      state = "error";
    }
    onChange();
  }

  // ---------- filter ----------
  const terms = () =>
    norm(query)
      .split(/\s+/)
      .map((t) => t.replace(/^[/!]+/, ""))
      .filter(Boolean);
  const hit = (x, t) => t.every((w) => x.h.includes(w));

  // ---------- pieces ----------
  const copyBtn = (text, label, cls = "ghost icon gcopy") =>
    '<button type="button" class="' +
    cls +
    '" data-g="copy:' +
    esc(text) +
    '" aria-label="' +
    esc(label) +
    '" title="คัดลอก">' +
    icon("copy") +
    "</button>";
  function usage(c) {
    return (
      "<b>/" +
      esc(c.name) +
      "</b>" +
      c.options
        .map(
          (o) =>
            ' <span class="garg' +
            (o.required ? "" : " opt") +
            '">' +
            esc(o.required ? o.name : "[" + o.name + "]") +
            "</span>",
        )
        .join("")
    );
  }
  function optionRow(o) {
    const range =
      o.kind === "number" && o.min != null
        ? " (" + o.min + "–" + o.max + ")"
        : "";
    return (
      "<div><dt><code>" +
      esc(o.name) +
      "</code><em>" +
      (o.required ? "จำเป็น" : "ไม่บังคับ") +
      "</em></dt><dd>" +
      esc(o.description + range) +
      (o.choices.length
        ? '<span class="gchoices">' +
          o.choices
            .map(
              (x) =>
                '<span class="gchoice"><code>' +
                esc(x.value) +
                "</code> " +
                esc(x.name) +
                "</span>",
            )
            .join("") +
          "</span>"
        : "") +
      "</dd></div>"
    );
  }
  function card(c) {
    return (
      '<article class="gcmd" id="g-' +
      esc(c.name) +
      '"><div class="gtop"><code class="gcode">' +
      usage(c) +
      "</code>" +
      (c.manageServer
        ? '<span class="badge gadmin" title="ต้องมีสิทธิ์จัดการเซิร์ฟเวอร์ Discord">ผู้ดูแล</span>'
        : "") +
      copyBtn("/" + c.name, "คัดลอกคำสั่ง /" + c.name) +
      '</div><p class="gdesc">' +
      esc(c.detail) +
      "</p>" +
      (c.options.length
        ? '<dl class="gopts">' + c.options.map(optionRow).join("") + "</dl>"
        : "") +
      '<div class="gprefix">' +
      (c.prefix
        ? '<span class="gplabel">พิมพ์ในแชต</span><button type="button" class="ghost gpre" data-g="copy:' +
          esc("!" + c.name + (c.options.length ? " " : "")) +
          '" aria-label="คัดลอก ' +
          esc("!" + c.name) +
          '"><code>' +
          esc(c.prefix) +
          "</code>" +
          icon("copy") +
          "</button>"
        : '<span class="gplabel">ใช้ / เท่านั้น</span>') +
      "</div></article>"
    );
  }
  const notes = (list) =>
    list.length
      ? '<ul class="gnotes">' +
        list
          .map((n) => "<li><b>" + esc(n.title) + "</b><span>" + esc(n.text) + "</span></li>")
          .join("") +
        "</ul>"
      : "";
  function start(t) {
    const s = data.start,
      steps = s.steps.filter((x) => !t.length || hit(x, t)),
      ns = s.notes.filter((x) => !t.length || hit(x, t));
    if (!steps.length && !ns.length) return "";
    const all = !t.length;
    return (
      '<section class="gsec gstart" aria-labelledby="g-start"><h3 class="ghead" id="g-start">' +
      icon("rocket") +
      esc(s.title) +
      "</h3>" +
      (all ? '<p class="gintro">' + esc(s.intro) + "</p>" : "") +
      (steps.length
        ? '<ol class="gsteps">' +
          steps
            .map(
              (x) =>
                "<li><span class=\"gnum\" aria-hidden=\"true\"></span><div><b>" +
                esc(x.title) +
                "</b><p>" +
                esc(x.text) +
                "</p></div>" +
                (x.command
                  ? '<button type="button" class="ghost gstepcmd" data-g="copy:/' +
                    esc(x.command) +
                    '" aria-label="คัดลอกคำสั่ง /' +
                    esc(x.command) +
                    '"><code>/' +
                    esc(x.command) +
                    "</code>" +
                    icon("copy") +
                    "</button>"
                  : "") +
                "</li>",
            )
            .join("") +
          "</ol>"
        : "") +
      (ns.length ? '<div class="gtiles">' + ns.map((n) => "<div><b>" + esc(n.title) + "</b><p>" + esc(n.text) + "</p></div>").join("") + "</div>" : "") +
      "</section>"
    );
  }
  function trouble(t) {
    const tr = data.trouble,
      items = tr.items.filter((x) => !t.length || hit(x, t));
    if (!items.length) return "";
    return (
      '<section class="gsec" aria-labelledby="g-fix"><h3 class="ghead" id="g-fix">' +
      icon("life-buoy") +
      esc(tr.title) +
      '</h3><p class="gintro">' +
      esc(tr.intro) +
      '</p><div class="gtiles">' +
      items
        .map((n) => "<div><b>" + esc(n.title) + "</b><p>" + esc(n.text) + "</p></div>")
        .join("") +
      "</div></section>"
    );
  }
  function counts(t) {
    let n = 0;
    for (const g of data.groups) n += g.commands.filter((c) => !t.length || hit(c, t)).length;
    return n;
  }
  function pills() {
    return (
      '<button type="button" class="gpill' +
      (group === "all" ? " active" : "") +
      '" data-g="group:all" aria-pressed="' +
      (group === "all") +
      '">ทั้งหมด</button>' +
      data.groups
        .map(
          (g) =>
            '<button type="button" class="gpill' +
            (group === g.id ? " active" : "") +
            '" data-g="group:' +
            g.id +
            '" aria-pressed="' +
            (group === g.id) +
            '">' +
            icon(g.icon) +
            esc(g.title) +
            "</button>",
        )
        .join("")
    );
  }
  function body() {
    const t = terms();
    const wantAll = group === "all";
    let html = wantAll ? start(t) : "";
    for (const g of data.groups) {
      if (!wantAll && g.id !== group) continue;
      const cmds = g.commands.filter((c) => !t.length || hit(c, t)),
        ns = g.notes.filter((x) => !t.length || hit(x, t));
      if (!cmds.length && !ns.length) continue;
      html +=
        '<section class="gsec" aria-labelledby="g-' +
        g.id +
        '"><h3 class="ghead" id="g-' +
        g.id +
        '">' +
        icon(g.icon) +
        esc(g.title) +
        '<span class="badge">' +
        cmds.length +
        "</span></h3>" +
        (g.intro && !t.length ? '<p class="gintro">' + esc(g.intro) + "</p>" : "") +
        (cmds.length ? '<div class="gcmds">' + cmds.map(card).join("") + "</div>" : "") +
        notes(ns) +
        "</section>";
    }
    if (wantAll) html += trouble(t);
    if (wantAll && !t.length)
      html +=
        '<p class="gprefixnote">' +
        icon("message-square-text") +
        "<span>" +
        esc(data.prefix.note) +
        "</span></p>";
    if (!html)
      html =
        '<div class="gempty" role="status">' +
        icon("search-x") +
        "<b>ไม่พบคำสั่งที่ตรงกับ “" +
        esc(query.trim()) +
        "”</b><p>ลองค้นด้วยชื่อคำสั่ง เช่น play หรือคำไทย เช่น คิว เสียง ข้าม</p>" +
        '<button type="button" class="primary" data-g="clear">ล้างการค้นหา</button></div>';
    return html;
  }
  function summary() {
    const t = terms(),
      n = counts(t);
    return t.length || group !== "all"
      ? "แสดง " +
          (group === "all"
            ? n
            : data.groups.find((g) => g.id === group).commands.filter((c) => !t.length || hit(c, t)).length) +
          " จาก " +
          data.total +
          " คำสั่ง"
      : "ทั้งหมด " + data.total + " คำสั่ง";
  }

  // ---------- page ----------
  function page(back) {
    const head =
      '<div class="pagehead">' +
      back +
      "<h2>คู่มือคำสั่ง</h2>" +
      (data ? '<span class="badge">' + data.total + "</span>" : "") +
      "</div>";
    if (state === "error")
      return (
        head +
        '<div class="gempty" role="alert">' +
        icon("wifi-off") +
        "<b>โหลดคู่มือไม่ได้</b><p>ตรวจการเชื่อมต่อแล้วลองใหม่อีกครั้ง</p>" +
        '<button type="button" class="primary" data-g="retry">ลองใหม่</button></div>'
      );
    if (!data)
      return (
        head +
        '<div class="gloading" role="status" aria-live="polite"><span class="sk sk-line w60"></span><span class="sk sk-line w40"></span><span class="sk sk-line w50"></span><span class="sr">กำลังโหลดคู่มือ…</span></div>'
      );
    return (
      '<div class="guide">' +
      head +
      '<form class="gsearch field-composer" role="search" novalidate>' +
      icon("search") +
      '<input type="text" name="q" inputmode="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="ค้นหาคำสั่ง เช่น play, คิว, เสียง" aria-label="ค้นหาคำสั่ง" value="' +
      esc(query) +
      '"><button type="button" class="ghost icon gclear" data-g="clear" aria-label="ล้างการค้นหา"' +
      (query ? "" : " hidden") +
      ">" +
      icon("x") +
      '</button></form><div class="gbar"><div class="gpills" role="group" aria-label="กลุ่มคำสั่ง">' +
      pills() +
      '</div></div><p class="gcount" aria-live="polite">' +
      esc(summary()) +
      '</p><div class="gbody">' +
      body() +
      "</div></div>"
    );
  }
  // re-render only what search/filter changes, so typing never loses focus
  function update() {
    const root = document.querySelector("#root .guide");
    if (!root || !data) return;
    root.querySelector(".gpills").innerHTML = pills();
    root.querySelector(".gcount").textContent = summary();
    root.querySelector(".gbody").innerHTML = body();
    root.querySelector(".gclear").hidden = !query;
    window.lucide?.createIcons();
  }

  // ---------- copy ----------
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
  async function doCopy(btn, text) {
    const ok = await copy(text);
    window.wow?.toast(ok ? "คัดลอก " + text.trim() + " แล้ว" : "คัดลอกไม่ได้ ลองกดค้างที่คำสั่งเพื่อคัดลอกเอง");
    if (!ok) return;
    const svg = btn.querySelector("svg,i");
    if (!svg) return;
    btn.classList.add("done");
    svg.outerHTML = icon("check");
    window.lucide?.createIcons();
    setTimeout(() => {
      if (!btn.isConnected) return;
      btn.classList.remove("done");
      const back = document.createElement("i");
      back.setAttribute("data-lucide", "copy");
      btn.querySelector("svg,i")?.replaceWith(back);
      window.lucide?.createIcons();
    }, 1400);
  }

  // ---------- events ----------
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-g]");
    if (!b) return;
    const i = b.dataset.g.indexOf(":"),
      cmd = i < 0 ? b.dataset.g : b.dataset.g.slice(0, i),
      arg = i < 0 ? "" : b.dataset.g.slice(i + 1);
    if (cmd === "copy") doCopy(b, arg);
    else if (cmd === "group") {
      group = arg;
      update();
    } else if (cmd === "clear") {
      query = "";
      const input = document.querySelector(".gsearch input");
      if (input) {
        input.value = "";
        input.focus({ preventScroll: true });
      }
      update();
    } else if (cmd === "retry") {
      state = "idle";
      onChange();
      load();
    }
  });
  document.addEventListener("input", (e) => {
    if (!e.target.matches?.(".gsearch input")) return;
    query = e.target.value;
    update();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && e.target.matches?.(".gsearch input") && query) {
      e.preventDefault();
      query = "";
      e.target.value = "";
      update();
    }
  });
  document.addEventListener("submit", (e) => {
    if (e.target.classList?.contains("gsearch")) e.preventDefault();
  });

  // the app redraws #root on every server update: keep typing focus and the filter strip position
  function remember() {
    const input = document.querySelector(".gsearch input"),
      pills = document.querySelector(".gpills");
    if (!input) return null;
    return {
      focus: document.activeElement === input,
      start: input.selectionStart,
      end: input.selectionEnd,
      strip: pills?.scrollLeft || 0,
    };
  }
  function restore(s) {
    if (!s) return;
    const input = document.querySelector(".gsearch input");
    if (!input) return;
    const pills = document.querySelector(".gpills");
    if (pills) pills.scrollLeft = s.strip;
    if (s.focus) {
      input.focus({ preventScroll: true });
      try {
        input.setSelectionRange(s.start, s.end);
      } catch {}
    }
  }
  window.guide = {
    page,
    open() {
      load();
    },
    init(fn) {
      onChange = fn;
    },
    remember,
    restore,
  };
})();
