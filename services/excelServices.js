// /services/excelServices.js
const ExcelJS = require("exceljs");

/**
 * 📊 สร้าง Excel รายงานสรุปนักศึกษาวิชาทหาร (พร้อมแยกชีตอัตโนมัติ)
 * @param {Array} reportData - ข้อมูลนักศึกษา
 * @returns {Object} { workbook, filename }
 */
exports.createReportWorkbook = async (reportData) => {
  const workbook = new ExcelJS.Workbook();

  // 🕓 วันที่ปัจจุบัน (ใช้ตั้งชื่อไฟล์)
  const now = new Date();
  const formattedDate = now
    .toLocaleDateString("th-TH", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    .replace(/\//g, "-");

  const safeDate = formattedDate.replace(/[^\wก-๙-]/g, "_");
  const filename = `รายงานนศท_ประจำวันที่_${safeDate}.xlsx`;

  /**
   * 🧩 ฟังก์ชันปรับขนาดคอลัมน์อัตโนมัติ
   * คำนวณความกว้างจริงของแต่ละคอลัมน์โดยอิงจากความยาวตัวอักษร (ไทย/อังกฤษ)
   */
  const autoFitColumns = (sheet) => {
    sheet.columns.forEach((col) => {
      let maxLength = 10; // ความกว้างขั้นต่ำ
      col.eachCell({ includeEmpty: true }, (cell) => {
        let cellValue = "";

        if (cell.value) {
          if (typeof cell.value === "object" && cell.value.richText) {
            cellValue = cell.value.richText.map((t) => t.text).join("");
          } else if (typeof cell.value === "object" && cell.value.text) {
            cellValue = cell.value.text;
          } else {
            cellValue = cell.value.toString();
          }
        }

        const valueLength = cellValue.length;
        if (valueLength > maxLength) maxLength = valueLength;
      });

      // ปรับให้สัมพันธ์กับฟอนต์และขอบเขต
      col.width = Math.min(maxLength + 2, 50);
    });

    // ปรับความสูงแถวและจัด alignment
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      row.alignment = {
        vertical: "middle",
        horizontal: rowNumber === 2 ? "center" : "left",
      };
      row.height = 20;
    });
  };

  /**
   * 🧱 ฟังก์ชันสร้างแต่ละชีต
   */
  const createSheet = (sheetName, data) => {
    const sheet = workbook.addWorksheet(sheetName);

    // 🔹 หัวรายงาน
    sheet.mergeCells("A1:L1");
    const titleCell = sheet.getCell("A1");
    titleCell.value = "รายงานสรุปนักศึกษาวิชาทหาร";
    titleCell.alignment = { vertical: "middle", horizontal: "center" };
    titleCell.font = { size: 16, bold: true, color: { argb: "FF1F497D" } };

    // 🔹 หัวตาราง
    const headerTitles = [
      "รหัส นศท.",
      "ชื่อ-นามสกุล",
      "ชั้นปี",
      "หมวด",
      "หมู่",
      "มาเรียน",
      "ขาด",
      "ลา",
      "กิจกรรม (ครั้ง)",
      "ชั่วโมงกิจกรรม",
      "หักคะแนนรวม",
      "คะแนนสุทธิ",
    ];

    // ✅ ต้องประกาศ columns ก่อน เพื่อไม่ให้ ExcelJS รีเซ็ตความกว้างทีหลัง
    sheet.columns = headerTitles.map((title) => ({
      header: title,
      key: title,
      width: 10,
    }));

    const headerRow = sheet.addRow(headerTitles);

    // 🔹 สไตล์หัวตาราง
    headerRow.height = 25;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0070C0" },
      };
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    });

    // 🔹 เพิ่มข้อมูลแต่ละแถว
    data.forEach((s) => {
      sheet.addRow([
        s.Student_ID || "-",
        s.Student_Name || "-",
        s.Section_Name || "-",
        s.Platoon_ID || "-",
        s.Squad_ID || "-",
        s.Total_Present || 0,
        s.Total_Absent || 0,
        s.Total_Late_Leave || 0,
        s.Total_Activity_Count || 0,
        parseFloat(s.Total_Activity_Hours || 0).toFixed(1),
        s.Total_Deducted_Score || 0,
        s.Total_Net_Score || 100,
      ]);
    });

    // 🔹 ใส่เส้นขอบและจัดกึ่งกลางตัวเลข
    sheet.eachRow((row, rowNumber) => {
      row.eachCell((cell) => {
        cell.border = {
          top: { style: "thin" },
          left: { style: "thin" },
          bottom: { style: "thin" },
          right: { style: "thin" },
        };
        if (rowNumber > 2 && typeof cell.value === "number") {
          cell.alignment = { horizontal: "center" };
        }
      });
    });

    // 🔹 ปรับคอลัมน์อัตโนมัติ
    autoFitColumns(sheet);
  };

  // 🟩 รวมข้อมูลทั้งหมดไว้ในชีตแรก
  createSheet("สรุปรวมทั้งหมด", reportData);

  // 🟦 แยกชีตตาม "ปี + หมวด"
  const grouped = {};
  reportData.forEach((item) => {
    const year = item.Section_Name || "ไม่ระบุปี";
    const platoon = item.Platoon_ID || "ไม่ระบุหมวด";
    const key = `ปี ${year} หมวด ${platoon}`;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(item);
  });

  Object.keys(grouped).forEach((groupKey) => {
    createSheet(groupKey, grouped[groupKey]);
  });

  return { workbook, filename };
};