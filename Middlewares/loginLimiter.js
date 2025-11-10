// ./Middlewares/loginLimiter.js

const rateLimit = require('express-rate-limit');

// กำหนดค่า Rate Limiter สำหรับป้องกัน Brute-Force Attack บนหน้า Login
const loginLimiter = rateLimit({
    // ⏳ windowMs: ระยะเวลาที่ใช้ในการนับจำนวนการร้องขอ
    windowMs: 5 * 60 * 1000, // 15 นาที (หน่วยเป็นมิลลิวินาที)

    // ⛔ max: จำนวนคำขอสูงสุดที่อนุญาตในช่วง windowMs ต่อ IP
    max: 5, // อนุญาตให้พยายาม Login ได้สูงสุด 5 ครั้งใน 15 นาที

    // 🔑 statusCode: รหัสสถานะ HTTP ที่จะส่งกลับเมื่อเกินขีดจำกัด
    statusCode: 429, // Too Many Requests

    // 💬 message: ข้อความที่กำหนดเอง (ใช้ใน handler ด้านล่าง)
    message: { 
        error: "บัญชีของคุณถูกล็อกชั่วคราว!! กรุณาติดต่อผู้ดูแลและลองใหม่อีกครั้ง ใน 5 นาที",
    },

    // 🔨 handler: ฟังก์ชันสำหรับจัดการการตอบกลับเมื่อเกินขีดจำกัด
    handler: (req, res, next, options) => {
        // ตั้งค่าข้อความผิดพลาดใน req.session เพื่อให้หน้า login.ejs นำไปแสดงผลใน Toast
        req.session.error = options.message.error; 
        
        // Redirect กลับไปหน้า Login
        return res.redirect('/login'); 
    },

    // ⚙️ ตัวเลือกมาตรฐาน
    standardHeaders: true, // แสดง header X-RateLimit-*
    legacyHeaders: false, // ซ่อน header ที่ไม่จำเป็น
});

module.exports = loginLimiter;