require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 10000,
  timezone: '+07:00'
});

// ✅ Export pool
exports.pool = pool;

// ✅ ฟังก์ชันทดสอบการเชื่อมต่อ
exports.connectDB = async () => {
  try {
    const connection = await pool.getConnection();
    const [result] = await connection.query("SELECT DATABASE() AS db, NOW() AS time;");
    console.log(`✅ Connected to database "${result[0].db}" successfully!`);
    console.log(`⏰ Server Time: ${result[0].time}`);
    connection.release();
    return true;
  } catch (err) {
    console.error("❌ Failed to connect to database!");
    console.error("Error Details:", err.message);
    throw err;
  }
};