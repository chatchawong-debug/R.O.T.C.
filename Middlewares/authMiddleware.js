// middlewares/authMiddleware.js

// Middleware สำหรับตรวจสอบว่าผู้ใช้ได้ Login แล้ว
exports.isAuthenticated = (req, res, next) => {
  if (req.session.isLoggedIn) {
    next();
  } else {
    req.session.error = "กรุณาเข้าสู่ระบบเพื่อเข้าถึงหน้านี้";
    res.redirect("/login");
  }
};

// Middleware สำหรับตรวจสอบว่าเป็น Admin
exports.isAdmin = (req, res, next) => {
  if (!req.session.isLoggedIn || req.session.user.role !== "Admin") {
    req.session.error = "คุณไม่มีสิทธิ์เข้าถึงส่วนผู้ดูแลระบบ";
    return res.status(403).redirect("/");
  }
  next();
};

// Middleware สำหรับตรวจสอบว่าเป็น Instructor
exports.isInstructor = (req, res, next) => {
  if (!req.session.isLoggedIn || req.session.user.role !== "Instructor") {
    req.session.error = "คุณไม่มีสิทธิ์เข้าถึงส่วนครูปกครอง";
    return res.status(403).redirect("/");
  }
  next();
};

// Middleware สำหรับตรวจสอบว่าเป็น Student
exports.isStudent = (req, res, next) => {
  if (req.session && req.session.user && req.session.user.role.toLowerCase() === "student") {
    req.user = req.session.user;
    return next();
  }
  return res.redirect("/login");
};
