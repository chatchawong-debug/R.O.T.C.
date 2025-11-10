// models/scoreModel.js

const db = global.db;

// 🔑 NEW: 1. ดึงค่าคะแนนของหลายรายการวินัย
exports.getDeductionValuesByIds = async (disciplineIds) => {
    if (!Array.isArray(disciplineIds) || disciplineIds.length === 0) {
        // หากไม่มี ID ให้คืนค่า Array ว่าง แทนที่จะดำเนินการต่อ
        return []; 
    }

    try {
        // ใช้ IN clause ใน SQL เพื่อค้นหาหลาย ID
        const placeholders = disciplineIds.map(() => '?').join(',');
        const query = `
            SELECT Discipline_ID, Deduction_Value AS Score_Value
            FROM discipline_activities
            WHERE Discipline_ID IN (${placeholders})
        `;
        const [rows] = await db.query(query, disciplineIds); 
        
        return rows; // คืนค่าเป็น Array ของ Object
    } catch (error) {
        console.error("Error fetching deduction values by IDs:", error);
        throw error;
    }
};

// 🔑 NEW: 2. บันทึกการหักคะแนนวินัยหลายรายการพร้อมกัน (Bulk Insert)
exports.bulkRecordDeduction = async (studentId, instructorId, disciplineDetails) => {
    if (!disciplineDetails || disciplineDetails.length === 0) return;
    
    // สร้าง Array of Arrays สำหรับ Bulk Insert:
    // [ [Student_ID, Recorder_Name, Discipline_ID, Score_Value, NOW()], [...] ]
    const records = disciplineDetails.map(d => [
        studentId, 
        instructorId, // Recorder_Name (ตามการตั้งชื่อใน DB)
        d.Discipline_ID, 
        d.Score_Value
    ]);

    try {
        // 💡 ใช้ NOW() ใน SQL หรือส่ง Record_Time เข้าไป (เลือกใช้ NOW() จะง่ายกว่า)
        const bulkQuery = `
            INSERT INTO scores 
                (Student_ID, Recorder_Name, Discipline_ID, Score_Value, Record_Time)
            VALUES ? 
        `;

        const correctedRecords = disciplineDetails.map(d => [
            studentId, 
            instructorId, 
            d.Discipline_ID, 
            d.Score_Value,
            new Date() // ส่ง Javascript Date Object เข้าไปเพื่อให้ Library แปลงเป็น SQL DateTime
        ]);
        
        const finalQuery = `
            INSERT INTO scores 
                (Student_ID, Recorder_Name, Discipline_ID, Score_Value, Record_Time)
            VALUES ? 
        `;

        const [result] = await db.query(finalQuery, [correctedRecords]); 
        
        return result;
    } catch (error) {
        console.error("Error recording bulk deduction in scores:", error);
        throw error;
    }
};

// 2. ดึงประวัติการหักคะแนนโดยละเอียด
exports.getDeductionHistoryBySection = async (sectionId) => {
  try {
    const query = `
            SELECT 
                scr.Score_Entry_ID,
                scr.Student_ID,
                s.Student_Name AS fullName,
                scr.Record_Time AS Deduction_Time,
                da.Name AS Discipline_Name,
                scr.Score_Value AS Deduction_Value,
                s.Platoon_ID,
                s.Squad_ID,
                u.User_Name AS Recorder_Name
                
            FROM scores scr
            JOIN students s ON scr.Student_ID = s.Student_ID
            JOIN discipline_activities da ON scr.Discipline_ID = da.Discipline_ID 
            LEFT JOIN users u ON scr.Recorder_Name = u.User_ID /* 🔑 JOIN ยังคงใช้ ID */
            WHERE s.Section_ID = ?
            ORDER BY scr.Record_Time DESC
        `;
    const [rows] = await db.query(query, [sectionId]);
    
    return rows;
  } catch (error) {
    console.error("Error fetching deduction history by section:", error);
    throw error;
  }
};

// --- ดึงค่าคะแนนที่ต้องหักจาก Discipline_ID ---
exports.getDeductionValueById = async (disciplineId) => {
    try {
        const query = `
            SELECT Deduction_Value 
            FROM discipline_activities 
            WHERE Discipline_ID = ?
        `;
        const [rows] = await db.query(query, [disciplineId]);
        
        if (rows.length > 0) {
            return rows[0].Deduction_Value;
        }
        return null;
    } catch (error) {
        console.error("Error fetching deduction value:", error);
        throw error;
    }
};

// 6. ดึงข้อมูลสรุปการหักคะแนนทุกคน
exports.getTotalDeductionsAllStudents = async () => {
  try {
    const query = `
            SELECT 
                s.Student_ID AS student_id, 
                s.Student_Name AS full_name,
                s.Section_ID AS section_id,
                s.Base_Score AS base_score,
                COALESCE(SUM(sc.Score_Value), 0) AS total_deduction_score,
                (s.Base_Score + COALESCE(SUM(sc.Score_Value), 0)) AS final_score
            FROM students s
            LEFT JOIN scores sc ON s.Student_ID = sc.Student_ID
            GROUP BY s.Student_ID, s.Student_Name, s.Section_ID, s.Base_Score
            ORDER BY final_score DESC
        `;
    const [rows] = await db.query(query);
    return rows;
  } catch (error) {
    console.error("Error fetching total deductions:", error);
    throw error;
  }
};

