// controllers/instructorController.js
const attendanceModel = require('../models/attendanceModel');
const scoreModel = require('../models/scoreModel');
const studentModel = require('../models/studentModel');
const disciplineModel = require('../models/disciplineModel');
const activityModel = require('../models/activityModel');
const userModel = require('../models/userModel');
const { generateAttendancePdf } = require("../services/exportPdf");
const { generateDeductionPdf } = require("../services/exportPdf");
const fs = require("fs");
const bcrypt = require("bcryptjs");

/**
 * แสดงหน้าแดชบอร์ดของอาจารย์ (Instructor)
 * @param {object} req - Request object
 * @param {object} res - Response object
 */

// 1. แสดงหน้า Dashboard หลัก (GET /instructor/dashboard)
exports.showDashboard = async (req, res) => {
    const user = req.session.user;

    if (!user || user.role !== 'Instructor') {
        req.session.error = 'คุณไม่มีสิทธิ์เข้าถึงหน้านี้';
        return res.redirect('/');
    }
    
    // 1. ดึงค่า error และ success จาก session
    const error = req.session.error;
    const success = req.session.success;
    
    // 2. ล้าง session ทันทีหลังดึงค่ามาใช้
    req.session.error = null;
    req.session.success = null;
    
    // 3. ดึงจำนวนนักศึกษา และ รายชื่อนักศึกษาทั้งหมด
    let studentCount = 0;
    let students = []; // 🔑 NEW: ตัวแปรสำหรับเก็บรายชื่อนักศึกษาทั้งหมด
    
    try {
        if (user.sectionId) {
            // ดึงจำนวนนักศึกษา
            studentCount = await studentModel.countStudentsBySection(user.sectionId); 
            
            // 🔑 NEW: ดึงรายชื่อนักศึกษาทั้งหมด (สำหรับใช้ใน View ถ้าต้องการ Dropdown/ตรวจสอบ)
            students = await studentModel.getStudentsBySection(user.sectionId);
        }
    } catch (e) {
        console.error('Error fetching student data for dashboard:', e);
        // หากมี Error ให้แสดง Error บนหน้า Dashboard
        // ⚠️ ไม่ต้องใช้ req.session.error เพราะมีการดึง error ด้านบนไปแล้ว
        // เราสามารถกำหนดตัวแปร error ตรงๆ ได้ถ้าฟังก์ชันถูกเรียกใช้ครั้งแรก:
        // error = 'ไม่สามารถดึงข้อมูลนักศึกษาที่รับผิดชอบได้'; 
    }

    // 4. Render หน้า Dashboard พร้อมส่งตัวแปรไปให้ EJS
    res.render('pages/instructor/dashboard', { 
        title: `Dashboard ครูปกครอง`,
        user: user,
        error: error, 
        success: success,
        studentCount: studentCount,
        students: students // 🔑 NEW: ส่ง array รายชื่อนักศึกษาไปให้ View
    });
};

// 2. API: บันทึกการเช็คชื่อ/สแกนบาร์โค้ด (POST /instructor/checkin)
exports.recordCheckIn = async (req, res) => {
    const { studentId } = req.body;
    const instructorId = req.session.user.id;
    const sectionId = req.session.user.sectionId; 
    try {
        const isAuthorized = await studentModel.isStudentInSection(studentId, sectionId);
        if (!isAuthorized) {
            return res.json({ success: false, message: 'นศท. ไม่อยู่ในชั้นปีที่รับผิดชอบ' });
        }
        await attendanceModel.recordAttendance(studentId, instructorId, 'Present');
        const studentInfo = await studentModel.getStudentInfo(studentId);

        return res.json({ 
            success: true, 
            message: 'บันทึกการมาเรียนสำเร็จ', 
            student: studentInfo 
        });
    } catch (error) {
        console.error('Error recording check-in:', error);
        return res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการบันทึก' });
    }
};

