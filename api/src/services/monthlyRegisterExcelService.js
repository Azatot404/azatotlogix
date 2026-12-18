const ExcelJS = require("exceljs");
const WaybillMonthlyRegisterModel = require("../models/waybill/waybill_monthly_register_model");

const MONTHS_GENITIVE = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

function toNumOrNull(val) {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function formatSignDate(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ""))) {
    return '"___" ____________ 20___ г.';
  }
  const [y, m, d] = String(isoDate).split("-");
  const monthLabel = MONTHS_GENITIVE[Number(m) - 1] || m;
  return `«${d}» ${monthLabel} ${y} г.`;
}

class MonthlyRegisterExcelService {
  static async generateBuffer({
    vehicleId,
    month,
    tankId = null,
    extraBlankRows = 0,
    reportDate = "",
    signers = {},
  }) {
    const report = await WaybillMonthlyRegisterModel.buildMonthlyRegister({
      vehicleId,
      month,
      tankId,
    });
    const blankCount = Math.max(0, Math.min(50, Number(extraBlankRows) || 0));

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Реестр", {
      pageSetup: {
        paperSize: 9, // A4
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    const thinSide = { style: "thin", color: { argb: "FF1A1A1A" } };
    const doubleSide = { style: "double", color: { argb: "FF1A1A1A" } };
    const gridBorders = {
      top: thinSide,
      left: thinSide,
      bottom: thinSide,
      right: thinSide,
    };

    const vehicleBrand = report.vehicle?.brandModel || "";
    const vehiclePlate = report.vehicle?.licensePlate || "";
    const periodText = `с ${report.period.dayFrom} по ${report.period.dayTo} ${report.monthName} ${report.year} г.`;

    // Строка 1: автомобиль и гос.рег.знак
    sheet.mergeCells("A1:H1");
    sheet.getCell("A1").value = `автомобиля: ${vehicleBrand}`;
    sheet.getCell("A1").font = {
      name: "Times New Roman",
      size: 11,
      bold: true,
      italic: true,
    };

    sheet.mergeCells("I1:O1");
    sheet.getCell("I1").value = `гос.рег.знак: ${vehiclePlate}`;
    sheet.getCell("I1").font = {
      name: "Times New Roman",
      size: 11,
      bold: true,
      italic: true,
    };

    // Строка 2: период
    sheet.mergeCells("A2:O2");
    const periodCell = sheet.getCell("A2");
    periodCell.value = periodText;
    periodCell.alignment = { horizontal: "center", vertical: "middle" };
    periodCell.font = {
      name: "Times New Roman",
      size: 11,
      bold: true,
      italic: true,
    };

    // Строка 3: отступ
    sheet.addRow([]);

    // Строки 4–5: двухуровневая шапка (колонки A–O = 1..15)
    const r4 = sheet.getRow(4);
    const r5 = sheet.getRow(5);

    r4.values = [
      "Число месяца",
      "№ путевого листа",
      "Ф.И.О. водителя",
      "Табельный номер водителя",
      "Показание спидометра",
      null,
      "Общий пробег (км)",
      "Остаток топлива при выезде (кг.)",
      "Получено топлива (кг.)",
      "Остаток топлива при возвращении (кг.)",
      "Норма расхода (л/100км)",
      "Расход (литр, л.)",
      null,
      "Отклонение (литр, л.)",
      null,
    ];

    r5.values = [
      null,
      null,
      null,
      null,
      "Выезд из гаража",
      "Возвращение в гараж",
      null,
      null,
      null,
      null,
      null,
      "По норме",
      "Фактически",
      "Экономия",
      "Перерасход",
    ];

    sheet.mergeCells("A4:A5");
    sheet.mergeCells("B4:B5");
    sheet.mergeCells("C4:C5");
    sheet.mergeCells("D4:D5");
    sheet.mergeCells("E4:F4");
    sheet.mergeCells("G4:G5");
    sheet.mergeCells("H4:H5");
    sheet.mergeCells("I4:I5");
    sheet.mergeCells("J4:J5");
    sheet.mergeCells("K4:K5");
    sheet.mergeCells("L4:M4");
    sheet.mergeCells("N4:O4");

    [r4, r5].forEach((row) => {
      row.height = 24;
      for (let col = 1; col <= 15; col++) {
        const cell = row.getCell(col);
        cell.border = gridBorders;
        cell.alignment = {
          horizontal: "center",
          vertical: "middle",
          wrapText: true,
        };
        cell.font = { name: "Times New Roman", size: 9, bold: false };
      }
    });

    // Строка 6: номера колонок 1–15
    const r6 = sheet.getRow(6);
    r6.height = 18;
    for (let col = 1; col <= 15; col++) {
      const cell = r6.getCell(col);
      cell.value = col;
      cell.border = gridBorders;
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.font = { name: "Times New Roman", size: 9, bold: true };
    }

    // Строки данных
    let currentRowNum = 7;
    for (const r of report.rows) {
      const row = sheet.getRow(currentRowNum);
      row.height = 18;
      row.values = [
        r.dayOfMonth || null,
        r.accountingNumber || r.waybillNumber || null,
        r.driverShortName || r.driverFullName || null,
        r.driverTabNumber || null,
        toNumOrNull(r.startOdometer),
        toNumOrNull(r.endOdometer),
        toNumOrNull(r.distanceKm),
        toNumOrNull(r.fuelStart),
        toNumOrNull(r.fuelReceived),
        toNumOrNull(r.fuelEnd),
        toNumOrNull(r.fuelConsumptionRate),
        toNumOrNull(r.fuelNormLiters),
        toNumOrNull(r.fuelFactLiters),
        r.economyLiters !== null && r.economyLiters > 0
          ? Number(r.economyLiters)
          : null,
        r.overrunLiters !== null && r.overrunLiters > 0
          ? Number(r.overrunLiters)
          : null,
      ];

      for (let col = 1; col <= 15; col++) {
        const cell = row.getCell(col);
        cell.border = gridBorders;
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.font = { name: "Times New Roman", size: 9 };
        if (col >= 11 && typeof cell.value === "number") {
          cell.numFmt = "0.00";
        }
      }

      currentRowNum++;
    }

    // Пустые строки под печать / дозаполнение
    for (let i = 0; i < blankCount; i++) {
      const row = sheet.getRow(currentRowNum);
      row.height = 18;
      for (let col = 1; col <= 15; col++) {
        const cell = row.getCell(col);
        cell.border = gridBorders;
        cell.font = { name: "Times New Roman", size: 9 };
      }
      currentRowNum++;
    }

    // Строка ИТОГО
    const totalRow = sheet.getRow(currentRowNum);
    totalRow.height = 20;
    totalRow.values = [
      "ИТОГО:",
      null,
      null,
      null,
      null,
      null,
      report.totals.distanceKm > 0 ? Number(report.totals.distanceKm) : null,
      null,
      report.totals.fuelReceived > 0
        ? Number(report.totals.fuelReceived)
        : null,
      null,
      null,
      report.totals.fuelNormLiters > 0
        ? Number(report.totals.fuelNormLiters)
        : null,
      report.totals.fuelFactLiters > 0
        ? Number(report.totals.fuelFactLiters)
        : null,
      report.totals.economyLiters > 0
        ? Number(report.totals.economyLiters)
        : null,
      report.totals.overrunLiters > 0
        ? Number(report.totals.overrunLiters)
        : null,
    ];

    sheet.mergeCells(`A${currentRowNum}:F${currentRowNum}`);
    for (let col = 1; col <= 15; col++) {
      const cell = totalRow.getCell(col);
      cell.border = {
        top: doubleSide,
        bottom: doubleSide,
        left: thinSide,
        right: thinSide,
      };
      cell.alignment = {
        horizontal: col === 1 ? "left" : "center",
        vertical: "middle",
      };
      cell.font = { name: "Times New Roman", size: 9, bold: true };
      if (col >= 9 && typeof cell.value === "number") {
        cell.numFmt = "0.00";
      }
    }

    // Блок подписей
    currentRowNum += 2;
    const formattedSignDate = formatSignDate(reportDate);
    const signBlocks = [
      {
        title: "Отчет-реестр подготовил и сдал:",
        role: signers.prepared?.role || "",
        name: signers.prepared?.name || "",
      },
      {
        title: "Проверил:",
        role: signers.checked?.role || "",
        name: signers.checked?.name || "",
      },
      {
        title: "Отчет-реестр принял:",
        role: signers.accepted?.role || "",
        name: signers.accepted?.name || "",
      },
    ];

    for (const blk of signBlocks) {
      const titleRow = sheet.getRow(currentRowNum);
      titleRow.getCell(1).value = blk.title;
      titleRow.getCell(1).font = { name: "Times New Roman", size: 10 };
      currentRowNum++;

      const lineRow = sheet.getRow(currentRowNum);
      lineRow.height = 18;
      sheet.mergeCells(`A${currentRowNum}:C${currentRowNum}`);
      sheet.mergeCells(`D${currentRowNum}:E${currentRowNum}`);
      sheet.mergeCells(`F${currentRowNum}:I${currentRowNum}`);
      sheet.mergeCells(`J${currentRowNum}:L${currentRowNum}`);

      lineRow.getCell(1).value = blk.role;
      lineRow.getCell(6).value = blk.name;
      lineRow.getCell(10).value = formattedSignDate;

      [1, 4, 6].forEach((c) => {
        lineRow.getCell(c).border = { bottom: thinSide };
        lineRow.getCell(c).alignment = {
          horizontal: "center",
          vertical: "bottom",
        };
        lineRow.getCell(c).font = { name: "Times New Roman", size: 10 };
      });
      lineRow.getCell(10).alignment = {
        horizontal: "center",
        vertical: "bottom",
      };
      lineRow.getCell(10).font = { name: "Times New Roman", size: 10 };
      currentRowNum++;

      const hintRow = sheet.getRow(currentRowNum);
      sheet.mergeCells(`A${currentRowNum}:C${currentRowNum}`);
      sheet.mergeCells(`D${currentRowNum}:E${currentRowNum}`);
      sheet.mergeCells(`F${currentRowNum}:I${currentRowNum}`);

      hintRow.getCell(1).value = "(должность)";
      hintRow.getCell(4).value = "(подпись)";
      hintRow.getCell(6).value = "(расшифровка подписи)";

      [1, 4, 6].forEach((c) => {
        hintRow.getCell(c).alignment = {
          horizontal: "center",
          vertical: "top",
        };
        hintRow.getCell(c).font = { name: "Times New Roman", size: 8 };
      });
      currentRowNum += 2;
    }

    sheet.columns = [
      { width: 9 },
      { width: 13 },
      { width: 20 },
      { width: 11 },
      { width: 12 },
      { width: 13 },
      { width: 12 },
      { width: 13 },
      { width: 12 },
      { width: 14 },
      { width: 12 },
      { width: 11 },
      { width: 11 },
      { width: 11 },
      { width: 11 },
    ];

    const buffer = await workbook.xlsx.writeBuffer();
    const safePlate = (vehiclePlate || "vehicle").replace(
      /[^\wа-яА-ЯёЁ-]+/g,
      "_",
    );
    const fileName = `reestr_${safePlate}_${report.month}.xlsx`;

    return { buffer: Buffer.from(buffer), fileName };
  }
}

module.exports = MonthlyRegisterExcelService;
