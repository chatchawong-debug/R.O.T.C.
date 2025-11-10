// controllers/authController.js
const userModel = require('../models/userModel');
const studentModel = require('../models/studentModel');
const bcrypt = require('bcryptjs')

// Helper: สำหรับกำหนดหน้า Redirect ตาม Role
const getRedirectPath = (role) => {
    switch (role) {
        case 'Admin':
            return '/admin/summary';
        case 'Instructor':
            return '/instructor/dashboard';
        case 'Student':
            return '/student/scores';
        default:
            return '/';
    }
};

// --- จัดการการ Submit Form Login (POST /login) ---
exports.loginUser = async (req, res) => {
    const { username, password } = req.body; 
    try {
        let result = null;

        // 1. พยายาม Login โดยอ้างอิงตาราง Users (Admin/Instructor)
        result = await userModel.verifyUserLogin(username, password);

        // 2. ถ้า Login จากตาราง Users ไม่สำเร็จ ให้ลอง Login จากตาราง Students
        if (!result.success) {
            // username คือ Student_ID, password คือ PIN
            result = await studentModel.verifyStudentLogin(username, password); 
        }
        if (result.success) {
            // ถ้าเป็น Student, Session จะมี fullName ติดมาด้วย
            const user = result.user;
            req.session.isLoggedIn = true;
            req.session.user = user;
            req.session.success = 'เข้าสู่ระบบสำเร็จ!';
            
            return res.redirect(getRedirectPath(user.role));
        } else {
            req.session.error = result.message || 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง';
            return res.redirect('/login');
        }
    } catch (error) {
        console.error('Login Process Error:', error);
        req.session.error = 'เกิดข้อผิดพลาดในการตรวจสอบสิทธิ์ กรุณาลองใหม่';
        return res.redirect('/login');
    }
};

// --- แสดงหน้า Login (GET /login) ---
exports.showLoginPage = (req, res) => {
    if (req.session.isLoggedIn) {
        return res.redirect(getRedirectPath(req.session.user.role));
    }
    const error = req.session.error;
    const success = req.session.success; // 🔑 ดึงค่า success 
    
    // ลบค่าออกจาก session หลังจากดึงมาใช้แล้ว
    delete req.session.error; 
    delete req.session.success; // 🔑 ลบ success ออกจาก session

    res.render('pages/login', {error: error || null, success: success || null}); 
};

// --- จัดการ Logout (GET /logout) ---
exports.logoutUser = (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error('Session destroy error:', err);
        }
        res.redirect('/login');
    });
};

// --- Redirect จากหน้าหลัก (GET /) ---
exports.redirectToDashboard = (req, res) => {
    if (req.session.isLoggedIn) {
        return res.redirect(getRedirectPath(req.session.user.role));
    }
    res.redirect('/login');
};