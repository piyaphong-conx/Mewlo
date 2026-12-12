# MAX Music

บอต Discord สำหรับหนึ่งเซิร์ฟเวอร์ หนึ่งห้องข้อความ และหนึ่งห้องเสียงในเวลาเดียวกัน

## วิธีใช้

เข้าห้องเสียงแล้วส่งลิงก์ YouTube ในห้องขอเพลง หรือใช้ /play url คิวรับครั้งละหนึ่งเพลง แม้ลิงก์จะมี Mix แนบมา ใช้เฉพาะเนื้อหาที่ได้รับอนุญาตให้เข้าถึงและส่งต่อ การเล่นขึ้นกับความพร้อมของต้นทาง

| คำสั่ง | การทำงาน |
|---|---|
| /play, /now, /queue | เพิ่มเพลง ดูเพลงปัจจุบัน ดูคิว |
| /pause, /resume, /skip | พัก เล่นต่อ ข้ามเพลง |
| /remove position, /clear | ลบตามเลขคิวหรือล้างเฉพาะเพลงที่รอ |
| /stop | หยุด ล้างคิว และออกจากห้อง |
| /tone, /help | เสียงทดสอบสองวินาทีและคู่มือ |

ใช้ ! แทน / ได้ เช่น !remove 2 ผู้ควบคุมต้องอยู่ห้องเสียงเดียวกับบอต คิวเก็บใน RAM ได้ 30 เพลงที่รอและหายเมื่อรีสตาร์ต บอตออกเมื่อคิวว่าง 60 วินาที

## ติดตั้ง

1. ใช้ Node.js 24, Python 3.14 และ FFmpeg ที่เรียกผ่าน PATH ได้
2. สร้างบอตที่ https://discord.com/developers/applications เปิด Message Content Intent ติดตั้งแบบ Guild Install พร้อม bot และ applications.commands ให้สิทธิ์ View Channels, Send Messages, Embed Links, Connect และ Speak
3. ใน PowerShell ที่โฟลเดอร์โปรเจกต์ รันคำสั่งด้านล่าง

~~~powershell
npm ci
python -m pip install -t vendor -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
~~~

4. ใส่ DISCORD_TOKEN และ TEXT_CHANNEL_ID ใน .env โดยใช้รหัสห้องข้อความจากโหมดนักพัฒนา ห้ามเผยแพร่ไฟล์นี้
5. รัน npm test และ npm run probe เพื่อตรวจระบบเสียงในเครื่อง จากนั้น npm start เพื่อเริ่มบอตและลงทะเบียนคำสั่งในเซิร์ฟเวอร์ รอ Registered 11 แล้วลอง /tone ใน Discord

หากลงทะเบียนคำสั่งไม่ได้ ตรวจการติดตั้งแอปและสิทธิ์ในห้องก่อน รันบอตเพียงหนึ่งโปรเซสต่อโทเคน
