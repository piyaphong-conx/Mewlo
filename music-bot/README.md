# Music Bot
1. ที่ https://discord.com/developers/applications เลือก New Application แล้วเปิด Message Content Intent ในหน้า Bot
2. ใน Installation เลือก Guild Install และ scope bot ให้สิทธิ์ View Channels, Send Messages, Connect และ Speak จากนั้นใช้ลิงก์ติดตั้งในเซิร์ฟเวอร์ที่คุณดูแล
3. ใน Discord เปิด Developer Mode แล้วคลิกขวาห้องข้อความสำหรับขอเพลง เลือก Copy Channel ID
4. เปิด .env ด้วย Notepad ใส่ DISCORD_TOKEN และ TEXT_CHANNEL_ID หลังเครื่องหมาย = ห้ามแชร์โทเคน
5. เปิด PowerShell ในโฟลเดอร์นี้แล้วรัน npm start รอ Ready เข้าห้องเสียงปกติ พิมพ์ !tone ในห้องข้อความที่ตั้งไว้ ฟังเสียงทดสอบ 2 วินาที แล้วส่งลิงก์เดี่ยวทั้งข้อความ
6. ใช้ !queue ดู 20 รายการแรก, !skip ข้าม, !stop ล้างคิวและออก ทุกคนในห้องเสียงเดียวกันที่ส่งข้อความในห้องขอเพลงได้ใช้คำสั่งได้ บอตออกหลังคิวว่าง 60 วินาที คิวอยู่ในหน่วยความจำ
ใช้เฉพาะแหล่งเสียงที่ได้รับอนุญาตให้เข้าถึงและส่งต่อ
ติดตั้งใหม่ด้วย Node 24, Python, FFmpeg ใน PATH แล้วรัน npm ci และ python -m pip install -t vendor -r requirements.txt
