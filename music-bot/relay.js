const WebSocket = require("ws");
const http = require("node:http");
function bridge(origin, secret) {
  const target = new URL(origin);
  if (target.protocol !== "https:" || target.origin !== origin)
    throw Error("Invalid worker origin");
  let socket;
  function connect() {
    const ws = (socket = new WebSocket("wss://" + target.host + "/bridge", {
      headers: { Authorization: "Bearer " + secret },
      handshakeTimeout: 12000,
      maxPayload: 16384,
    }));
    let alive = true;
    const heart = setInterval(() => {
      if (!alive || ws.readyState !== 1) return ws.terminate();
      alive = false;
      ws.send("ping");
    }, 25000);
    ws.on("open", () => {
      console.log("Guest relay connected");
      ws.send("update");
    });
    ws.on("close", () => {
      clearInterval(heart);
      setTimeout(connect, 5000);
    });
    ws.on("error", (e) => console.error("Guest relay:", e.code || e.name));
    ws.on("message", (raw) => {
      if (raw.toString() === "pong") {
        alive = true;
        return;
      }
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      const { id, body, cookie, ip } = msg;
      if (typeof body !== "string" || Buffer.byteLength(body) > 4096) return;
      const reply = (status, body, cookie) => {
        if (ws.readyState === 1)
          ws.send(JSON.stringify({ id, status, body, cookie }));
      };
      const req = http.request(
        {
          host: "127.0.0.1",
          port: 3781,
          path: "/api",
          method: "POST",
          timeout: 6000,
          headers: {
            Host: target.host,
            Origin: origin,
            "Content-Type": "application/json",
            Cookie: /^maxguest=[a-f0-9-]{36}$/.test(cookie) ? cookie : "",
            "X-Guest-IP": /^[0-9a-f.:]+$/i.test(ip) ? ip : "unknown",
          },
        },
        (res) => {
          const parts = [];
          res.on("data", (x) => parts.push(x));
          res.on("end", () =>
            reply(
              res.statusCode,
              Buffer.concat(parts).toString(),
              res.headers["set-cookie"]?.[0],
            ),
          );
        },
      );
      req.on("timeout", () => req.destroy());
      req.on("error", () => reply(503, "{}"));
      req.end(body);
    });
  }
  connect();
  const notify = () => {
    if (socket.readyState === 1) socket.send("update");
  };
  notify.isReady = () => socket?.readyState === WebSocket.OPEN;
  return notify;
}
module.exports = { bridge };