// 3. API: บันทึกการหักคะแนนวินัย (POST /instructor/deduct)
exports.recordDisciplineDeduction = async (req, res) => {
    const { studentId, disciplineId } = req.body;
    const instructorId = req.session.user.id;
    const sectionId = req.session.user.sectionId;

    try {
        const isAuthorized = await studentModel.isStudentInSection(studentId, sectionId);
        if (!isAuthorized) {
            return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์' });
        }

        const discipline = await disciplineModel.getDisciplineById(disciplineId);
        if (!discipline) {
             return res.json({ success: false, message: 'ไม่พบรายการวินัยที่กำหนด' });
        }
        const deductionValue = discipline.Deduction_Value; // ค่าติดลบ เช่น -5

        await scoreModel.recordScoreDeduction(
            studentId, 
            disciplineId, 
            deductionValue, 
            instructorId
        );

        return res.json({ success: true, message: `หักคะแนน ${deductionValue} คะแนนสำเร็จ` });
    } catch (error) {
        console.error('Error recording deduction:', error);
        return res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการหักคะแนน' });
    }
};


// 7. แสดงหน้ารายชื่อนักศึกษา (GET /instructor/students)
exports.showStudentsList = async (req, res) => {
    const user = req.session.user;
    const error = req.session.error;
    req.session.error = null;

    if (!user || user.role !== 'Instructor') {
        req.session.error = 'คุณไม่มีสิทธิ์เข้าถึงหน้านี้';
        return res.redirect('/');
    }

    try {
        // ✅ ดึงค่าการกรองจาก query string
        const { year, company, platoon, squad } = req.query;

        // ✅ ดึงข้อมูลนักศึกษาตาม Section_ID (ชั้นปีที่รับผิดชอบ)
        let students = await studentModel.getStudentsBySection(user.sectionId);

        // ✅ ถ้ามีตัวกรอง ให้กรองต่อในฝั่ง Controller
        if (year || company || platoon || squad) {
            students = students.filter(s => {
                return (!year || s.Section_ID == year) &&
                       (!company || s.Company_ID == company) &&
                       (!platoon || s.Platoon_ID == platoon) &&
                       (!squad || s.Squad_ID == squad);
            });
        }

        // ✅ ป้องกัน undefined error ใน ejs
        res.render('pages/instructor/student_list', {
            title: `รายชื่อ นศท. ปี ${user.sectionId}`,
            user: user,
            students: students,
            filters: { year, company, platoon, squad }, // ส่งค่าการกรองกลับไปยังหน้า view
            error: error
        });
    } catch (e) {
        console.error('Error loading student list page:', e);
        req.session.error = "ไม่สามารถดึงรายชื่อนศท.ได้: " + e.message;
        res.redirect('/instructor/dashboard');
    }
};

// 8. แสดงหน้าบันทึกกิจกรรม (GET /instructor/record/activity) 🔑 NEW FUNCTION
exports.showActivityRecordingPage = async (req, res) => {
    const user = req.session.user;

    if (!user || user.role !== 'Instructor') {
        return res.redirect('/');
    }

    try {
        const students = await studentModel.getStudentsBySection(user.sectionId);
        
        // ส่ง activities เปล่าไป เพื่อให้ View ไม่ error (แต่ View นี้ถูกปรับให้ลบส่วนเลือกกิจกรรมแล้ว)
        res.render('pages/instructor/record_activity', {
            title: 'บันทึกชั่วโมงกิจกรรมนศท.',
            user: user,
            students: students, 
            error: null
        });
    } catch (e) {
        console.error('Error showing activity page:', e);
        res.render('pages/instructor/record_activity', { title: 'บันทึกชั่วโมงกิจกรรมนศท.', user: user, students: [], activities: [], error: 'ไม่สามารถดึงข้อมูลได้' });
    }
};

