// models/userModel.js

const db = global.db;
const bcrypt = require("bcryptjs");

// --- ตรวจสอบ Username และ Password ---
exports.verifyUserLogin = async (username, password) => {
  try {
    const userQuery = `
            SELECT User_ID, User_Name, Password, Role, Section_ID
            FROM users 
            WHERE User_Name = ? AND Role IN ('Admin', 'Instructor')
        `;
    const [rows] = await db.query(userQuery, [username]);
    const user = rows[0];

    if (!user) {
      return { success: false, message: "ชื่อผู้ใช้ไม่ถูกต้อง" };
    }

    let isPasswordValid = false;

    // 🔑 Logic สำหรับ Admin (Plain Text Comparison)
    if (user.Role === "Admin") {
      // ⚠️ Admin: เปรียบเทียบรหัสผ่าน Plain Text โดยตรง
      isPasswordValid = password === user.Password;
    // 🔑 Logic สำหรับ Instructor (Hashed Comparison)
    } else if (user.Role === "Instructor") {
      // Instructor: ใช้ bcrypt.compare เพื่อเปรียบเทียบกับรหัสที่ถูก Hash
      isPasswordValid = await bcrypt.compare(password, user.Password);
    }
    // ผลลัพธ์การตรวจสอบ
    if (!isPasswordValid) {
      return { success: false, message: "รหัสผ่านไม่ถูกต้อง" };
    }
    return {
      success: true,
      user: {
        id: user.User_ID,
        username: user.User_Name,
        role: user.Role,
        sectionId: user.Section_ID
      },
    };
  } catch (error) {
    console.error("Error verifying credentials:", error);
    throw new Error("เกิดข้อผิดพลาดในการตรวจสอบสิทธิ์ กรุณาลองใหม่");
  }
};

// --- สร้างบัญชีผู้ใช้ใหม่ (Admin/Instructor) ---
exports.createNewUser = async ({ username, password, sectionId, role }) => {
  try {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const query = `
            INSERT INTO users (User_Name, Password, Role, Section_ID)
            VALUES (?, ?, ?, ?)
        `;
    const [result] = await db.query(query, [
      username,
      passwordHash,
      role,
      sectionId,
    ]);

    return result;
  } catch (error) {
    console.error("Error creating new user:", error);
    throw error;
  }
};

// --- ดึงข้อมูลบัญชีผู้ใช้ทั้งหมด (Instructor/Admin) ---
exports.getAllUsers = async () => {
    try {
        const query = `
            SELECT 
                User_ID, 
                User_Name, 
                Role, 
                Section_ID
            FROM users 
            WHERE Role = 'Instructor'
            ORDER BY Role, User_Name;
        `;
        const [rows] = await db.query(query);
        return rows;
    } catch (error) {
        console.error("Error fetching all users:", error);
        throw error;
    }
};

exports.getUserById = async (id) => {
  const [rows] = await db.query("SELECT * FROM users WHERE User_ID = ?", [id]);
  return rows[0];
};

exports.updateUser = async (data) => {
  const [oldRows] = await db.query("SELECT * FROM users WHERE User_ID = ?", [data.User_ID]);
  if (oldRows.length === 0) throw new Error("ไม่พบผู้ใช้ที่ต้องการแก้ไข");

  const old = oldRows[0];

  const sql = `
    UPDATE users
    SET 
      User_Name = ?,
      Password = ?,
      Section_ID = ?
    WHERE User_ID = ?
  `;

  await db.query(sql, [
    data.User_Name || old.User_Name,
    data.Password || old.Password,
    data.Section_ID || old.Section_ID,
    data.User_ID
  ]);

  return { message: "อัปเดตข้อมูลผู้ใช้เรียบร้อย" };
};

exports.updatePassword = async (id, newPassword) => {
  await db.query("UPDATE users SET Password = ? WHERE User_ID = ?", [newPassword, id]);
};

exports.deleteUser = async (userId) => {
    try {
        const query = `DELETE FROM users WHERE User_ID = ?`;
        const [result] = await db.query(query, [userId]);
        
        // ตรวจสอบว่ามีแถวถูกลบหรือไม่
        if (result.affectedRows === 0) {
            throw new Error(`User ID ${userId} ไม่พบในระบบ`);
        }
        return result;
    } catch (error) {
        console.error("Error deleting user in model:", error);
        throw error;
    }
};