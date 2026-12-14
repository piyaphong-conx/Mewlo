import { DurableObject } from "cloudflare:workers";
import assets from "./assets.generated.js";
const unavailable = () =>
  Response.json({ error: "กำลังเชื่อมต่อ Mewlo" }, { status: 503 });
export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    // Keep previously shared room links and QR codes usable.
    if (u.hostname === "max-music-guest.piyaphong-conx.workers.dev" && u.pathname === "/" && ["GET", "HEAD"].includes(req.method)) {
      u.hostname = "mewlo.piyaphong-conx.workers.dev";
      return Response.redirect(u.href, 302);
    }
    const path = u.pathname;
    if (path === "/bridge") {
      if (
        !env.RELAY_SECRET ||
        req.headers.get("Authorization") !== "Bearer " + env.RELAY_SECRET ||
        req.headers.get("Upgrade")?.toLowerCase() !== "websocket"
      )
        return new Response(null, { status: 403 });
    } else if (path === "/api") {
      if (
        req.method !== "POST" ||
        req.headers.get("Origin") !== u.origin ||
        !req.headers.get("Content-Type")?.includes("application/json") ||
        Number(req.headers.get("Content-Length") || 8192) > 4096
      )
        return new Response(null, { status: 403 });
    } else if (path !== "/events") {
      const entry = assets[path];
      if (!Array.isArray(entry)) return new Response(null, { status: 404 });
      return new Response(Uint8Array.fromBase64(entry[1]), {
        headers: {
          "Content-Type": entry[0],
          "Referrer-Policy": "no-referrer",
          "X-Frame-Options": "DENY",
          "Cache-Control": path.endsWith(".png")
            ? "public,max-age=3600"
            : "no-cache",
          "Content-Security-Policy":
            "default-src 'self'; img-src 'self' data: https://i.ytimg.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
        },
      });
    }
    return ctx.exports.Bridge.getByName("guest").fetch(req);
  },
};
export class Bridge extends DurableObject {
  pending = new Map();
  clients = new Set();
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/bridge") {
      for (const old of this.ctx.getWebSockets()) old.close(1000, "replaced");
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      this.ctx.setWebSocketAutoResponse(
        new WebSocketRequestResponsePair("ping", "pong"),
      );
      return new Response(null, { status: 101, webSocket: client });
    }
    if (path === "/events") {
      if (this.clients.size >= 150) return unavailable();
      const { readable, writable } = new TransformStream();
      const w = writable.getWriter();
      this.clients.add(w);
      const tick = setInterval(() => this.write(w, ": ping"), 20000);
      w.closed
        .catch(() => {})
        .finally(() => {
          clearInterval(tick);
          this.clients.delete(w);
        });
      this.write(w, ": ready");
      return new Response(readable, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          "Content-Encoding": "identity",
        },
      });
    }
    const ws = this.ctx.getWebSockets().find((x) => x.readyState === 1);
    if (!ws || this.pending.size >= 50) return unavailable();
    const id = crypto.randomUUID(),
      body = await req.text();
    const cookie =
      req.headers
        .get("cookie")
        ?.match(/(?:^|; )maxguest=[a-f0-9-]{36}/)?.[0]
        .replace(/^; /, "") || "";
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve(unavailable());
      }, 8000);
      this.pending.set(id, (r) => {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve(r);
      });
      ws.send(
        JSON.stringify({
          id,
          body,
          cookie,
          ip: req.headers.get("cf-connecting-ip"),
        }),
      );
    });
  }
  write(w, s) {
    w.write(new TextEncoder().encode(s + "\n\n")).catch(() =>
      this.clients.delete(w),
    );
  }
  webSocketMessage(ws, data) {
    if (data === "update") {
      for (const w of this.clients) this.write(w, "data: update");
      return;
    }
    const { id, status, body, cookie } = JSON.parse(data);
    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    };
    if (cookie) headers["Set-Cookie"] = cookie;
    this.pending.get(id)?.(new Response(body, { status, headers }));
  }
}
