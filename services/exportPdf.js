const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

exports.generateAttendancePdf = async (history, instructorName, sectionId) => {
  const fileName = `attendance_${Date.now()}.pdf`;
  const exportDir = path.join(__dirname, "../public/exports");
  const filePath = path.join(exportDir, fileName);
  const fontPath = path.join(__dirname, "../public/fonts/THSarabun.ttf");
  const logoPath = path.join(__dirname, "../public/images/logo.png");

  fs.mkdirSync(exportDir, { recursive: true });

  const doc = new PDFDocument({ margin: 40, size: "A4" });
  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  // ✅ ใช้ฟอนต์ไทย
  doc.registerFont("THSarabun", fontPath);
  doc.font("THSarabun");

  // ---------- 🏛 โลโก้ มบท ----------
  try {
    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, 260, 40, { width: 60 }) // ปรับตำแหน่งได้
         .moveDown(6);
    }
  } catch (err) {
    console.warn("⚠️ ไม่พบไฟล์โลโก้:", err.message);
  }

  // ---------- Header ----------
  doc
    .fontSize(20)
    .text("รายงานประวัติการเช็คชื่อ นศท.", { align: "center" })
    .moveDown(0.5);

  doc
    .fontSize(14)
    .text(`ครูปกครอง: ${instructorName}`, { align: "left" })
    .text(`ชั้นปีที่รับผิดชอบ: ${sectionId}`, { align: "left" })
    .moveDown(0.5);

  doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();

  // ---------- Table ----------
  const headers = ["วันที่", "เวลา", "รหัส นศท.", "ชื่อ-นามสกุล", "หมวด", "หมู่", "สถานะ"];
  const columnWidths = [70, 50, 80, 150, 50, 50, 70];
  let y = doc.y + 15;

  doc.font("THSarabun").fontSize(14);
  let x = 40;
  headers.forEach((h, i) => {
    doc.text(h, x, y, { width: columnWidths[i], align: "center" });
    x += columnWidths[i];
  });
  y += 20;

  history.forEach((r) => {
    x = 40;
    const row = [
      new Date(r.Date).toLocaleDateString("th-TH"),
      r.Time || "-",
      r.Student_ID,
      r.fullName,
      r.Platoon_ID || "-",
      r.Squad_ID || "-",
      r.Status === "Present" ? "มาเรียน" : r.Status === "Leave" ? "ลา" : "ขาด",
    ];

    row.forEach((cell, i) => {
      doc.text(cell, x, y, { width: columnWidths[i], align: "center" });
      x += columnWidths[i];
    });

    y += 22;
    if (y > 750) {
      doc.addPage().font("THSarabun");
      y = 60;
    }
  });

  doc.moveDown(2);
  doc.fontSize(12).text(`พิมพ์เมื่อ: ${new Date().toLocaleString("th-TH")}`, 40, 780, {
    align: "right",
  });

  doc.end();

  return new Promise((resolve) => {
    stream.on("finish", () => resolve(filePath));
  });
};

// ✅ ฟังก์ชันส่งออกประวัติการหักคะแนน นศท.
exports.generateDeductionPdf = async (history, instructorName, sectionId, filters = {}) => {
  const fileName = `deduction_${Date.now()}.pdf`;
  const exportDir = path.join(__dirname, "../public/exports");
  const filePath = path.join(exportDir, fileName);
  const fontPath = path.join(__dirname, "../public/fonts/THSarabun.ttf");
  const logoPath = path.join(__dirname, "../public/images/logo.png");

  fs.mkdirSync(exportDir, { recursive: true });

  const doc = new PDFDocument({ margin: 40, size: "A4" });
  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  // ✅ ฟอนต์ภาษาไทย
  doc.registerFont("THSarabun", fontPath);
  doc.font("THSarabun");
  // ---------- 🏛 โลโก้ มบท ----------
  try {
    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, 260, 40, { width: 60 }) // ปรับตำแหน่งได้
         .moveDown(6);
    }
  } catch (err) {
    console.warn("⚠️ ไม่พบไฟล์โลโก้:", err.message);
  }

  // ---------- Header ----------
  doc
    .fontSize(20)
    .text("รายงานประวัติการหักคะแนน นศท.", { align: "center" })
    .moveDown(1.2);

  doc
    .fontSize(14)
    .text(`ครูปกครอง: ${instructorName}`, { align: "left" })
    .text(`ชั้นปีที่รับผิดชอบ: ${sectionId}`, { align: "left" })
    .moveDown(1);

  // ✅ แสดงตัวกรอง (ถ้ามี)
  if (filters.platoon && filters.platoon !== "all")
    doc.text(`หมวด: ${filters.platoon}`, { align: "left" });
  if (filters.squad && filters.squad !== "all")
    doc.text(`หมู่: ${filters.squad}`, { align: "left" });

  doc.moveDown(0.8);
  doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
  doc.moveDown(1.2);

  // ---------- Table ----------
  const headers = ["วันที่/เวลา", "รหัส นศท.", "ชื่อ-นามสกุล", "รายการวินัย", "คะแนนที่หัก", "ผู้บันทึก"];
  const columnWidths = [100, 80, 100, 100, 70, 80];
  let y = doc.y + 10;

  doc.fontSize(14);
  let x = 40;
  headers.forEach((h, i) => {
    doc.text(h, x, y, { width: columnWidths[i], align: "center" });
    x += columnWidths[i];
  });

  y += 25;

  history.forEach((r) => {
    x = 40;
    const row = [
      new Date(r.Deduction_Time).toLocaleString("th-TH"),
      r.Student_ID,
      r.fullName,
      r.Discipline_Name,
      `-${r.Deduction_Value}`,
      r.Recorder_Name || "-",
    ];

    row.forEach((cell, i) => {
      doc.text(cell, x, y, { width: columnWidths[i], align: "center" });
      x += columnWidths[i];
    });

    y += 30;
    if (y > 750) {
      doc.addPage().font("THSarabun");
      y = 60;
    }
  });

  doc.moveDown(2);
  doc.fontSize(12).text(`พิมพ์เมื่อ: ${new Date().toLocaleString("th-TH")}`, 40, 780, {
    align: "right",
  });

  doc.end();

  return new Promise((resolve) => {
    stream.on("finish", () => resolve(filePath));
  });
};