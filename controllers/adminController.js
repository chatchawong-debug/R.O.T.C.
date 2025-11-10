// controllers/adminController.js
const studentModel = require("../models/studentModel");
const scoreModel = require("../models/scoreModel");
const userModel = require("../models/userModel");
const attendanceModel = require("../models/attendanceModel");
const sectionModel = require("../models/sectionModel");
const excelService = require("../services/excelServices");
const path = require("path");
const multer = require('multer');
const fs = require("fs");
const fsPromises = require("fs/promises");
const bcrypt = require("bcryptjs");

// --- Helper Function สำหรับ Render View ---
const renderAdminView = (req, res, viewName, data = {}) => {
  const finalData = {
    ...data,
    error: req.session.error,
    success: req.session.success,
    user: req.session.user || null,
  };

  req.session.error = null;
  req.session.success = null;

  res.render(`pages/admin/${viewName}`, finalData);
};

// 📸 ตั้งค่าการอัปโหลดไฟล์
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '../public/uploads')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, 'student_' + Date.now() + ext);
  }
});
exports.upload = multer({ storage });

// --- Summary Report ---
exports.showSummaryReport = async (req, res) => {
  const user = req.session.user;

  try {
    // ✅ ดึงค่ากรองจาก query string
    const { year = 'all', company = 'all', platoon = 'all', squad = 'all' } = req.query;
    const ajax = req.query.ajax === 'true';

    // ✅ ดึงข้อมูลสรุปทั้งหมดจาก model
    const attendanceSummaryBySection = await attendanceModel.getAttendanceSummaryAllSections();
    const overallStudentSummary = await scoreModel.getOverallStudentSummary({
      year,
      company,
      platoon,
      squad
    });

    const summaryData = {
      attendanceBySection: attendanceSummaryBySection,
      students: overallStudentSummary
    };

    // ✅ ถ้าเป็นการโหลดข้อมูลแบบ AJAX (ไม่ต้อง render หน้าใหม่)
    if (ajax) return res.json({ success: true, summary: summaryData });
    

    // ✅ ถ้าเป็นการโหลดหน้าเว็บปกติ
    return res.render('pages/admin/summary_report', {
      title: 'รายงานสรุปผลรวมทั้งหมด',
      user: req.session.user,
      summary: summaryData,
      currentFilters: { year, company, platoon, squad },
      error: null
    });

  } catch (e) {
    console.error('❌ Error loading summary report:', e);

    // ✅ ถ้าเป็น AJAX → ส่ง JSON error กลับ
    if (req.query.ajax === 'true') {
      return res.json({ success: false, error: e.message });
    }

    // ✅ ถ้าเป็นการ render หน้าเว็บ → แสดง error
    return res.render('pages/admin/summary_report', {
      title: 'รายงานสรุปผลรวมทั้งหมด',
      user: req.session.user,
      summary: { attendanceBySection: [], students: [] },
      currentFilters: { year: req.query.year || 'all', company: req.query.company || 'all', platoon: req.query.platoon || 'all', squad: req.query.squad || 'all' },
      error: 'ไม่สามารถโหลดรายงานสรุปได้: ' + e.message
    });
  }
};

// --- Data Management Page ---
exports.showDataManagement = async (req, res) => {
    try {
        // 🔑 NEW: ดึงข้อมูลที่ต้องการจัดการทั้งหมด
        const allUsers = await userModel.getAllUsers(); 
        const allStudents = await studentModel.getAllStudents(); 

        return res.render('pages/admin/data_management', {
            title: 'จัดการผู้ใช้งานและข้อมูล',
            user: req.session.user,
            // 🔑 ส่งข้อมูลทั้งหมดไป View
            users: allUsers,
            students: allStudents,
            error: null,    
            success: null   
        });
    } catch (e) {
        console.error("Error showing data management:", e);
        return res.render('pages/admin/data_management', {
            title: 'จัดการผู้ใช้งานและข้อมูล',
            user: req.session.user,
            users: [], // ส่ง Array เปล่าเมื่อ Error
            students: [],
            error: 'ไม่สามารถโหลดข้อมูลได้: ' + e.message,    
            success: null   
        });
    }
};

// --- Scores Detail Page ---
exports.showScoresDetailPage = async (req, res) => {
  try {
    const deductionSummary = await scoreModel.getTotalDeductionsAllStudents();
    renderAdminView(req, res, "scores_detail", {
      title: "รายละเอียดการหักคะแนน",
      deductionSummary: deductionSummary,
    });
  } catch (error) {
    console.error("Error loading scores detail page:", error);
    req.session.error = "ไม่สามารถโหลดหน้ารายละเอียดคะแนนได้";
    res.redirect("/admin/summary");
  }
};

// --- Instructor ---
exports.showAddInstructorForm = async (req, res) => {
  try {
    const sections = await sectionModel.getAllSections();
    renderAdminView(req, res, "add_instructor_form", {
      title: "เพิ่มครูปกครอง",
      targetRole: "Instructor",
      sections: sections,
    });
  } catch (error) {
    console.error('Error showing add admin form:', error);
    req.session.error = `เกิดข้อผิดพลาดในการโหลดข้อมูล: ${error.message}`;
    res.redirect('/admin/data/management');
  }
};

