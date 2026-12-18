# Mewlo

บอต Discord พร้อมเว็บภาษาไทย รองรับหนึ่งห้องข้อความและหนึ่งห้องเสียงพร้อมกันต่อเซิร์ฟเวอร์

## วิธีใช้

[คู่มือภาษาไทยแบบออฟไลน์](Mewlo-TH.html) เปิดในเบราว์เซอร์ หรือพิมพ์ /help ใน Discord เพื่อเลือกอ่าน 6 หัวข้อ สร้างไฟล์ใหม่จาก guide.js ด้วย node manual.cjs


เข้าห้องเสียงแล้วส่งลิงก์ YouTube ในห้องขอเพลง หรือใช้ /play url ลิงก์ที่มี list จะแสดงตัวเลือกนำเข้า Mix สูงสุด 25 เพลง และ Playlist ครบตามรายการที่เข้าถึงได้ ใช้เฉพาะเนื้อหาที่ได้รับอนุญาตให้เข้าถึงและส่งต่อ การเล่นขึ้นกับความพร้อมของต้นทาง

| คำสั่ง | การทำงาน |
|---|---|
| /play, /now, /queue | เพิ่มเพลง ดูเพลงปัจจุบัน ดูคิว |
| /pause, /resume, /skip | พัก เล่นต่อ ข้ามเพลง |
| /remove position, /clear | ลบตามเลขคิวหรือล้างเฉพาะเพลงที่รอ |
| /stop | หยุด ล้างคิว และออกจากห้อง |
| /join, /leave | เรียกบอตโดยยังไม่เล่นเพลง หรือออกและเก็บคิวไว้ ใช้ /resume เพื่อเล่นต่อ |
| /link, /dashboard, /qr | ขอ URL ปุ่มเปิดหน้าแขก หรือ QR เฉพาะผู้เรียก |
| /share | ส่งปุ่มเปิดเว็บและ QR ในห้องข้อความ |
| /panel | ผู้จัดการเซิร์ฟเวอร์สร้างหรืออัปเดตแผงถาวร ปักหมุดเองได้ |
| /resetlink | ผู้จัดการเซิร์ฟเวอร์กดยืนยันภายใน 60 วินาที ลิงก์และรูป QR เก่าใช้ไม่ได้ ให้แชร์ใหม่ |
| /move from to, /volume level, /mode order | ย้ายคิว ปรับเสียง 0–100 และเลือกโหมดจัดคิว |
| /tone, /help | เสียงทดสอบสองวินาทีและคู่มือ |

คำสั่งแชร์เว็บและแผงใช้ / เท่านั้น คำสั่งเล่นเพลงใช้ ! แทน / ได้ เช่น !remove 2 ผู้ควบคุมต้องอยู่ห้องเสียงเดียวกับบอต คิวรองรับรายการจาก Playlist ทั้งหมด บันทึกลง SQLite และพักทันทีเมื่อไม่มีผู้ฟัง ออกเมื่อไม่มีผู้ฟังต่อเนื่อง 15 นาที

## ติดตั้ง

1. ใช้ Node.js 24, Python 3.14 และ FFmpeg ที่เรียกผ่าน PATH ได้
2. สร้างบอตที่ https://discord.com/developers/applications เปิด Message Content Intent ติดตั้งแบบ Guild Install พร้อม bot และ applications.commands ให้สิทธิ์ View Channels, Send Messages, Embed Links, Attach Files, Read Message History, Connect และ Speak
3. ใน PowerShell ที่โฟลเดอร์โปรเจกต์ รันคำสั่งด้านล่าง

~~~powershell
npm ci
python -m pip install -t vendor -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
~~~

4. ใส่ DISCORD_TOKEN และ TEXT_CHANNEL_ID ใน .env โดยใช้รหัสห้องข้อความจากโหมดนักพัฒนา ห้ามเผยแพร่ไฟล์นี้
5. รัน npm test และ npm run probe เพื่อตรวจระบบเสียงในเครื่อง จากนั้น npm start เพื่อเริ่มบอตและลงทะเบียนคำสั่งในเซิร์ฟเวอร์ รอ Registered 29 แล้วลอง /tone ใน Discord

หากลงทะเบียนคำสั่งไม่ได้ ตรวจการติดตั้งแอปและสิทธิ์ในห้องก่อน รันบอตเพียงหนึ่งโปรเซสต่อโทเคน


## เว็บและการจัดห้อง

