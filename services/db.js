//../seevices/db.js

const mysql = require('mysql2/promise');

const pool = mysql.createPool({
    host: "localhost",
    user: "root",
    password: "",
    database: "rotc_system", 
    port: 3306,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
});

// 1. ส่งออก Pool เพื่อให้ไฟล์อื่นสามารถใช้ query ได้
exports.pool = pool;

// 2. ฟังก์ชันสำหรับทดสอบการเชื่อมต่อ
exports.connectDB = async () => {
    try {
        const connection = await pool.getConnection();
        connection.release();
        console.log("✅ Database connected success!");
        return true;
    } catch (err) {
        console.error("❌ Failed to connect to database!");
        console.error("Error Details:", err.message);
        throw err; // โยน Error เพื่อให้ root.js จัดการ
    }
};