exports.addInstructor = async (req, res) => {
  const { username, password, sectionId } = req.body;
  if (!username || !password || !sectionId) {
    req.session.error = "กรุณากรอกข้อมูลให้ครบถ้วน";
    return res.redirect("/admin/add-instructor");
  }

  try {
    await userModel.createNewUser({
      username,
      password,
      sectionId,
      role: "Instructor",
    });

    req.session.success = `เพิ่มครูปกครอง : ${username} สำเร็จ`;
    res.redirect("/admin/add-instructor");
  } catch (error) {
    console.error("Error adding instructor:", error);
    req.session.error = "เกิดข้อผิดพลาดในการเพิ่ม";
    res.redirect("/admin/add-instructor");
  }
};

exports.editUserPage = async (req, res) => {
  try {
    const userId = req.params.id;

    // ✅ ดึงข้อมูลผู้ที่ต้องการแก้ไข
    const editTarget = await userModel.getUserById(userId);

    if (!editTarget) {
      return res.status(404).send("ไม่พบผู้ใช้ที่ต้องการแก้ไข");
    }

    // ✅ ดึงข้อมูลชั้นปี
    const sections = await sectionModel.getAllSections();

    // ✅ render โดยแยก admin ออกจากผู้ถูกแก้ไข
    res.render('pages/admin/edit_user', {
      title: "แก้ไขข้อมูลครูปกครอง",
      user: req.session.user,   // ใช้ใน header_admin.ejs
      editTarget,               // ใช้ในฟอร์ม
      sections,
      success: null,
      error: null
    });

  } catch (err) {
    console.error("❌ Error loading editUserPage:", err);
    res.render('pages/admin/edit_user', {
      title: "แก้ไขข้อมูลครูปกครอง",
      user: req.session.user,
      editTarget: {},
      sections: [],
      error: "เกิดข้อผิดพลาดในการโหลดข้อมูล",
      success: null
    });
  }
};

exports.updateUser = async (req, res) => {
  try {
    const { User_ID, User_Name, Password, Section_ID } = req.body;

    // ✅ ดึงข้อมูลผู้ใช้เดิม
    const existingUser = await userModel.getUserById(User_ID);
    if (!existingUser) {
      req.session.error = "ไม่พบผู้ใช้ที่ต้องการแก้ไข";
      return res.redirect("/admin/data_management");
    }

    // ✅ ถ้ามีการกรอกรหัสผ่านใหม่ ให้ hash ก่อน
    let hashedPassword = existingUser.Password;
    if (Password && Password.trim() !== "") {
      const salt = await bcrypt.genSalt(10);
      hashedPassword = await bcrypt.hash(Password, salt);
    }

    // ✅ เรียก model เพื่ออัปเดต
    await userModel.updateUser({
      User_ID,
      User_Name,
      Password: hashedPassword,
      Section_ID,
    });

    req.session.success = `อัปเดตข้อมูลของ ${User_Name} สำเร็จ!`;
    res.redirect("/admin/data_management");

  } catch (err) {
    console.error("❌ Error updating user:", err);
    req.session.error = "เกิดข้อผิดพลาดในการแก้ไขข้อมูล";
    res.redirect("/admin/data_management");
  }
};

exports.deleteUser = async (req, res) => {
    const userId = req.params.userId;
    try {
        // 💡 เรียก Model Function เพื่อ Delete
        await userModel.deleteUser(userId); 
        
        res.redirect('/admin/data_management?success= ลบบัญชีผู้ใช้งานสำเร็จ');
    } catch (e) {
        console.error("Error deleting user:", e);
        res.redirect(`/admin/data_management?error=${encodeURIComponent('ไม่สามารถลบบัญชีได้: ' + e.message)}`);
    }
};

// --- Student ---
exports.showAddStudentForm = async (req, res) => {
  try {
    const sections = await sectionModel.getAllSections();
    renderAdminView(req, res, "add_student_form", {
      title: "เพิ่มรายชื่อนศท.",
      sections: sections,
    });
  } catch (error) {
    console.error("Error showing add student form:", error);
    req.session.error = `เกิดข้อผิดพลาดในการโหลดข้อมูล: ${error.message}`;
    res.redirect("/admin/data/management");
  }
};

