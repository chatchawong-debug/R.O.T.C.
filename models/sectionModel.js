// /models/sectionModel.js

const db = global.db;

/**
 * ดึงข้อมูล Section ทั้งหมด (Section_ID และ Section_Name)
 * @returns {Array} รายการ Sections
 */
exports.getAllSections = async () => {
    try {
        const query = `
            SELECT Section_ID, Section_Name
            FROM sections
            ORDER BY Section_ID
        `;
        const [rows] = await db.query(query);
        return rows;
    } catch (error) {
        console.error("Error fetching all sections:", error);
        throw error;
    }
};

module.exports = exports;