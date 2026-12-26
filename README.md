# คลังหนังสือ

เว็บแอปบนมือถือ สแกน ISBN หลังหนังสือแล้วเก็บเข้าคลังส่วนตัว ไม่มี server ไม่มีขั้นตอน build

- ลองในเครื่อง: `npm start` แล้วเปิด http://localhost:8790
- ทดสอบ: `npm test`
- ขึ้นเว็บ: วางไฟล์ทั้งโฟลเดอร์บน static hosting ที่เป็น https (กล้องต้องใช้ https)
- ทุกครั้งที่ปล่อยเวอร์ชันใหม่ ต้องเปลี่ยน `VERSION` ใน `sw.js` ไม่งั้นมือถือจะใช้ไฟล์เก่า

## ข้อมูลอยู่ที่ไหน
- ในเครื่อง: IndexedDB `book-library`
- Google Drive: `library.json` ในโฟลเดอร์ซ่อนของแอป (สิทธิ์ `drive.appdata`) แก้เล่มเดียวกันสองเครื่อง ใช้ฉบับที่แก้ล่าสุด

## เปิดใช้ซิงก์ Google Drive
1. Google Cloud Console: สร้างโปรเจกต์ แล้วเปิด Google Drive API
2. ตั้งค่า OAuth consent screen แบบ External เพิ่มสิทธิ์ `drive.appdata` และใส่บัญชีตัวเองเป็น test user
3. สร้าง OAuth Client ID ชนิด Web application ใส่ที่อยู่เว็บใน Authorized JavaScript origins (เช่น `https://ชื่อ.github.io` และ `http://localhost:8790`)
4. เอา Client ID ไปใส่ในแอป: ตั้งค่า > Google Drive (ไม่ต้องใช้ client secret)

## Google Books (ไม่บังคับ)
เปิด Books API สร้าง API key จำกัดให้ใช้ได้เฉพาะที่อยู่เว็บของเราและเฉพาะ Books API แล้วใส่ในหน้าตั้งค่า

ตัวอ่านบาร์โค้ด: zxing-wasm 3.1.9 (MIT) ใน `vendor/`
