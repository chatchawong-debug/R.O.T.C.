// root.js (Main Server File)
const express = require("express");
const session = require("express-session");
const path = require("path");
const cron = require('node-cron');
const flash = require('connect-flash');
const app = express();
const PORT = process.env.PORT || 3000;

// --- Import DB Service ---
const dbService = require("./services/db"); //นำเข้าไฟล์ db.js

// --- กำหนด Pool ให้เป็น Global ---
global.db = dbService.pool; 

// --- Import Routes ---
const authRoutes = require("./routes/authRoutes");
const instructorRoutes = require("./routes/instructorRoutes");
const adminRoutes = require("./routes/adminRoutes");
const studentRoutes = require("./routes/studentRoutes");
const attendanceServices = require('./services/attendanceServices.js');

// --- Middlewares ---
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ตั้งค่า Session
app.use(
  session({
    secret: "YOUR_VERY_STRONG_SECRET_KEY_FOR_SESSION",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 },
  })
);

app.use(flash());

// ✅ ทำให้ flash message ใช้งานในทุก view ได้
app.use((req, res, next) => {
  res.locals.success = req.flash('success');
  res.locals.error = req.flash('error');
  next();
});

// --- การเชื่อมต่อ Routes ---
app.use("/", authRoutes);
app.use("/instructor", instructorRoutes);
app.use("/admin", adminRoutes);
app.use("/student", studentRoutes);

// ตั้งเวลาให้รันทุกวัน เวลา 14:01 น.
// 01 14 * * * หมายถึง: นาทีที่ 01, ชั่วโมงที่ 14 (บ่าย 2), ทุกวัน, ทุกเดือน, ทุกวันในสัปดาห์
cron.schedule('01 14 * * *', () => {
    console.log('Running Auto Mark Absent job...');
    attendanceServices.autoMarkAbsent();
}, {
    scheduled: true,
    timezone: "Asia/Bangkok" // 💡 กำหนด Timezone ให้ตรงกับพื้นที่ใช้งาน
});

// --- การจัดการ Error 404 ---
app.use((req, res, next) => {
  res.status(404).send("Sorry, page not found!");
});

// --- ทดสอบและเริ่มต้น Server ---
async function startServer() {
  console.log("Attempting to connect to the database...");
  try {
    // 🔑 เรียกใช้ฟังก์ชันทดสอบการเชื่อมต่อจาก dbService
    await dbService.connectDB();

    app.listen(PORT, () => {
      console.log(`🚀 Server started successfully on http://localhost:${PORT}`);
    });
  } catch (err) {
    // หาก connectDB โยน Error มา จะถูกจับที่นี่
    process.exit(1);
  }
}
startServer();