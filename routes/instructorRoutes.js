// routes/instructorRoutes.js

const express = require('express');
const router = express.Router();
const instructorController = require('../controllers/instructorController');
const { isInstructor } = require('../Middlewares/authMiddleware'); 

// ทุกเส้นทางในไฟล์นี้ต้องผ่าน Middleware isInstructor
router.use(isInstructor); 

// GET /instructor/dashboard - หน้า Check-in หลัก
router.get('/dashboard', isInstructor, instructorController.showDashboard);

// GET /instructor/students สำหรับดูรายชื่อ
router.get('/students', isInstructor, instructorController.showStudentsList);

// POST /instructor/checkin - API สำหรับบันทึกการเช็คชื่อ/สแกนบาร์โค้ด
router.post('/checkin', instructorController.recordCheckIn);

// POST /instructor/deduct - API สำหรับบันทึกการหักคะแนนวินัย
router.post('/deduct', instructorController.recordDisciplineDeduction);

// Route สำหรับหน้าบันทึกกิจกรรม (View)
router.get('/record/activity', isInstructor, instructorController.showActivityRecordingPage);

// Route สำหรับดึงข้อมูลบัตรนักศึกษา
router.get('/api/student/:studentId', isInstructor, instructorController.getStudentCardInfo);

// Route สำหรับหน้าประวัติการเช็คชื่อ
router.get('/attendance/history', isInstructor, instructorController.showAttendanceHistory); 

// Route สำหรับดึงรายการวินัย
router.get('/api/disciplines', isInstructor, instructorController.getDisciplineList);

// Route สำหรับการหักคะแนน
router.post('/deduct/score', isInstructor, instructorController.recordDeduction);

// Route สำหรับหน้าประวัติการหักคะแนน
router.get('/history/deduction', isInstructor, instructorController.showDeductionHistory);

// Route สำหรับการบันทึกสถานะด้วยตนเอง (เช็คลา)
router.post('/manual/attendance', isInstructor, instructorController.manualAttendanceUpdate);

// Route สำหรับ API บันทึกกิจกรรม
router.post('/record/activity', isInstructor, instructorController.recordActivity);

router.post('/api/student/:studentId', isInstructor, instructorController.getStudentCardInfo);

// ✅ หน้าเปลี่ยนรหัสผ่าน
router.get("/change_password", isInstructor, instructorController.showChangePasswordPage);
router.post("/change_password", isInstructor, instructorController.changePassword);


// ✅ Export รายงานเป็น PDF
router.get('/export/attendance/pdf', isInstructor, instructorController.exportAttendancePdf);
router.get("/export/deduction/pdf", instructorController.exportDeductionPdf);

module.exports = router;