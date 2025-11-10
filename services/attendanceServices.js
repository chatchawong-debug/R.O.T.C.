// /controllers/attendanceController.js

const studentModel = require('../models/studentModel'); 
const attendanceModel = require('../models/attendanceModel'); 

// 🔑 1. กำหนดเวลาตัดการเช็คชื่อ/บันทึกการขาดเรียน
// ใช้เวลานี้ในการกำหนด Check_In_Time สำหรับนักศึกษาที่ขาด
const ABSENT_MARK_TIME = '14:00:00'; 

exports.autoMarkAbsent = async () => {
    const now = new Date();
    const currentHour = now.getHours(); // ดึงชั่วโมงปัจจุบัน (0-23)

    // 🔑 2. ตรวจสอบเงื่อนไขเวลา: รันหลัง 14:00
    // Logic นี้ถูกต้องแล้วสำหรับการกำหนดเวลาตัด
    if (currentHour < 14) {
        console.log('Current time is before 14:00. Skipping auto-absent mark for today.');
        return { status: 'skipped', message: 'Before 14:00 cut-off.' };
    }
    
    // แปลงวันที่เป็น YYYY-MM-DD
    const dateStr = now.toISOString().split('T')[0]; 

    console.log(`Starting auto-mark absent job for date: ${dateStr}`);
    
    try {
        const studentsToMarkAbsent = await studentModel.getStudentsMissingAttendanceForDate(dateStr);
        
        if (studentsToMarkAbsent.length === 0) {
            console.log('All students have attendance records. Job finished.');
            return { status: 'success', message: 'All students recorded.' };
        }

        const absentRecords = studentsToMarkAbsent.map(student => [
            student.Student_ID, 
            dateStr, 
            'Absent', // 🔑 FIX 1: เปลี่ยน Status เป็นภาษาอังกฤษ 'Absent'
            ABSENT_MARK_TIME, // 🔑 FIX 2: ใช้เวลา 14:00:00 เป็น Check_In_Time แทน null
        ]);

        // 4. บันทึกสถานะ 'ขาด' เข้าฐานข้อมูล
        await attendanceModel.bulkInsertAbsentRecords(absentRecords); 
        
        console.log(`Successfully marked ${studentsToMarkAbsent.length} students as absent.`);
        return { status: 'success', markedCount: studentsToMarkAbsent.length };

    } catch (e) {
        console.error("Auto Mark Absent Failed:", e);
        return { status: 'error', message: e.message };
    }
};