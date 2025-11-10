// /middlewares/uploadMiddleware.js
const multer = require("multer");
const path = require("path");
const fs = require("fs");

// 🔹 สร้างโฟลเดอร์เก็บรูปอัตโนมัติถ้ายังไม่มี
const uploadDir = path.join(__dirname, "../public/uploads/student_photos");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
  console.log("📂 Created folder:", uploadDir);
}

// 🔹 กำหนดที่เก็บไฟล์และชื่อไฟล์
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = file.fieldname + "-" + uniqueSuffix + ext;
    cb(null, safeName);
  },
});

// 🔹 กรองเฉพาะไฟล์รูป
const fileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png/;
  const isMimeOk = allowed.test(file.mimetype);
  const isExtOk = allowed.test(path.extname(file.originalname).toLowerCase());

  if (isMimeOk && isExtOk) cb(null, true);
  else cb(new Error("❌ รองรับเฉพาะไฟล์รูปภาพ (JPEG/JPG/PNG) เท่านั้น"));
};

// 🔹 กำหนดขนาดไฟล์สูงสุด (5MB)
const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

// ✅ export multer instance (สามารถใช้ .single() หรือ .array() ได้)
module.exports = upload;