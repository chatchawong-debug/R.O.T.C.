// models/studentModel.js
const db = global.db;
const bcrypt = require('bcryptjs');
const path = require('path');
// 🔑 IMPORT MODEL อื่นๆ สำหรับการรวมรายงาน
const attendanceModel = require('./attendanceModel'); 
const scoreModel = require('./scoreModel'); 

// --- ตรวจสอบ Login ของนักศึกษา ---
exports.verifyStudentLogin = async (studentId, password) => {
    try {
        const studentQuery = `
            SELECT Student_ID, Student_Name, Section_ID, Password_PIN
            FROM students 
            WHERE Student_ID = ?
        `;
        const [rows] = await db.query(studentQuery, [studentId]);
        const student = rows[0];

        if (!student) {
            return { success: false, message: 'รหัสผ่านไม่ถูกต้อง' };
        }
        
        // เปรียบเทียบรหัสผ่านที่ป้อนกับใน DB (ต้องมั่นใจว่า Password_PIN เก็บค่า Hash)
        const passwordHash = student.Password_PIN ? String(student.Password_PIN) : '';
        const isPasswordValid = await bcrypt.compare(password, passwordHash); 
        
        if (!isPasswordValid) {
            return { success: false, message: 'รหัสผ่านไม่ถูกต้อง' };
        }
        
        // Login สำเร็จ
        return {
            success: true,
            user: {
                id: student.Student_ID,
                role: 'Student', 
                sectionId: student.Section_ID,
                studentId: student.Student_ID,
                fullName: student.Student_Name 
            }
        };
    } catch (error) {
        console.error('Error verifying student login:', error);
        return { success: false, message: 'เกิดข้อผิดพลาดในการตรวจสอบสิทธิ์ กรุณาลองใหม่' };
    }
};