exports.addStudent = async (req, res) => {
  try {
    const { studentId, fullName, sectionId, pin, school, company, platoon, squad } = req.body;

    // ตรวจสอบข้อมูล
    if (!studentId || !fullName || !sectionId || !pin || !school || !company || !platoon || !squad) {
      req.session.error = "กรุณากรอกข้อมูลให้ครบถ้วน";
      return res.redirect("/admin/add-student");
    }

    let photoFilename = null;
    let photoPath = null;

    // ✅ จัดการไฟล์อัปโหลด (req.file มาจาก uploadMiddleware)
    if (req.file) {
      const fileExtension = path.extname(req.file.originalname);
      photoFilename = `${studentId}${fileExtension}`;
      const newPath = path.join('public/uploads/student_photos', photoFilename);

      fs.renameSync(req.file.path, newPath);
      photoPath = `/uploads/student_photos/${photoFilename}`;
    }

    await studentModel.addNewStudent({
      studentId,
      fullName,
      sectionId: parseInt(sectionId),
      pin,
      school,
      photoPath,
      baseScore: 100,
      company,
      platoon,
      squad,
    });

    req.session.success = `เพิ่มนศท. ${fullName} (${studentId}) สำเร็จ`;
    res.redirect("/admin/add-student");

  } catch (error) {
    console.error("Error creating student:", error);

    // ถ้ามีการอัปโหลดไฟล์แล้วพัง → ลบไฟล์ออก
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlink(req.file.path, () => {});
    }

    if (error.code === "ER_DUP_ENTRY") {
      req.session.error = `ไม่สามารถเพิ่มรายชื่อได้: รหัส นศท. ${req.body.studentId} ซ้ำกันในระบบ`;
    } else {
      req.session.error = `ข้อผิดพลาดในการบันทึกรายชื่อ: ${error.message}`;
    }

    res.redirect("/admin/add-student");
  }
};

exports.editStudentPage = async (req, res) => {
  try {
    const studentId = req.params.id;
    const editStudent = await studentModel.getStudentById(studentId);

    if (!editStudent) {
      return res.status(404).send("ไม่พบนักศึกษา");
    }

    res.render('pages/admin/edit_student', {
      title: "แก้ไขข้อมูลนักศึกษา",
      user: req.session.user,   // ✅ ใช้ใน header_admin.ejs
      editStudent,              // ✅ ใช้ในฟอร์ม
      success: null,
      error: null
    });

  } catch (err) {
    console.error("❌ Error loading editStudentPage:", err);
    res.render('pages/admin/edit_student', {
      title: "แก้ไขข้อมูลนักศึกษา",
      user: req.session.user,
      editStudent: {},
      error: "เกิดข้อผิดพลาดในการโหลดข้อมูล",
      success: null
    });
  }
};

exports.updateStudent = async (req, res) => {
  try {
    const data = req.body;
    if (req.file) data.Photo = '/uploads/' + req.file.filename;
    await studentModel.updateStudent(data);
    res.redirect('/admin/data_management');
  } catch (err) {
    res.status(400).send(err.message);
  }
};

exports.deleteStudent = async (req, res) => {
    const studentId = req.params.studentId;
    try {
        await studentModel.deleteStudent(studentId); 
        
        res.redirect('/admin/data_management?success=ลบข้อมูลนศท. สำเร็จ');
    } catch (e) {
        console.error("Error deleting student:", e);
        res.redirect(`/admin/data_management?error=${encodeURIComponent('ไม่สามารถลบข้อมูลนศท. ได้: ' + e.message)}`);
    }
};

exports.exportReport = async (req, res) => {
  try {
    const reportData = await scoreModel.getOverallStudentSummary({});
    const { workbook, filename } = await excelService.createReportWorkbook(reportData);

    // ✅ รองรับชื่อไฟล์ภาษาไทยและเบราว์เซอร์เก่าทุกประเภท
    const encodedFilename = encodeURIComponent(filename);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename*=UTF-8''${encodedFilename}`
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error("❌ Error exporting report:", error);
    res.status(500).send("ไม่สามารถส่งออกไฟล์ Excel ได้");
  }
};

// --- 🧰 จัดการบัญชีที่ถูกล็อกใน Redis ---
exports.showUnlockUsers = async (req, res) => {
  try {
    // ✅ ดึงรายชื่อบัญชีที่ถูกล็อก (key เริ่มด้วย lock:)
    const keys = await global.redis.keys("lock:*");

    // แปลงชื่อ key → ชื่อผู้ใช้
    const users = keys.map(key => key.replace("lock:", ""));

    res.render("pages/admin/unloguser", {
      title: "ปลดล็อกบัญชีผู้ใช้",
      user: req.session.user,
      users: users,
      success: req.session.success,
      error: req.session.error,
    });

    req.session.success = null;
    req.session.error = null;
  } catch (error) {
    console.error("Redis error (showUnlockUsers):", error);
    res.render("pages/admin/unloguser", {
      title: "ปลดล็อกบัญชีผู้ใช้",
      user: req.session.user,
      users: [],
      error: "ไม่สามารถดึงข้อมูลบัญชีที่ถูกล็อกจาก Redis ได้",
      success: null,
    });
  }
};

// ✅ ฟังก์ชันสำหรับปลดล็อกบัญชี
exports.unlockUser = async (req, res) => {
  const username = req.params.username;
  try {
    const result = await global.redis.del(`lock:${username}`);

    if (result === 1) {
      req.session.success = `ปลดล็อกบัญชี ${username} สำเร็จ`;
    } else {
      req.session.error = `ไม่พบบัญชี ${username} หรือปลดล็อกแล้ว`;
    }

    res.redirect("/admin/unloguser");
  } catch (error) {
    console.error("Redis unlock error:", error);
    req.session.error = "เกิดข้อผิดพลาดระหว่างปลดล็อกบัญชี";
    res.redirect("/admin/unloguser");
  }
};