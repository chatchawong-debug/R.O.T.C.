// controllers/studentController.js

const studentModel = require("../models/studentModel");
const attendanceModel = require("../models/attendanceModel");
const scoreModel = require("../models/scoreModel");
const bcrypt = require("bcryptjs");

// 1. แสดงหน้า Student Portal (GET /student/scores)
exports.showStudentScores = async (req, res) => {
  if (
    !req.session ||
    !req.session.user ||
    req.session.user.role !== "Student"
  ) {
    console.warn("Unauthorized access attempt or session expired.");
    // ถ้า session ไม่อยู่ ให้ redirect ไปหน้า login
    return res.redirect(
      "/login?error=" + encodeURIComponent("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่")
    );
  }

  const studentId = req.session.user.studentId;

  try {
    const studentCard = await studentModel.getStudentCardData(studentId) || {};
    const attendanceHistory = await attendanceModel.getAttendanceHistory(
      studentId
    );
    const deductionHistory = await scoreModel.getDeductionHistory(studentId);
    const activitySummary = await scoreModel.getActivityCount(studentId);
    const activityCount = activitySummary
      ? activitySummary.Total_Activity_Count
      : 0;
    const activityHours = activitySummary
      ? activitySummary.Total_Activity_Hours
      : 0;
    const initialScore = 100;
    const totalDeduction = deductionHistory.reduce(
      (sum, item) => sum + item.Score_Value,
      0
    );
    const finalScore = initialScore - totalDeduction;

    res.render("pages/student/scores", {
      title: "พอร์ทัลคะแนน นศท.",
      user: req.session.user,
      studentCard: studentCard,
      finalScore: finalScore,
      activityCount: activityCount,
      activityHours: activityHours,
      attendanceHistory: attendanceHistory,
      deductionHistory: deductionHistory,
      error: null,
    });
  } catch (error) {
    console.error(`Error showing student portal for ID ${studentId}:`, error);
    return res.status(500).render("pages/error", {
      message: "ไม่สามารถโหลดข้อมูลพอร์ทัลนักศึกษาได้",
      error: error.message,
    });
  }
};

// ✅ แสดงหน้าเปลี่ยนรหัสผ่าน
exports.showChangePasswordPage = (req, res) => {
  if (!req.session.user || req.session.user.role !== "Student") {
    return res.redirect("/login");
  }

  res.render("pages/student/change_password", {
    title: "เปลี่ยนรหัสผ่าน",
    user: req.session.user,
    success: req.flash("success"),
    error: req.flash("error"),
  });
};

// ✅ ดำเนินการเปลี่ยนรหัสผ่าน
exports.changePassword = async (req, res) => {
  const { oldPassword, newPassword, confirmPassword } = req.body;
  const student = req.session.user; // ✅ เก็บข้อมูลนักศึกษาที่ login ไว้ใน session

  try {
    // ✅ ดึงข้อมูลนักศึกษาจากฐานข้อมูล
    const foundStudent = await studentModel.getStudentById(student.studentId);

    if (!foundStudent) {
      return res.render("pages/student/change_password", {
        title: "เปลี่ยนรหัสผ่าน",
        user: req.session.user,
        error: "ไม่พบนักศึกษาในระบบ",
        success: null,
      });
    }

    // ✅ ตรวจรหัสผ่านเดิม
    const isMatch = await bcrypt.compare(
      oldPassword,
      foundStudent.Password_PIN
    );
    if (!isMatch) {
      return res.render("pages/student/change_password", {
        title: "เปลี่ยนรหัสผ่าน",
        error: "รหัสผ่านเดิมไม่ถูกต้อง",
        success: null,
      });
    }

    // ✅ ตรวจรหัสผ่านใหม่ต้องตรงกัน
    if (newPassword !== confirmPassword) {
      return res.render("pages/student/change_password", {
        title: "เปลี่ยนรหัสผ่าน",
        error: "รหัสผ่านใหม่ไม่ตรงกัน",
        success: null,
      });
    }

    // ✅ เข้ารหัสรหัสผ่านใหม่
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // ✅ อัปเดตรหัสผ่านในฐานข้อมูล
    await studentModel.updatePassword(student.studentId, hashedPassword);

    // ✅ แสดงข้อความสำเร็จ
    res.render("pages/student/change_password", {
      title: "เปลี่ยนรหัสผ่าน",
      user: req.session.user,
      error: null,
      success: "เปลี่ยนรหัสผ่านสำเร็จแล้ว!",
    });
  } catch (error) {
    console.error(error);
    res.render("pages/student/change_password", {
      title: "เปลี่ยนรหัสผ่าน",
      error: "เกิดข้อผิดพลาด กรุณาลองใหม่ภายหลัง",
      success: null,
    });
  }
};