// 9. API: ดึงข้อมูลนักศึกษาสำหรับแสดงบัตร (GET /instructor/api/student/:studentId) 🔑 NEW FUNCTION
exports.getStudentCardInfo = async (req, res) => {
    const { studentId } = req.params;

    try {
        const studentInfo = await studentModel.getStudentInfo(studentId);

        if (!studentInfo) {
            return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลนศท. :(' });
        }
        
        // 🔑 คืนค่าข้อมูลที่สะอาด (ไม่มีรหัสผ่าน/คะแนนตั้งต้นหากต้องการซ่อน)
        const displayInfo = {
            studentId: studentInfo.studentId,
            fullName: studentInfo.fullName,
            sectionId: studentInfo.sectionId,
            institutionName: studentInfo.institutionName,
            photoPath: studentInfo.photoPath 
        };

        return res.json({ success: true, student: displayInfo });

    } catch (error) {
        console.error('Error fetching student card info:', error);
        return res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการดึงข้อมูล' });
    }
};

// 10. แสดงหน้าประวัติการเช็คชื่อ (GET /instructor/history/attendance) 🔑 NEW FUNCTION
exports.showAttendanceHistory = async (req, res) => {
    const user = req.session.user;
    
    if (!user || user.role !== 'Instructor') {
        req.session.error = 'คุณไม่มีสิทธิ์เข้าถึงหน้านี้';
        return res.redirect('/');
    }

    try {
        // 🔑 เรียกใช้ Model เพื่อดึงประวัติการเช็คชื่อ
        const history = await attendanceModel.getAttendanceHistoryBySection(user.sectionId);

        res.render('pages/instructor/attendance_history', {
            title: `ประวัติการเช็คชื่อ นศท. ปี ${user.sectionId}`,
            user: user,
            history: history, // 🔑 ส่งข้อมูลประวัติไปให้ View
            error: req.session.error,
            success: req.session.success
        });
        req.session.error = null;
        req.session.success = null;

    } catch (e) {
        console.error('Error loading attendance history:', e);
        req.session.error = "ไม่สามารถดึงประวัติการเช็คชื่อได้: " + e.message;
        res.redirect('/instructor/dashboard');
    }
};

// 11. API สำหรับดึงรายการวินัย (GET /instructor/api/disciplines)
exports.getDisciplineList = async (req, res) => {
    const user = req.session.user;
    if (!user || user.role !== 'Instructor') {
        return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์' });
    }

    try {
        const disciplines = await disciplineModel.getAllDisciplines();
        return res.json({ success: true, disciplines: disciplines });
    } catch (e) {
        console.error('API Error fetching disciplines:', e);
        return res.status(500).json({ success: false, message: 'ไม่สามารถดึงรายการวินัยได้' });
    }
};

// 12. API สำหรับบันทึกการหักคะแนน (POST /instructor/deduct/score)
exports.recordDeduction = async (req, res) => {
    const user = req.session.user;
    // 🔑 FIX: เปลี่ยนจาก disciplineId เป็น disciplineIds (Array)
    const { studentId, disciplineIds } = req.body; 
    
    if (!user || user.role !== 'Instructor') {
        return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์' });
    }

    const instructorId = user.sectionId; // หรือ user.User_ID (ตามที่คุณกำหนดให้เป็นผู้บันทึก)
    if (!instructorId) {
        console.error("Session Error: user.sectionId is missing or null for deduction.");
        return res.status(401).json({ success: false, message: 'ไม่พบ ID ผู้บันทึก (โปรด Login ใหม่)' });
    }

    // 🔑 NEW: ตรวจสอบว่าเป็น Array และมีรายการถูกเลือก
    if (!Array.isArray(disciplineIds) || disciplineIds.length === 0) {
        return res.status(400).json({ success: false, message: 'ต้องมีรายการวินัยอย่างน้อย 1 รายการ' });
    }

    try {
        // 🔑 NEW: ดึงข้อมูลคะแนนทั้งหมดในครั้งเดียว
        // เราจะเรียก Model function ใหม่ที่รับ Array ของ ID
        const disciplineDetails = await scoreModel.getDeductionValuesByIds(disciplineIds); 
        
        if (!disciplineDetails || disciplineDetails.length !== disciplineIds.length) {
             console.error(`Deduction Failed: บางรายการวินัย ID: ${disciplineIds} ไม่พบในระบบ.`);
             return res.status(404).json({ success: false, message: 'มีบางรายการวินัยที่ไม่ถูกต้อง' });
        }
        
        // 🔑 NEW: บันทึกการหักคะแนนลงในตาราง 'scores' แบบ Bulk Insert
        await scoreModel.bulkRecordDeduction(studentId, instructorId, disciplineDetails); 

        return res.json({ success: true, message: 'บันทึกการหักคะแนนหลายรายการสำเร็จ' });

    } catch (e) {
        console.error('Error recording bulk deduction:', e);
        return res.status(500).json({ success: false, message: 'ไม่สามารถบันทึกการหักคะแนนได้: ' + e.message });
    }
};

// 13. แสดงประวัติการหักคะแนน
exports.showDeductionHistory = async (req, res) => {
    const user = req.session.user;

    if (!user || user.role !== 'Instructor') {
        req.session.error = 'คุณไม่มีสิทธิ์เข้าถึงหน้านี้';
        return res.redirect('/');
    }

    try {
        const deductionHistory = await scoreModel.getDeductionHistoryBySection(user.sectionId);
        
        res.render('pages/instructor/deduction_history', {
            title: `ประวัติการหักคะแนน นศท. ปี ${user.sectionId}`,
            user: user,
            history: deductionHistory, // ส่งข้อมูลประวัติ
            error: null,
            success: null
        });
    } catch (e) {
        console.error('Error showing deduction history:', e);
        req.session.error = 'ไม่สามารถดึงประวัติการหักคะแนนได้';
        res.redirect('/instructor/dashboard');
    }
};

// API สำหรับบันทึกสถานะการเข้าเรียนด้วยตนเอง (เช็คลา)
exports.manualAttendanceUpdate = async (req, res) => {
    const user = req.session.user;
    const { studentId, status } = req.body; // status จะเป็น 'Leave' หรือ 'Absent'
    const instructorId = req.session.user.id;
    
    if (!user || user.role !== 'Instructor') {
        return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์' });
    }

    if (!instructorId) {
        console.error("CRITICAL SESSION ERROR: Recorder ID is missing for manual attendance.");
        console.error("Session User Object:", user);
        return res.status(401).json({ success: false, message: 'ไม่พบ ID ผู้บันทึก (โปรด Login ใหม่)' });
    }

    try {
        await attendanceModel.updateManualAttendance(studentId, user.sectionId, status); 
        return res.json({ success: true, message: `บันทึกสถานะเป็น "${status}" สำหรับ ${studentId} สำเร็จ` });
    } catch (e) {
        console.error('Error updating manual attendance:', e);
        return res.status(500).json({ success: false, message: 'บันทึกสถานะล้มเหลว' });
    }
};

// API สำหรับบันทึกกิจกรรม
exports.recordActivity = async (req, res) => {
    const user = req.session.user;
    const { studentId, activityHours } = req.body; 
    const instructorId = (user && (user.User_ID || user.userId || user.id)) || null;

    if (!user || user.role !== 'Instructor' || !instructorId) {
        return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์/ไม่พบ ID ผู้บันทึก' });
    }

    if (!studentId) {
        return res.status(400).json({ success: false, message: 'กรุณาระบุรหัสนศท.' });
    }

    // แปลงและตรวจสอบชั่วโมงกิจกรรม
    const hours = parseFloat(activityHours);
    if (isNaN(hours) || hours <= 0) {
         return res.status(400).json({ success: false, message: 'จำนวนชั่วโมงไม่ถูกต้อง' });
    }

    try {
        await activityModel.recordActivity(studentId, hours, instructorId);
        return res.json({ success: true, message: `✅ บันทึกกิจกรรม (${hours} ชม.) สำหรับ ${studentId} สำเร็จ` });
    } catch (e) {
        // 🚨 ถ้าเกิด Error ใน Model/DB จะตอบกลับเป็น JSON 500
        console.error('CRITICAL RECORD ACTIVITY ERROR:', e); 
        return res.status(500).json({ success: false, message: 'บันทึกกิจกรรมล้มเหลว (เกิดข้อผิดพลาดในเซิร์ฟเวอร์)' });
    }
};

// ✅ แสดงหน้าเปลี่ยนรหัสผ่าน
exports.showChangePasswordPage = (req, res) => {
  if (!req.session.user) return res.redirect("/login");

  res.render("pages/instructor/change_password", {
    title: "เปลี่ยนรหัสผ่าน",
    user: req.session.user,
    error: null,
    success: null,
  });
};

// ✅ เปลี่ยนรหัสผ่าน (POST)
exports.changePassword = async (req, res) => {
  const { oldPassword, newPassword, confirmPassword } = req.body;
  const user = req.session.user;

  if (!user) return res.redirect("/login");

  try {
    const foundUser = await userModel.getUserById(user.id);

    if (!foundUser) {
      return res.render("pages/instructor/change_password", {
        title: "เปลี่ยนรหัสผ่าน",
        user,
        error: "❌ ไม่พบบัญชีผู้ใช้",
        success: null,
      });
    }

    const isMatch = await bcrypt.compare(oldPassword, foundUser.Password);
    if (!isMatch) {
      return res.render("pages/instructor/change_password", {
        title: "เปลี่ยนรหัสผ่าน",
        user,
        error: "❌ รหัสผ่านเดิมไม่ถูกต้อง",
        success: null,
      });
    }

    if (newPassword !== confirmPassword) {
      return res.render("pages/instructor/change_password", {
        title: "เปลี่ยนรหัสผ่าน",
        user,
        error: "❌ รหัสผ่านใหม่ไม่ตรงกัน",
        success: null,
      });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await userModel.updatePassword(user.id, newHash);

    res.render("pages/instructor/change_password", {
      title: "เปลี่ยนรหัสผ่าน",
      user,
      error: null,
      success: "✅ เปลี่ยนรหัสผ่านสำเร็จ!",
    });
  } catch (err) {
    console.error("Error changing password:", err);
    res.render("pages/instructor/change_password", {
      title: "เปลี่ยนรหัสผ่าน",
      user,
      error: "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง",
      success: null,
    });
  }
};

// ✅ ฟังก์ชันใหม่: ดาวน์โหลดรายงานประวัติการเช็คชื่อ (PDF)
exports.exportAttendancePdf = async (req, res) => {
  try {
    const user = req.session.user;

    // 🔐 ตรวจสิทธิ์
    if (!user || user.role !== "Instructor") {
      return res.status(403).send("Unauthorized");
    }

    // 🔍 Log ดูว่าใน session มี field อะไรบ้าง
    console.log("📘 SESSION USER:", user);

    // 🧩 ตรวจว่าชื่ออาจารย์อยู่ใน key ไหน แล้วเลือกอัตโนมัติ
    const instructorName =
      user.fullName ||
      user.User_Name ||
      user.username ||
      user.name ||
      user.displayName ||
      "ไม่ระบุชื่อ";

    // 📅 ดึงข้อมูลประวัติการเช็คชื่อทั้งหมดของ section
    const history = await attendanceModel.getAttendanceHistoryBySection(user.sectionId);
    if (!history || history.length === 0) {
      return res.status(404).send("ไม่พบข้อมูลสำหรับสร้างรายงาน");
    }

    // 🧾 สร้างไฟล์ PDF ด้วยฟังก์ชันใน services/exportPdf.js
    const filePath = await generateAttendancePdf(history, instructorName, user.sectionId);

    console.log(`✅ PDF สร้างสำเร็จโดย: ${instructorName}`);
    console.log(`📄 Path: ${filePath}`);

    // 💾 ส่งไฟล์ให้ดาวน์โหลด
    res.download(filePath, (err) => {
      if (err) {
        console.error("❌ Download error:", err);
      } else {
        console.log("📥 PDF ส่งให้ผู้ใช้แล้ว");
        // fs.unlinkSync(filePath); // ← เปิดถ้าอยากลบไฟล์หลังโหลดเสร็จ
      }
    });
  } catch (err) {
    console.error("🚨 Error exporting PDF:", err);
    res.status(500).send("ไม่สามารถสร้างรายงาน PDF ได้");
  }
};

exports.exportDeductionPdf = async (req, res) => {
  try {
    const user = req.session.user;
    if (!user || user.role !== "Instructor") return res.status(403).send("Unauthorized");

    const { platoon, squad } = req.query;
    const history = await scoreModel.getDeductionHistoryBySection(user.sectionId);

    // 🔹 กรองข้อมูลก่อนส่งออก
    const filtered = history.filter((h) =>
      (!platoon || platoon === "all" || h.Platoon_ID == platoon) &&
      (!squad || squad === "all" || h.Squad_ID == squad)
    );

    if (filtered.length === 0)
      return res.status(404).send("ไม่พบข้อมูลสำหรับสร้างรายงาน");

    const filePath = await generateDeductionPdf(filtered, user.fullName || user.username, user.sectionId, { platoon, squad });

    res.download(filePath, (err) => {
      if (err) console.error("❌ Download error:", err);
      // fs.unlinkSync(filePath); // ลบหลังโหลดเสร็จ ถ้าต้องการ
    });
  } catch (err) {
    console.error("Error exporting deduction PDF:", err);
    res.status(500).send("ไม่สามารถสร้างรายงาน PDF ได้");
  }
};