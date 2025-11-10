const moment = require('moment-timezone');
const studentModel = require('../models/studentModel'); 
const attendanceModel = require('../models/attendanceModel'); 

// 🔑 เวลากำหนดตัดขาด (เวลาไทย)
const ABSENT_MARK_TIME = '14:00:00';

exports.autoMarkAbsent = async () => {
    // ใช้เวลาปัจจุบันตามโซนไทย
    const now = moment().tz('Asia/Bangkok');
    const currentHour = now.hour(); // ชั่วโมงปัจจุบัน (0-23)
    const dateStr = now.format('YYYY-MM-DD');

    console.log(`🕒 [AutoMarkAbsent] Running at ${now.format('YYYY-MM-DD HH:mm:ss')} (Asia/Bangkok)`);

    // 🔑 ตรวจสอบเวลาตัด: หากก่อน 14:00 → ข้าม
    if (currentHour < 14) {
        console.log('⏸️ Current time is before 14:00 (Asia/Bangkok). Skipping auto-absent mark for today.');
        return { status: 'skipped', message: 'Before 14:00 cut-off (Asia/Bangkok).' };
    }

    console.log(`📅 Starting auto-mark absent job for date: ${dateStr}`);

    try {
        const studentsToMarkAbsent = await studentModel.getStudentsMissingAttendanceForDate(dateStr);

        if (studentsToMarkAbsent.length === 0) {
            console.log('✅ All students already have attendance records.');
            return { status: 'success', message: 'All students recorded.' };
        }

        const absentRecords = studentsToMarkAbsent.map(student => [
            student.Student_ID,
            dateStr,
            'Absent',
            ABSENT_MARK_TIME
        ]);

        await attendanceModel.bulkInsertAbsentRecords(absentRecords);

        console.log(`✅ Marked ${studentsToMarkAbsent.length} students as absent for ${dateStr}`);
        return { status: 'success', markedCount: studentsToMarkAbsent.length };

    } catch (e) {
        console.error('❌ Auto Mark Absent Failed:', e);
        return { status: 'error', message: e.message };
    }
};