เปิด [Super Admin](http://127.0.0.1:3780) บนเครื่องที่รัน npm start เลือกเซิร์ฟเวอร์และห้องเสียงก่อนเพิ่มเพลง ปุ่มหยุดจะล้างคิวและออกจากห้อง เมื่อเปลี่ยนห้องหลังจบคิวให้กดหยุดก่อน หากต้องการหลายเซิร์ฟเวอร์ให้ตั้ง TEXT_CHANNEL_ID เป็นรหัสห้องข้อความคั่นด้วยจุลภาค หนึ่งรหัสต่อเซิร์ฟเวอร์ที่เชิญบอตแล้ว

- กดแชร์ห้องเพื่อดู QR และคัดลอกลิงก์แขก แขกใช้ชื่อเล่นกับเซสชันเฉพาะเบราว์เซอร์ จัดการเพลงได้ทั้งคิว รวมถึงลบเพลงคนอื่น หยุดและล้างคิว เฉพาะผู้ดูแลจึงจะเปลี่ยนสิทธิ์แขกได้ หลังรีสตาร์ตต้องใส่ชื่อใหม่
- คิวเริ่มด้วย Fair Queue การลากหรือกดลูกศรจะเปลี่ยนเป็นโหมดจัดเอง เลือกมาก่อนเล่นก่อนเพื่อเรียงตามเวลาขออีกครั้ง
- ข้อมูลอยู่ใน data/music.sqlite ระบบบันทึกตำแหน่งทุก 10 วินาที หลังรีสตาร์ตเข้าห้องเสียงแล้วกดเล่นต่อ ตำแหน่งที่บันทึกเป็นค่าประมาณ การเริ่มจากกลางเพลงอาจช้า
- หน้า Super Admin แสดงข้อมูลโปรเซสและห้องที่กำหนด ระงับห้องและหมุนลิงก์ได้ ผู้ใช้บนเครื่องนี้เข้าถึงสิทธิ์เต็มได้ผ่านพอร์ต 3780 จึงควรใช้บนเครื่องส่วนตัวและห้ามเผยแพร่พอร์ตนี้
- ค่าเริ่มต้นเปิดเฉพาะ loopback ทั้งสองพอร์ต ถ้าต้องการให้มือถืออื่นใช้จริงต้องมี HTTPS reverse proxy สำหรับพอร์ต 3781 เท่านั้น กำหนด GUEST_ORIGIN เป็น HTTPS origin ไม่มี / ท้าย ส่ง Host เดิมและเปิด SSE ให้ทำงานได้โดยไม่ buffer ตรวจสิทธิ์และจำกัดคำขอก่อนเปิดสาธารณะ
- เพิ่มเว็บไว้ในหน้าจอหลักผ่านเมนูเบราว์เซอร์ที่รองรับ PWA การเล่นและจัดคิวต้องออนไลน์ เสียงออกทาง Discord
- npm run smoke ใช้ Chrome กับฐานข้อมูลจำลองในหน่วยความจำ ไม่ส่งข้อความหรือเสียงเข้า Discord

## Production • Mewlo

- Docker Compose ใช้โปรเจกต์ max-music แยก network และ data จากบริการอื่น รันเพียงหนึ่งโปรเซสต่อ Discord token หยุดโปรเซสเดิมก่อนย้ายฐานข้อมูล ห้ามรัน npm start ซ้ำในเครื่องระหว่างที่ VPS ทำงาน
- สร้าง data ให้ UID 1000 เขียนได้และจำกัดสิทธิ์ .env เป็น 600 กำหนด DISCORD_TOKEN, TEXT_CHANNEL_ID, GUEST_ORIGIN (HTTPS origin ของ Worker ไม่มี / ท้าย) และ RELAY_SECRET แบบสุ่ม 32 ไบต์ตรงกับ Secret ของ Worker เก็บเฉพาะฝั่งเซิร์ฟเวอร์ ห้ามส่ง Discord token ไป Worker
- จากโฟลเดอร์ edge ใช้ npm ci และ node pack.js หลังติดตั้ง dependencies ในโฟลเดอร์หลักแล้ว สร้างไฟล์ JSON ส่วนตัวนอก Git ที่มีเฉพาะ RELAY_SECRET แล้วใช้ npx cf deploy --dry-run และ npx cf deploy --secrets-file ../data/relay.json หลังตรวจบัญชี เปลี่ยนไฟล์ใน public แล้วให้ pack และ deploy ใหม่
- บน VPS ใน /opt/max-music ใช้ docker compose up -d --build และ docker compose ps ตรวจสถานะ เก็บไฟล์ data/music.sqlite ไว้เวลาปรับรุ่น ใช้ docker compose logs --tail 20 music ตรวจการเริ่มระบบ
- หน้าแขกเปิดตามลิงก์ห้องจากเมนูแชร์ Worker ส่งเฉพาะ API แขกกลับเข้า container ผ่าน WebSocket ที่ container เปิดออกไปเอง ไม่มีพอร์ต guest ที่เปิดจาก VPS
- หน้าแอดมินไม่มี login เปิดผ่าน localhost ของ VPS เท่านั้น ผู้ใช้ในเครื่อง VPS เข้าถึงได้ ห้ามนำพอร์ต 3780 ไปผูกกับโดเมนสาธารณะ

## เพลย์ลิสต์และประวัติ

- วางลิงก์ YouTube หรือ YouTube Music ที่มี list ในเว็บหรือแชต หรือใช้ /playlist url เลือกทั้งหมด สุ่มสูงสุด 10 เพลง เลือกบางเพลง หรือเฉพาะเพลงในลิงก์ ใช้เลขเช่น 1,3-5 ใน Discord ตัวอย่างมีอายุ 10 นาที Mix อ่าน 25 รายการแรก ส่วน Playlist อ่านครบและข้ามเพลงซ้ำตอนเพิ่ม Mix อาจเปลี่ยนได้และควรใช้ลิงก์ที่มี v ด้วย
- /saveplaylist name เก็บเพลงที่เล่นและคิวใน SQLite สูงสุด 50 ชื่อต่อเซิร์ฟเวอร์ /loadplaylist name เพิ่มเพลงที่ยังไม่อยู่ในคิว ชื่อรายการใช้ร่วมกันในเซิร์ฟเวอร์เดียวกัน เปิดเมนูเพลย์ลิสต์บนเว็บเพื่อดูชื่อ
- /loop mode เลือก one, queue หรือ off และ /shuffle สุ่มเพลงรอพร้อมเปลี่ยนโหมดเป็นจัดเอง การข้ามเพลงจะไม่วนเพลงที่ข้าม
- /queue page และ /history page แสดงครั้งละ 25 รายการ ประวัติเก็บล่าสุด 80 รายการ ไม่แสดงเสียงทดสอบ บนเว็บให้กดประวัติและปุ่ม + เพื่อขอใหม่
- ลบ ล้างคิว หรือหยุดและล้างทั้งหมด ต้องยืนยันภายใน 60 วินาที หากลำดับเพลงเปลี่ยนให้ตรวจคิวอีกครั้ง
- แท็บที่เปิดอยู่รับการแจ้งเตือนจากเซิร์ฟเวอร์และตรวจสถานะสำรองทุกประมาณ 5 วินาที เมื่อกลับมาหน้าเว็บจะดึงสถานะอีกครั้ง

ประวัติถาวรเก็บในตาราง usage_log ของ data/music.sqlite เป็นเวลา 365 วัน
บันทึกคำสั่ง/กิจกรรม การจบเพลง ระยะเวลาที่เล่น และ stderr เมื่อดึงเสียงไม่สำเร็จ
ส่งออกด้วย node export-history.cjs โดยไฟล์จะอยู่ที่ data/usage-history.jsonl
รายการบนหน้าเว็บยังแสดงประวัติล่าสุด 80 เพลงและ 250 เหตุการณ์เพื่อจำกัดขนาดการตอบกลับ

Operations
- /health on the localhost admin port checks Discord readiness, relay connection and database access. The admin system page displays each component.
- YouTube cooldown is shared by all rooms, increasing from 5 to 30 minutes on repeated blocks.
- usage_log retention is 365 days, cleaned once a day while the process runs.
- ops/backup.py uses SQLite online backup, checks integrity and restores into a temporary database. Local backups in /var/backups/mewlo retain 30 days. These backups share the VPS disk and do not cover loss of the entire VPS.
- ops/mewlo-backup.timer runs at 03:30 Asia/Bangkok daily, including missed runs after reboot.
- Export with docker exec max-music-music-1 node export-history.cjs. Output is data/usage-history.jsonl, streamed one row at a time.

Reducing YouTube requests
- Playback reads title and duration from the same yt-dlp extraction that streams audio. Queued single links can show an unknown duration until playback starts. Playlist durations already provided by YouTube are retained.
- Title lookups are cached for one hour and concurrent lookups share a request.
- New playback extractions across rooms are spaced at least five seconds apart. Ordinary full songs already exceed this interval.
- Extractor, download and fragment retries are bounded. Successful extraction resets cooldown escalation, but does not cancel another active block.

A single video confirmation error is deferred for five minutes while other playable queued tracks continue. HTTP 429 or confirmation errors on two different videos within one minute activate the shared cooldown.
