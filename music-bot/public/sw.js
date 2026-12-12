self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate")
    e.respondWith(
      fetch(e.request).catch(
        () =>
          new Response("MAX Music • กรุณาเชื่อมต่ออินเทอร์เน็ตอีกครั้ง", {
            headers: { "Content-Type": "text/plain;charset=utf-8" },
          }),
      ),
    );
});
