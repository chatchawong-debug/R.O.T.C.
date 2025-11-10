// models/disciplineModel.js
const db = global.db;

// 1. ดึงรายการวินัยทั้งหมด
exports.getAllDisciplines = async () => {
  try {
    const query =
      "SELECT Discipline_ID, Name, Deduction_Value FROM discipline_activities ORDER BY Name";
    const [rows] = await db.query(query);
    return rows;
  } catch (error) {
    console.error("Error fetching all disciplines:", error);
    throw error;
  }
};

// 2. ดึงรายการวินัยตาม ID
exports.getDisciplineById = async (disciplineId) => {
  try {
    const query =
      "SELECT Discipline_ID, Name, Deduction_Value FROM discipline_activities WHERE Discipline_ID = ?";
    const [rows] = await db.query(query, [disciplineId]);
    return rows.length > 0 ? rows[0] : null;
  } catch (error) {
    console.error("Error fetching discipline by ID:", error);
    throw error;
  }
};