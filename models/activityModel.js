// /models/activityModel.js
const db = global.db;

// ฟังก์ชันบันทึกกิจกรรม พร้อมชั่วโมงกิจกรรม
exports.recordActivity = async (studentId, activityHours, instructorId) => {
    try {
        const query = `
            INSERT INTO activity_count 
            (Student_ID, Activity_Hours, Recorder_User_ID, Record_Timestamp)
            VALUES (?, ?, ?, NOW())
        `;
        
        const [result] = await db.query(query, [studentId, activityHours, instructorId]);
        
        return result;
    } catch (error) {
        console.error("Error recording activity in model:", error);
        throw error;
    }
};