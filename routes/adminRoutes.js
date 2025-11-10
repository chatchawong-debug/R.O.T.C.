// /routes/adminRoutes.js
const express = require("express");
const router = express.Router();
const adminController = require("../controllers/adminController");
const { isAdmin } = require("../Middlewares/authMiddleware");
const upload = require("../Middlewares/uploadMiddleware");

// 🛡️ ตรวจสอบสิทธิ์ทุกหน้าในกลุ่มนี้
router.use(isAdmin);

// --- 📊 หน้ารายงานและหน้าหลัก ---
router.get("/summary", adminController.showSummaryReport);
router.get("/data_management", adminController.showDataManagement);
router.get("/scores/detail", adminController.showScoresDetailPage);

// --- 👨‍🏫 จัดการผู้ใช้ (Instructor) ---
router.get("/add-instructor", adminController.showAddInstructorForm);
router.post("/add-instructor", adminController.addInstructor);
router.get("/edit/user/:id", adminController.editUserPage);
router.post("/edit/user/:id", adminController.updateUser);
router.get("/delete-user/:userId", adminController.deleteUser);

// --- 🧑‍🎓 จัดการนักศึกษา (Student) ---
router.get("/add-student", adminController.showAddStudentForm);
router.post("/add-student", upload.single("Photo"), adminController.addStudent);
router.get("/edit/student/:id", adminController.editStudentPage);
router.post("/edit/student/:id", upload.single("Photo"), adminController.updateStudent);
router.get("/delete-student/:studentId", adminController.deleteStudent);

// --- 📦 ส่งออก Excel ---
router.get("/export", adminController.exportReport);

module.exports = router;
