const ExcelJS = require("exceljs");

const thinBorder = {
  style: "thin",
  color: { argb: "FF000000" },
};

const gridBorders = {
  top: thinBorder,
  left: thinBorder,
  bottom: thinBorder,
  right: thinBorder,
};

async function generateMedicalRegisterExcelBuffer(report, options = {}) {
  const blankCount = Number.isFinite(Number(options.blankRows))
    ? Math.max(0, Math.min(30, Number(options.blankRows)))
    : 0;

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Реестр медосмотров", {
    pageSetup: {
      paperSize: 9,
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  sheet.columns = [
    { width: 15 },
    { width: 18 },
    { width: 28 },
    { width: 24 },
    { width: 24 },
  ];

  // Заголовок
  const titleRow = sheet.getRow(1);
  titleRow.height = 24;
  titleRow.getCell(1).value = `Реестр медицинских осмотров за ${report.monthName} ${report.year} г.`;
  titleRow.getCell(1).font = { name: "Times New Roman", size: 13, bold: true };
  titleRow.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
  sheet.mergeCells("A1:E1");

  const subRow = sheet.getRow(2);
  subRow.height = 18;
  subRow.getCell(1).value = report.company?.name || "";
  subRow.getCell(1).font = { name: "Times New Roman", size: 10, italic: true };
  subRow.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
  sheet.mergeCells("A2:E2");

  // Шапка таблицы (как в ТЗ: 1, 2, 3, 5, 6)
  const h1 = sheet.getRow(4);
  h1.height = 20;
  h1.values = [
    "Число месяца",
    "№ путевого листа",
    "Ф.И.О. водителя",
    "медицинский осмотр",
    null,
  ];
  sheet.mergeCells("D4:E4");

  const h2 = sheet.getRow(5);
  h2.height = 24;
  h2.values = [
    null,
    null,
    null,
    "Предрейсовый осмотр",
    "Послерейсовый осмотр",
  ];

  sheet.mergeCells("A4:A5");
  sheet.mergeCells("B4:B5");
  sheet.mergeCells("C4:C5");

  for (const r of [h1, h2]) {
    for (let col = 1; col <= 5; col++) {
      const cell = r.getCell(col);
      cell.border = gridBorders;
      cell.alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: true,
      };
      cell.font = { name: "Times New Roman", size: 10, bold: true };
    }
  }

  const numRow = sheet.getRow(6);
  numRow.height = 18;
  numRow.values = [1, 2, 3, 5, 6];
  for (let col = 1; col <= 5; col++) {
    const cell = numRow.getCell(col);
    cell.border = gridBorders;
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.font = { name: "Times New Roman", size: 10, bold: true };
  }

  let currentRow = 7;
  for (const r of report.rows || []) {
    const row = sheet.getRow(currentRow);
    row.height = 19;
    row.values = [
      r.issueDateDisplay || null,
      r.waybillNumber || null,
      r.driverShortName || r.driverFullName || null,
      r.preTripMedicalDisplay || null,
      r.postTripMedicalDisplay || null,
    ];
    for (let col = 1; col <= 5; col++) {
      const cell = row.getCell(col);
      cell.border = gridBorders;
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.font = { name: "Times New Roman", size: 10 };
    }
    currentRow++;
  }

  for (let i = 0; i < blankCount; i++) {
    const row = sheet.getRow(currentRow);
    row.height = 19;
    for (let col = 1; col <= 5; col++) {
      const cell = row.getCell(col);
      cell.border = gridBorders;
      cell.font = { name: "Times New Roman", size: 10 };
    }
    currentRow++;
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

module.exports = { generateMedicalRegisterExcelBuffer };
