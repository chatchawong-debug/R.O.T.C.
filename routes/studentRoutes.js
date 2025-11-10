// routes/studentRoutes.js

const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');
const { isStudent } = require('../Middlewares/authMiddleware'); 

// ทุกเส้นทางในไฟล์นี้ต้องผ่าน Middleware isStudent
router.use(isStudent);

// GET /student/scores - แสดงพอร์ทัลหลักของนักศึกษา
router.get('/scores', studentController.showStudentScores);
router.get("/change_password", studentController.showChangePasswordPage);
router.post("/change_password", studentController.changePassword);

module.exports = router;