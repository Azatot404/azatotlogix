const { PDFDocument, degrees } = require("pdf-lib");
const { generateWaybillExcelBuffer } = require("./waybillExcelService");

const GOTENBERG_URL = (
  process.env.GOTENBERG_URL || "http://gotenberg:3000"
).replace(/\/+$/, "");

async function rotateSecondPageInPdf(pdfBuffer) {
  const pdfDoc = await PDFDocument.load(pdfBuffer);
  const pages = pdfDoc.getPages();
  if (pages.length >= 2) {
    const secondPage = pages[1];
    const currentAngle = secondPage.getRotation().angle || 0;
    secondPage.setRotation(degrees((currentAngle + 180) % 360));
  }
  const rotatedBytes = await pdfDoc.save();
  return Buffer.from(rotatedBytes);
}

async function generateWaybillPdfBuffer(waybill) {
  const xlsxBuffer = await generateWaybillExcelBuffer(waybill);

  const formData = new FormData();
  const blob = new Blob([xlsxBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  formData.append("files", blob, "waybill.xlsx");

  const response = await fetch(`${GOTENBERG_URL}/forms/libreoffice/convert`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Не удалось сформировать PDF-файл через сервер печати (код ${response.status})${errText ? `: ${errText}` : ""}`,
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  const rawPdfBuffer = Buffer.from(arrayBuffer);
  return rotateSecondPageInPdf(rawPdfBuffer);
}

module.exports = { generateWaybillPdfBuffer };
