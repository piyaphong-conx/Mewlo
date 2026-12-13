// MAX Music • presentation layer: theme, toasts, petals, FLIP queue, page transitions, ripple, cover tint
(function () {
  const doc = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const ease = "cubic-bezier(.16,1,.3,1)";
  const motion = () => !reduced.matches;

  // ---------- theme ----------
  const meta = () => document.querySelector('meta[name="theme-color"]');
  function applyTheme(t) {
    doc.dataset.theme = t;
    meta()?.setAttribute("content", t === "dark" ? "#14070f" : "#fff6fa");
  }
  const dark = () => doc.dataset.theme === "dark";
  function toggleTheme() {
    const next = dark() ? "light" : "dark";
    try {
      localStorage.theme = next;
    } catch {}
    doc.classList.add("theming");
    applyTheme(next);
    setTimeout(() => doc.classList.remove("theming"), 420);
    petals.recolor();
  }
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
    let saved;
    try {
      saved = localStorage.theme;
    } catch {}
    if (!saved) {
      applyTheme(e.matches ? "dark" : "light");
      petals.recolor();
    }
  });
  applyTheme(doc.dataset.theme === "dark" ? "dark" : "light");

  // ---------- toasts ----------
  function toast(text) {
    const box = document.querySelector("#toast");
    if (!box || !text) return;
    const err = /ไม่ได้|ไม่มีสิทธิ์|ไม่พบ|ผิด|ไม่ถูกต้อง|ขาด|ลองใหม่|เต็ม|หมดอายุ|ระงับ/.test(text);
    const el = document.createElement("div");
    el.className = "toastitem" + (err ? " bad" : "");
    el.innerHTML =
      '<i data-lucide="' + (err ? "circle-alert" : "sparkles") + '"></i><span></span>';
    el.querySelector("span").textContent = text;
    box.appendChild(el);
    window.lucide?.createIcons();
    const items = box.querySelectorAll(".toastitem:not(.out)");
    if (items.length > 3) dismiss(items[0]);
    requestAnimationFrame(() => el.classList.add("in"));
    el.timer = setTimeout(() => dismiss(el), 3200);
    el.onclick = () => dismiss(el);
  }
  function dismiss(el) {
    if (el.classList.contains("out")) return;
    clearTimeout(el.timer);
    el.classList.add("out");
    setTimeout(() => el.remove(), motion() ? 320 : 0);
  }

  // ---------- sakura petals ----------
  const petals = (() => {
    let canvas, ctx, list = [], raf = 0, last = 0, w = 0, h = 0, color = [];
    const N = innerWidth < 600 ? 9 : 16;
    const palette = () =>
      dark() ? ["#ff8fc0", "#f06aa6", "#ffc2dc"] : ["#ffb7d5", "#ff9cc6", "#ffd3e5"];
    function size() {
      const r = Math.min(devicePixelRatio || 1, 1.5);
      w = innerWidth;
      h = innerHeight;
      canvas.width = w * r;
      canvas.height = h * r;
      ctx.setTransform(r, 0, 0, r, 0, 0);
    }
    function petal(top) {
      return {
        x: Math.random() * w,
        y: top ? -20 - Math.random() * h * 0.3 : Math.random() * h,
        s: 6 + Math.random() * 7,
        vy: 0.25 + Math.random() * 0.45,
        vx: 0.15 + Math.random() * 0.35,
        a: Math.random() * Math.PI * 2,
        va: (Math.random() - 0.5) * 0.02,
        sw: Math.random() * Math.PI * 2,
        c: (Math.random() * 3) | 0,
        o: 0.35 + Math.random() * 0.35,
      };
    }
    function frame(t) {
      raf = requestAnimationFrame(frame);
      if (t - last < 33) return; // ~30fps is plenty
      const dt = Math.min(3, (t - last) / 16.7);
      last = t;
      ctx.clearRect(0, 0, w, h);
      for (const p of list) {
        p.sw += 0.012 * dt;
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(p.sw) * 0.4) * dt;
        p.a += p.va * dt;
        if (p.y > h + 20 || p.x > w + 20) Object.assign(p, petal(true), { x: Math.random() * w - 40 });
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(p.sw * 1.7)));
        ctx.globalAlpha = p.o;
        ctx.fillStyle = color[p.c];
        ctx.beginPath();
        ctx.moveTo(0, -p.s);
        ctx.bezierCurveTo(p.s * 0.9, -p.s * 0.6, p.s * 0.7, p.s * 0.6, 0, p.s);
        ctx.bezierCurveTo(-p.s * 0.7, p.s * 0.6, -p.s * 0.9, -p.s * 0.6, 0, -p.s);
        ctx.fill();
        ctx.restore();
      }
    }
    function start() {
      if (!canvas || raf || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    function mount() {
      if (canvas || !motion()) return;
      canvas = document.createElement("canvas");
      canvas.id = "petals";
      canvas.setAttribute("aria-hidden", "true");
      document.body.prepend(canvas);
      ctx = canvas.getContext("2d");
      size();
      color = palette();
      list = Array.from({ length: N }, () => petal(false));
      start();
    }
    function unmount() {
      stop();
      canvas?.remove();
      canvas = null;
    }
    addEventListener("resize", () => canvas && size());
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
    reduced.addEventListener("change", () => (motion() ? mount() : unmount()));
    return { mount, recolor: () => (color = palette()) };
  })();

  // ---------- cover tint ----------
  const tints = new Map();
  let tintFor = "";
  function setTint(rgb) {
    // blend the cover colour with the theme pink so the card stays on-brand
    const [r, g, b] = rgb.map((v, i) => Math.round(v * 0.55 + [236, 84, 149][i] * 0.45));
    doc.style.setProperty("--tint", "rgb(" + r + " " + g + " " + b + ")");
    doc.style.setProperty("--tint-a", "rgb(" + r + " " + g + " " + b + " / .42)");
  }
  function tint(src) {
    if (!src || src === tintFor) return;
    tintFor = src;
    if (tints.has(src)) return setTint(tints.get(src));
    const pink = [236, 84, 149];
    if (!/^https:\/\/i\.ytimg\.com\//.test(src)) {
      tints.set(src, pink);
      return setTint(pink);
    }
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => {
      let rgb = pink;
      try {
        const c = document.createElement("canvas");
        c.width = 24;
        c.height = 18;
        const x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(im, 0, 0, 24, 18);
        const px = x.getImageData(0, 2, 24, 14).data; // skip letterbox rows
        let R = 0, G = 0, B = 0, W = 0;
        for (let i = 0; i < px.length; i += 4) {
          const r = px[i], g = px[i + 1], b = px[i + 2];
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          if (mx < 35 || mn > 235) continue;
          const wgt = 1 + ((mx - mn) / 255) * 4; // favour saturated pixels
          R += r * wgt; G += g * wgt; B += b * wgt; W += wgt;
        }
        if (W) rgb = [R / W, G / W, B / W].map((v) => Math.round(v));
      } catch {
        rgb = pink; // canvas tainted (no CORS)
      }
      tints.set(src, rgb);
      if (tintFor === src) setTint(rgb);
    };
    im.onerror = () => {
      tints.set(src, pink);
      if (tintFor === src) setTint(pink);
    };
    im.src = src;
  }

  // ---------- FLIP queue + page transitions ----------
  let lastPage = null;
  function before(page) {
    const list = document.querySelector("#root .list");
    const rows = new Map();
    if (list)
      for (const el of list.querySelectorAll(":scope > .row[data-key]"))
        rows.set(el.dataset.key, { rect: el.getBoundingClientRect(), el });
    return { page, rows, hadList: !!list, first: lastPage === null };
  }
  function ghost(info, list) {
    const lr = list.getBoundingClientRect();
    const g = info.el.cloneNode(true);
    g.className = "ghostrow";
    g.removeAttribute("data-key");
    g.removeAttribute("draggable");
    g.setAttribute("aria-hidden", "true");
    g.inert = true;
    for (const x of g.querySelectorAll("[data-do],[aria-label],[title],[id]")) {
      x.removeAttribute("data-do");
      x.removeAttribute("aria-label");
      x.removeAttribute("title");
      x.removeAttribute("id");
    }
    g.style.top = info.rect.top - lr.top + list.scrollTop + "px";
    g.style.height = info.rect.height + "px";
    list.appendChild(g);
    const a = g.animate(
      [
        { opacity: 1, transform: "none" },
        { opacity: 0, transform: "translateX(28px) scale(.97)" },
      ],
      { duration: motion() ? 320 : 160, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" },
    );
    a.onfinish = () => g.remove();
  }
  function after(fx, page) {
    document.querySelector("#root")?.removeAttribute("aria-busy");
    const main = document.querySelector("#root main");
    if (fx.first || fx.page !== page) {
      const parts = fx.first
        ? document.querySelectorAll("#root header, #root .toolbar, #root .deck, #root main > .sheet, #root .layout > .sheet")
        : document.querySelectorAll("#root main > .layout, #root main > .sheet");
      parts.forEach((el, i) =>
        el.animate(
          motion()
            ? [{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }]
            : [{ opacity: 0 }, { opacity: 1 }],
          { duration: motion() ? 520 : 200, delay: motion() ? i * 70 : 0, easing: ease, fill: "backwards" },
        ),
      );
    }
    lastPage = page;
    const list = document.querySelector("#root .list");
    if (list && fx.hadList && fx.page === page) {
      const seen = new Set();
      let n = 0;
      for (const el of list.querySelectorAll(":scope > .row[data-key]")) {
        const k = el.dataset.key;
        seen.add(k);
        const old = fx.rows.get(k);
        if (old) {
          const now = el.getBoundingClientRect();
          const dx = old.rect.left - now.left, dy = old.rect.top - now.top;
          if ((dx || dy) && motion())
            el.animate(
              [{ transform: "translate(" + dx + "px," + dy + "px)" }, { transform: "none" }],
              { duration: 460, easing: ease },
            );
        } else {
          el.animate(
            motion()
              ? [
                  { opacity: 0, transform: "translateY(-10px) scale(.98)" },
                  { opacity: 1, transform: "none" },
                ]
              : [{ opacity: 0 }, { opacity: 1 }],
            { duration: 420, delay: Math.min(n++, 6) * 45, easing: ease, fill: "backwards" },
          );
          el.classList.add("fresh");
          setTimeout(() => el.classList.remove("fresh"), 1400);
        }
      }
      for (const [k, info] of fx.rows) if (!seen.has(k)) ghost(info, list);
    }
    tint(document.querySelector("#root .art")?.getAttribute("src"));
  }

  // ---------- fly cover to the now-playing card ----------
  function fly(row) {
    if (!motion() || !row) return;
    const from = row.querySelector("img"), to = document.querySelector("#root .art");
    if (!from || !to) return;
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const im = from.cloneNode();
    im.className = "flycover";
    im.removeAttribute("loading");
    Object.assign(im.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px" });
    document.body.appendChild(im);
    const sx = b.width / a.width, sy = b.height / a.height;
    const dx = b.left - a.left, dy = b.top - a.top;
    const lift = Math.min(160, Math.abs(dy) * 0.3 + 60);
    im.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1, borderRadius: "9px" },
        { transform: "translate(" + dx * 0.45 + "px," + (dy * 0.45 - lift) + "px) scale(" + (1 + (sx - 1) * 0.5) + ")", opacity: 1, offset: 0.55 },
        { transform: "translate(" + dx + "px," + dy + "px) scale(" + sx + "," + sy + ")", opacity: 0.15, borderRadius: "3px" },
      ],
      { duration: 780, easing: "cubic-bezier(.45,0,.2,1)", fill: "forwards" },
    ).onfinish = () => {
      im.remove();
      document.querySelector("#root .artwrap")?.animate(
        [{ transform: "scale(.96)" }, { transform: "scale(1.03)" }, { transform: "none" }],
        { duration: 520, easing: ease },
      );
    };
  }

  // ---------- ripple ----------
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect();
    const d = Math.max(r.width, r.height) * 2.2;
    const s = document.createElement("span");
    s.className = "ripple";
    s.setAttribute("aria-hidden", "true");
    Object.assign(s.style, { width: d + "px", height: d + "px", left: e.clientX - r.left - d / 2 + "px", top: e.clientY - r.top - d / 2 + "px" });
    b.appendChild(s);
    s.animate(
      [
        { transform: "scale(0)", opacity: 0.45 },
        { transform: "scale(1)", opacity: 0 },
      ],
      { duration: 560, easing: "cubic-bezier(.2,.6,.3,1)" },
    ).onfinish = () => s.remove();
  });

  addEventListener("DOMContentLoaded", () => petals.mount());
  if (document.readyState !== "loading") petals.mount();
  window.wow = { toast, toggleTheme, dark, before, after, fly, tint };
})();
