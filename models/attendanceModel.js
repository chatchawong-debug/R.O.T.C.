const db = global.db;

// 1. ฟังก์ชันบันทึกการเข้าเรียน
exports.recordAttendance = async (studentId, instructorId, status) => {
    try {
        const today = new Date().toISOString().split("T")[0]; 
        const currentTime = new Date().toTimeString().split(' ')[0]; 

        // 1. ตรวจสอบว่ามีบันทึกการเช็คชื่อสำหรับวันนี้อยู่แล้วหรือไม่
        const checkQuery = `
            SELECT Attendace_ID 
            FROM attendace
            WHERE Student_ID = ? AND Date = ?
        `;
        const [existing] = await db.query(checkQuery, [studentId, today]);

        if (existing.length > 0) {
            // 2. ถ้ามีอยู่แล้ว ให้อัปเดตสถานะ
            const updateQuery = `
                UPDATE attendace 
                SET Status = ?, Time = ?, Recorder_User_ID = ?
                WHERE Student_ID = ? AND Date = ?
            `;
            const [result] = await db.query(updateQuery, [status, currentTime, instructorId, studentId, today]);
            return { message: 'อัปเดตสถานะสำเร็จ', affectedRows: result.affectedRows };
        } else {
            // 3. ถ้ายังไม่มีบันทึก ให้สร้างใหม่
            const insertQuery = `
                INSERT INTO attendace (Student_ID, Date, Time, Status, Recorder_User_ID)
                VALUES (?, ?, ?, ?, ?)
            `;
            const [result] = await db.query(insertQuery, [studentId, today, currentTime, status, instructorId]);
            return { message: 'บันทึกการมาเรียนใหม่สำเร็จ', insertId: result.insertId };
        }
    } catch (error) {
        console.error("Error recording attendance:", error);
        throw error;
    }
};

// 2. ฟังก์ชันดึงข้อมูลสรุปการเข้าเรียนของนักศึกษาทุกคน (สำหรับ Admin Report)
exports.getAttendanceSummaryAllSections = async () => {
    try {
        const query = `
            SELECT 
                s.Section_ID,
                s.Section_Name,
                COUNT(a.Attendace_ID) AS Total_Attendance_Records,
                SUM(CASE WHEN a.Status = 'Present' THEN 1 ELSE 0 END) AS Total_Present,
                SUM(CASE WHEN a.Status = 'Absent' THEN 1 ELSE 0 END) AS Total_Absent
            FROM sections s
            LEFT JOIN students stu ON s.Section_ID = stu.Section_ID
            LEFT JOIN attendace a ON stu.Student_ID = a.Student_ID
            GROUP BY s.Section_ID, s.Section_Name
            ORDER BY s.Section_ID;
        `;
        
        const [rows] = await db.query(query);
        return rows;
    } catch (error) {
        console.error('Error fetching attendance summary for all sections:', error);
        throw error;
    }
};

// 3. ฟังก์ชันดึงสถานะการเข้าเรียนรายวัน (สำหรับ Instructor Check-in)
exports.getDailyAttendanceBySection = async (sectionId, date) => {
    try {
        const query = `
            SELECT 
                s.Student_ID,
                s.Student_Name,
                a.Status,
                a.Time
            FROM students s
            LEFT JOIN attendace a 
                ON s.Student_ID = a.Student_ID AND a.Date = ?
            WHERE s.Section_ID = ?
            ORDER BY s.Student_ID
        `;
        const [rows] = await db.query(query, [date, sectionId]);
        return rows;
    } catch (error) {
        console.error('Error fetching daily attendance:', error);
        throw error;
    }
};


// --- NEW: ดึงประวัติการเช็คชื่อทั้งหมดตาม Section_ID ---
exports.getAttendanceHistoryBySection = async (sectionId) => {
    try {
        const query = `
            SELECT 
                a.Attendace_ID, 
                a.Student_ID, 
                s.Student_Name AS fullName, 
                a.Date, 
                a.Time,
                s.Platoon_ID,
                s.Squad_ID,
                a.Status,
                u.User_Name AS Recorder_Name 
            FROM attendace a
            JOIN students s ON a.Student_ID = s.Student_ID
            LEFT JOIN users u ON a.Recorder_User_ID = u.User_ID 
            WHERE s.Section_ID = ?
            ORDER BY a.Date DESC, a.Time DESC
        `;
        const [rows] = await db.query(query, [sectionId]);
        
        return rows;
    } catch (error) {
        console.error("Error fetching attendance history by section:", error);
        throw error;
    }
};

exports.updateManualAttendance = async (studentId, instructorId, status) => {
    try {
        const today = new Date().toISOString().split('T')[0];
        
        const query = `
            INSERT INTO attendace (Student_ID, Date, Status, Time, Recorder_User_ID)
            VALUES (?, ?, ?, NOW(), ?)
            ON DUPLICATE KEY UPDATE 
                Status = VALUES(Status),
                Recorder_User_ID = VALUES(Recorder_User_ID),
                Time = NOW()
        `;

        const [result] = await db.query(query, [studentId, today, status, instructorId]);
        
        return result;
    } catch (error) {
        console.error("Error updating manual attendance:", error);
        throw error;
    }
};

exports.bulkInsertAbsentRecords = async (records) => {
    if (records.length === 0) return;

    const query = `
        INSERT INTO attendace 
            (Student_ID, Date, Status, Time) 
        VALUES ?`;
        
    // 💡 mysql2 จะรองรับการส่ง Array of Arrays ไปแทน '?'
    const [result] = await db.query(query, [records]); 
    return result;
};

exports.getAttendanceHistory = async (studentId) => {
    try {
        const query = `
            SELECT 
                DATE(a.Date) AS Attendance_Date,
                TIME(a.Time) AS Check_In_Time,
                a.Status,
                u.User_Name AS Recorded_By,

                CASE a.Status
                    WHEN 'Present' THEN 'มาเรียน'
                    WHEN 'Absent' THEN 'ขาดเรียน'
                    WHEN 'Leave' THEN 'ลา'
                    ELSE a.Status 
                END AS Status_TH,
                
                a.Status AS Status_EN
            FROM attendace a
            LEFT JOIN users u ON a.Recorder_User_ID = u.User_ID 
            WHERE a.Student_ID = ?
            ORDER BY Date DESC
        `;
        const [rows] = await db.query(query, [studentId]);
        return rows;
    } catch (error) {
        console.error("Error fetching attendance history for student:", studentId, error);
        throw error;
    }
};

module.exports = exports;