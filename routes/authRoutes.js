// routes/authRoutes.js

const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const loginLimiter = require('../Middlewares/loginLimiter');

// GET /login - แสดงหน้า Login
router.get("/login", authController.showLoginPage);

// GET /logout - ออกจากระบบ
router.get("/logout", authController.logoutUser);

// GET / - เส้นทางหลัก
router.get("/", authController.redirectToDashboard);

router.post('/login', loginLimiter, authController.loginUser);

module.exports = router;