// --- แก้ไข addNewStudent (สำหรับ Admin) ---
exports.addNewStudent = async ({ studentId, fullName, sectionId, pin, school, photoPath, baseScore ,company, platoon, squad}) => {
    try {
        // Hash PIN/Password 
        const salt = await bcrypt.genSalt(10);
        const pinHash = await bcrypt.hash(pin, salt);
        
        // 2. Query เพื่อบันทึกข้อมูล
        const query = `
            INSERT INTO students 
                (Student_ID, Student_Name, Section_ID, Base_Score, Photo, School, Password_PIN, Company_ID, Platoon_ID, Squad_ID)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        const [result] = await db.query(query, [
            studentId, 
            fullName, 
            sectionId, 
            baseScore, 
            photoPath, 
            school, 
            pinHash, // 🔑 บันทึกค่า Hash ที่แก้ไขปัญหาเป็น 0 แล้ว
            company,
            platoon,
            squad,
        ]);
        
        return result;
    } catch (error) {
        console.error("Error inserting new student:", error);
        throw error;
    }
};

// --- ปรับ getStudentInfo (ให้คืนค่า Student_Name เป็น fullName) ---
exports.getStudentInfo = async (studentId) => {
    try {
        const query = `
            SELECT Student_ID, Student_Name, Section_ID, Base_Score, School, Photo 
            FROM students 
            WHERE Student_ID = ?
        `;
        const [rows] = await db.query(query, [studentId]);

        if (rows.length === 0) {
            return null;
        }
        return {
            studentId: rows[0].Student_ID,
            fullName: rows[0].Student_Name, 
            sectionId: rows[0].Section_ID,
            baseScore: rows[0].Base_Score,
            institutionName: rows[0].School,
            photoPath : rows[0].Photo
        };
    } catch (error) {
        console.error("Error checking student section:", error);
        throw error;
    }
};

// --- ดึงรายชื่อ นศท. พร้อมสถานะการเข้าเรียน (ใช้จัดการ ลา/ขาด) ---
exports.getStudentsBySectionWithTodayStatus = async (sectionId) => {
    try {
        const today = new Date().toISOString().split("T")[0];
        const query = `
            SELECT 
                s.Student_ID, 
                s.Student_Name AS full_name,
                s.Section_ID,
                a.Status AS today_status,
                a.Time AS check_time
            FROM students s
            LEFT JOIN attendace a 
                ON s.Student_ID = a.Student_ID 
                AND a.Date = ?
            WHERE s.Section_ID = ?
            ORDER BY s.Student_Name
        `;
        const [rows] = await db.query(query, [today, sectionId]);
        return rows;
    } catch (error) {
        console.error("Error fetching students by section with status:", error);
        throw error;
    }
};

// --- รวมรายงานสำหรับ Admin (Logic) ---
exports.combineReports = (attendanceSummary, scoreAndActivitySummary) => {
    // ... (Logic การรวมรายงาน)
    const scoreMap = scoreAndActivitySummary.reduce((map, item) => {
        map[item.Student_ID] = item;
        return map;
    }, {});

    return attendanceSummary.map((attItem) => {
        const scoreItem = scoreMap[attItem.Student_ID] || {
            total_deduction: 0,
            activity_count: 0,
        };
        const finalScore = (attItem.Base_Score || 100) + scoreItem.total_deduction;

        return {
            ...attItem,
            ...scoreItem,
            final_score: finalScore,
        };
    });
};

// --- ฟังก์ชันนี้จะเรียกใช้ข้อมูลสรุปจากหลาย Model (Attendance, Score) มาคำนวณและรวมกัน ---
exports.getFullCombinedReport = async () => {
    try {
        // 🔑 A. ดึงข้อมูลสรุปการเข้าเรียน (เรียกใช้ attendanceModel ที่ import มา)
        const attendanceSummary = await attendanceModel.getAttendanceSummaryAllSections(); 
        
        // 🔑 B. ดึงข้อมูลสรุปคะแนน (เรียกใช้ scoreModel ที่ import มา)
        const scoreSummary = await scoreModel.getTotalDeductionsAllStudents();
        
        // C. รวมข้อมูล (Logic เดิม)
        const combined = attendanceSummary.map(att => {
            const score = scoreSummary.find(s => s.student_id === att.student_id) || {};
            
            // คำนวณคะแนนรวมและสถานะการเข้าเรียน
            const finalScore = att.base_score + (score.total_deduction_score || 0); 

            return {
                studentId: att.student_id,
                fullName: att.full_name,
                sectionId: att.section_id,
                baseScore: att.base_score,
                finalScore: finalScore,
                // สถานะการเข้าเรียน
                presentCount: att.present_count,
                absentCount: att.absent_count,
                leaveCount: att.leave_count,
                // คะแนน
                totalDeduction: score.total_deduction_score || 0,
                activityCount: score.activity_count || 0
            };
        });

        return combined;
    } catch (error) {
        console.error("Error in getFullCombinedReport:", error);
        throw error;
    }
};

// --- ตรวจสอบว่านักศึกษาอยู่ใน Section ที่กำหนดหรือไม่ ---
exports.isStudentInSection = async (studentId, sectionId) => {
    try {
        const query = `
            SELECT Student_ID
            FROM students
            WHERE Student_ID = ? AND Section_ID = ?
        `;
        const [rows] = await db.query(query, [studentId, sectionId]);
        
        // คืนค่า true หากพบนักศึกษา (แถว > 0)
        return rows.length > 0;
    } catch (error) {
        console.error("Error checking student section authorization:", error);
        // หากมี Error ใน DB ควรโยน Error เพื่อให้ Controller จัดการ
        throw error; 
    }
};

// --- ดึงจำนวนนักศึกษาทั้งหมดตาม Section_ID ---
exports.countStudentsBySection = async (sectionId) => {
    try {
        const query = `
            SELECT COUNT(Student_ID) AS total_students
            FROM students 
            WHERE Section_ID = ?
        `;
        const [rows] = await db.query(query, [sectionId]);
        // คืนค่าจำนวนนักศึกษา (เป็นตัวเลข)
        return rows[0].total_students; 
    } catch (error) {
        console.error("Error counting students by section:", error);
        throw error;
    }
};

// --- ดึงรายชื่อนักศึกษาทั้งหมดตาม Section_ID ---
exports.getStudentsBySection = async (sectionId) => {
    try {
        const today = new Date().toISOString().split('T')[0];
        const query = `
            SELECT 
                s.Student_ID,
                s.Student_Name AS fullName,
                s.School,
                s.Photo,
                s.Section_ID,
                s.Platoon_ID,
                s.Squad_ID,
                
                CASE 
                    WHEN att.Status = 'Present' THEN 'มา'
                    WHEN att.Status = 'Absent' THEN 'ขาด'
                    WHEN att.Status = 'Leave' THEN 'ลา'
                    ELSE 'ขาด'  -- ค่าเริ่มต้นเมื่อไม่มี Record
                END AS todayStatus
                 
            FROM students s
            LEFT JOIN attendace att
                ON s.Student_ID = att.Student_ID 
                AND att.Date = ? 
            WHERE s.Section_ID = ?
            ORDER BY s.Student_ID
        `;
        const [rows] = await db.query(query, [today, sectionId]);
        return rows;
    } catch (error) {
        console.error("Error fetching students by section:", error);
        throw error;
    }
};

exports.getAllStudents = async () => {
    try {
        const query = `
            SELECT 
                stu.Student_ID,
                stu.Student_Name,
                stu.School,
                stu.Photo,
                stu.Company_ID,
                stu.Platoon_ID,
                stu.Squad_ID,
                sec.Section_Name
            FROM students stu
            LEFT JOIN sections sec ON stu.Section_ID = sec.Section_ID
            ORDER BY sec.Section_Name, stu.Student_ID;
        `;
        const [rows] = await db.query(query);
        return rows;
    } catch (error) {
        console.error("Error fetching all students:", error);
        throw error;
    }
};

exports.updateStudent = async (data) => {
  const [oldRows] = await db.query("SELECT * FROM students WHERE Student_ID = ?", [data.Student_ID]);
  if (oldRows.length === 0) throw new Error("ไม่พบนักศึกษาที่ต้องการแก้ไข");

  const old = oldRows[0];
  const photo = data.Photo || old.Photo;

  // ✅ ถ้ามีการกรอกรหัสผ่านใหม่ ให้ hash ก่อนบันทึก
  let newPassword = old.Password_PIN;
  if (data.Password_PIN && data.Password_PIN.trim() !== "") {
    const salt = await bcrypt.genSalt(10);
    newPassword = await bcrypt.hash(data.Password_PIN, salt);
  }

  const sql = `
    UPDATE students SET
      Student_Name = ?, Section_ID = ?, School = ?, Password_PIN = ?,
      Company_ID = ?, Platoon_ID = ?, Squad_ID = ?, Photo = ?
    WHERE Student_ID = ?
  `;

  await db.query(sql, [
    data.Student_Name || old.Student_Name,
    data.Section_ID || old.Section_ID,
    data.School || old.School,
    newPassword, // ✅ ใช้ hash แล้ว
    data.Company_ID || old.Company_ID,
    data.Platoon_ID || old.Platoon_ID,
    data.Squad_ID || old.Squad_ID,
    photo,
    data.Student_ID
  ]);

  return { message: "อัปเดตข้อมูลนักศึกษาเรียบร้อย" };
};

exports.deleteStudent = async (studentId) => {
    try {
        // ⚠️ การลบจะต้องเรียงลำดับจากตารางที่มี Foreign Key ก่อน
        
        // 1. ลบข้อมูลคะแนน (scores)
        await db.query(`DELETE FROM scores WHERE Student_ID = ?`, [studentId]);
        
        // 2. ลบข้อมูลกิจกรรม (activity_count)
        await db.query(`DELETE FROM activity_count WHERE Student_ID = ?`, [studentId]);

        // 3. ลบข้อมูลการเข้าเรียน (attendance_record)
        await db.query(`DELETE FROM attendace WHERE Student_ID = ?`, [studentId]);
        
        // 4. ลบข้อมูลนักศึกษาจากตารางหลัก (students) เป็นลำดับสุดท้าย
        const [result] = await db.query(`DELETE FROM students WHERE Student_ID = ?`, [studentId]);
        
        if (result.affectedRows === 0) {
            throw new Error(`Student ID ${studentId} ไม่พบในระบบ`);
        }

        return result;
    } catch (error) {
        console.error("Error deleting student (cascade failed):", error);
        throw error;
    }
};

exports.getStudentsMissingAttendanceForDate = async (dateStr) => {
    // dateStr คือ วันที่ในรูปแบบ 'YYYY-MM-DD'
    try {
        const query = `
            SELECT 
                stu.Student_ID,
                stu.Section_ID
            FROM students stu
            LEFT JOIN attendace a
                ON stu.Student_ID = a.Student_ID 
                AND DATE(a.Date) = ?
            WHERE a.Student_ID IS NULL;
        `;
        const [rows] = await db.query(query, [dateStr]);
        return rows;
    } catch (error) {
        console.error("Error fetching students missing attendance:", error);
        throw error;
    }
};

exports.getStudentCardData = async (studentId) => {
    try {
        const query = `
            SELECT 
                stu.Student_ID,
                stu.Student_Name,
                stu.School,
                stu.Photo,
                stu.Company_ID,
                stu.Platoon_ID,
                stu.Squad_ID,
                sec.Section_Name
            FROM students stu
            LEFT JOIN sections sec ON stu.Section_ID = sec.Section_ID
            WHERE stu.Student_ID = ? 
        `;
        const [rows] = await db.query(query, [studentId]);
        return rows[0]; // คืนค่า object ของนักศึกษาคนแรก (คนเดียว)
    } catch (error) {
        console.error("Error fetching student card data:", studentId, error);
        throw error;
    }
};

// ✅ ดึงข้อมูลนศท.ตามรหัส
exports.getStudentById = async (studentId) => {
  const [rows] = await db.query("SELECT * FROM students WHERE Student_ID = ?", [studentId]);
  return rows[0];
};

// ✅ อัปเดตรหัสผ่านใหม่ (hash แล้ว)
exports.updatePassword = async (studentId, hashedPassword) => {
  await db.query("UPDATE students SET Password_PIN = ? WHERE Student_ID = ?", 
    [hashedPassword,studentId,]);
};