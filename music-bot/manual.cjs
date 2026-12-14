const fs = require("node:fs");
const chapters = require("./guide");
const [a, b] = ["#เปิดเพลง", "#ทั่วไป"];
const html = `<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mewlo • คู่มือภาษาไทย</title>
<style>
*{box-sizing:border-box}body{max-width:920px;margin:auto;padding:22px;background:#fff5fa;color:#421f35;font:17px/1.7 "Leelawadee UI",Tahoma,sans-serif}
header{padding:28px;border-radius:24px;background:linear-gradient(125deg,#ffe4f1,#fffafd);overflow:auto}img{width:22%;float:right;margin-left:20px;border-radius:24%}h1,h2,p{margin:0 0 .6em}h1{font-size:clamp(23px,5vw,38px);line-height:1.3}small{letter-spacing:2px;color:#b11360;font-weight:bold}nav{display:flex;gap:8px;flex-wrap:wrap;margin:20px 0}a{color:#a41050;text-decoration:none;background:#ffe0ed;border-radius:9px;padding:6px 12px}section{padding:22px;border-radius:18px;background:#ffffff;margin-bottom:18px}h2{font-size:23px;color:#ad1357}p{color:#735062}article{display:grid;grid-template-columns:180px 1fr;gap:10px;padding:12px 0;border-top:1px solid #efd3df;break-inside:avoid}strong{color:#ac1556}footer{font-size:15px;color:#775367}@media(max-width:600px){article{display:block}strong{display:block}body{padding:10px}section,header{padding:16px}}@media print{body,header,section{background:white;color:#151527}h2,p,small,strong,footer{color:#282151}nav{display:none}h2,p{break-after:avoid}body{font-size:12pt}section{padding:8px}}
</style><header><img alt="Cyber Cat" src="data:image/png;base64,${fs.readFileSync("public/192.png").toString("base64")}"><small>Mewlo • ${require("./controls").commands.length} COMMANDS</small><h1>คู่มือขอเพลงและจัดการคิว</h1>เข้าห้องเสียง → ใช้ /play แล้ววางลิงก์ → ดูคิวด้วย /queue<br>อยากเก็บคิวไว้ใช้ /leave ถ้าจะล้างทั้งหมดใช้ /stop</header>
<nav>${chapters.map(([name], i) => '<a href="#s' + i + '">' + name + "</a>").join("")}</nav>
<section><h2>เริ่มที่ห้องไหน</h2><b>oh yeah</b> ใช้ ${a} • <b>ทดสอบ</b> ใช้ ${b}<br>คิวและลิงก์แยกตามเซิร์ฟเวอร์ บอตอยู่ได้ทีละหนึ่งห้องเสียงต่อเซิร์ฟเวอร์ หากใช้เว็บให้ดูชื่อห้องก่อนเพิ่มเพลง ถ้าต้องการเปลี่ยนห้อง ให้ใช้ /leave จากห้องเดิม เข้าอีกห้องแล้วใช้ /join</section>
${chapters
  .map(
    ([name, intro, ...lines], i) =>
      '<section id="s' +
      i +
      '"><h2>0' +
      (i + 1) +
      "　" +
      name +
      "</h2><p>" +
      intro +
      "</p>" +
      lines
        .map((line) => {
          const [key, detail] = line.split("|");
          return (
            "<article><strong>" +
            (key.startsWith("•") ? key.slice(1) : "/" + key) +
            "</strong><span>" +
            detail +
            "</span></article>"
          );
        })
        .join("") +
      "</section>",
  )
  .join("")}
<section><h2>ตัวอย่างเปิดห้องให้เพื่อน</h2>ผู้ดูแลใช้ /panel ครั้งเดียวแล้วปักหมุดข้อความ สมาชิกกดเปิดเว็บแล้วกดลิงก์ในข้อความส่วนตัวที่แสดงเฉพาะตน หากจะส่ง QR ให้ทุกคนในห้องใช้ /share เมื่อเปลี่ยนลิงก์ ภาพ QR เก่าจะใช้ไม่ได้ ให้แชร์อีกครั้ง<br><br>สมาชิกในห้องเสียงเดียวกันใช้คำสั่ง Discord เพื่อจัดคิวร่วมกันได้ เช่นเดียวกับแขกบนเว็บที่มีลิงก์และตั้งชื่อเล่นแล้ว หากหลุดชั่วคราวให้รอระบบกู้การเชื่อมต่อ หากบอตถูกนำออก บอตจะไม่พยายามกลับเข้าห้องเอง</section>
<footer>ใช้เฉพาะเนื้อหาที่ได้รับอนุญาตให้เข้าถึงและส่งต่อ • เปิดคู่มือใน Discord ด้วย /help • พิมพ์หรือบันทึกเป็น PDF ผ่านเมนูเบราว์เซอร์</footer></html>`;
fs.writeFileSync("Mewlo-TH.html", html);