exports.getDeductionHistory = async (studentId) => {
  try {
    const query = `
      SELECT 
          s.Score_Entry_ID,
          s.Record_Time,
          s.Score_Value,
          d.Name,
          u.User_Name AS Recorder_Name
      FROM scores s
      LEFT JOIN discipline_activities d 
          ON s.Discipline_ID = d.Discipline_ID
      LEFT JOIN users u 
          ON s.Recorder_Name = u.User_ID
      WHERE s.Student_ID = ?
      ORDER BY s.Record_Time DESC
    `;
    const [rows] = await db.query(query, [studentId]);
    return rows;
  } catch (error) {
    console.error("Error fetching deduction history for student:", studentId, error);
    throw error;
  }
};

//นับจำนวนกิจกรรมที่นักศึกษาเข้าร่วมทั้งหมด
exports.getActivityCount = async (studentId) => {
    try {
        const query = `
            SELECT 
                COUNT(Activity_ID) AS Total_Activity_Count,
                COALESCE(SUM(Activity_Hours), 0) AS Total_Activity_Hours
            FROM activity_count
            WHERE Student_ID = ?
        `;
        const [rows] = await db.query(query, [studentId]);
        
        // คืนค่า Object ที่มีผลรวม
        return rows[0]; 
    } catch (error) {
        console.error("Error fetching total activity count and hours for student:", studentId, error);
        throw error;
    }
};

exports.getOverallStudentSummary = async (filters = {}) => {
  const { year = 'all', platoon = 'all', squad = 'all' } = filters;

  try {
    // ✅ สร้าง where clause แบบไดนามิก
    let whereClause = 'WHERE 1=1';
    if (year !== 'all') whereClause += ` AND stu.Section_ID = ${db.escape(year)}`;
    if (platoon !== 'all') whereClause += ` AND stu.Platoon_ID = ${db.escape(platoon)}`;
    if (squad !== 'all') whereClause += ` AND stu.Squad_ID = ${db.escape(squad)}`;

    const query = `
      SELECT
          stu.Student_ID,
          stu.Student_Name,
          sec.Section_Name,
          stu.Platoon_ID,
          stu.Squad_ID,
          user.User_Name AS Homeroom_Teacher_Name,
          
          -- 1. การเข้าเรียน
          COALESCE(att_sum.Total_Present, 0) AS Total_Present,
          COALESCE(att_sum.Total_Late_Leave, 0) AS Total_Late_Leave,
          COALESCE(att_sum.Total_Absent, 0) AS Total_Absent,
          
          -- 2. กิจกรรม
          COALESCE(act_sum.Total_Activity_Count, 0) AS Total_Activity_Count,
          COALESCE(act_sum.Total_Activity_Hours, 0) AS Total_Activity_Hours,
          
          -- 3. คะแนน
          COALESCE(score_sum.Total_Deducted_Score, 0) AS Total_Deducted_Score,
          (100 - COALESCE(score_sum.Total_Deducted_Score, 0)) AS Total_Net_Score

      FROM students stu
          
      -- A. สรุปการเข้าเรียน
      LEFT JOIN (
          SELECT 
              Student_ID, 
              SUM(CASE WHEN Status = 'Present' THEN 1 ELSE 0 END) AS Total_Present,
              SUM(CASE WHEN Status IN ('Late', 'Leave') THEN 1 ELSE 0 END) AS Total_Late_Leave,
              SUM(CASE WHEN Status = 'Absent' THEN 1 ELSE 0 END) AS Total_Absent
          FROM attendace  
          GROUP BY Student_ID
      ) AS att_sum ON stu.Student_ID = att_sum.Student_ID

      -- B. สรุปกิจกรรม
      LEFT JOIN (
          SELECT 
              ac.Student_ID, 
              COUNT(ac.Activity_ID) AS Total_Activity_Count,
              SUM(ac.Activity_Hours) AS Total_Activity_Hours
          FROM activity_count ac 
          GROUP BY ac.Student_ID
      ) AS act_sum ON stu.Student_ID = act_sum.Student_ID
          
      -- C. สรุปคะแนน
      LEFT JOIN (
          SELECT 
              Student_ID, 
              SUM(Score_Value) AS Total_Deducted_Score
          FROM scores 
          GROUP BY Student_ID
      ) AS score_sum ON stu.Student_ID = score_sum.Student_ID
          
      -- D. ความสัมพันธ์ของหมวด/หมู่
      LEFT JOIN sections sec ON stu.Section_ID = sec.Section_ID
      LEFT JOIN users user 
        ON sec.Section_ID = user.Section_ID 
       AND user.Role = 'Instructor'
          
      ${whereClause}

      GROUP BY 
          stu.Student_ID, 
          stu.Student_Name, 
          sec.Section_Name,
          stu.Platoon_ID,
          stu.Squad_ID,
          user.User_Name
      ORDER BY sec.Section_Name, stu.Student_ID;
    `;

    const [rows] = await db.query(query);
    return rows;
  } catch (error) {
    console.error("Error fetching overall student summary:", error);
    throw error;
  }
};