const express = require("express");
const router = express.Router();
const WaybillMedicalRegisterModel = require("../../../models/waybill/waybill_medical_register_model");
const {
  generateMedicalRegisterExcelBuffer,
} = require("../../../services/medicalRegisterExcelService");
const { realtimeService } = require("../../../services/realtimeService");
const { buildErrorResponse } = require("../../../utils/dbErrorHandler");

// GET /api/waybills/medical-register?month=YYYY-MM&vehicleId=...&driverId=...
router.get("/", async (req, res) => {
  try {
    const { month, vehicleId, driverId } = req.query;
    const report = await WaybillMedicalRegisterModel.buildMedicalRegister({
      month: month ? String(month) : "",
      vehicleId: vehicleId ? String(vehicleId) : null,
      driverId: driverId ? String(driverId) : null,
    });
    res.json(report);
  } catch (error) {
    console.error("GET /api/waybills/medical-register error:", error);
    const { status, body } = buildErrorResponse(error, {
      where:
        "waybill_medical_register_routes.js -> GET /api/waybills/medical-register",
      endpoint: `${req.method} ${req.originalUrl}`,
      defaultStatus: error?.statusCode || 400,
    });
    res.status(status).json(body);
  }
});

// GET /api/waybills/medical-register/export?month=YYYY-MM&vehicleId=...&driverId=...&blankRows=5
router.get("/export", async (req, res) => {
  try {
    const { month, vehicleId, driverId, blankRows } = req.query;
    const report = await WaybillMedicalRegisterModel.buildMedicalRegister({
      month: month ? String(month) : "",
      vehicleId: vehicleId ? String(vehicleId) : null,
      driverId: driverId ? String(driverId) : null,
    });

    const buffer = await generateMedicalRegisterExcelBuffer(report, {
      blankRows,
    });
    const fileName = `medical_register_${report.month}.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (error) {
    console.error("GET /api/waybills/medical-register/export error:", error);
    const { status, body } = buildErrorResponse(error, {
      where:
        "waybill_medical_register_routes.js -> GET /api/waybills/medical-register/export",
      endpoint: `${req.method} ${req.originalUrl}`,
      defaultStatus: error?.statusCode || 400,
    });
    res.status(status).json(body);
  }
});

// PATCH /api/waybills/medical-register/bulk — массовое сохранение времени медосмотров
router.patch("/bulk", async (req, res) => {
  try {
    const result = await WaybillMedicalRegisterModel.bulkUpdateMedicalTimes(
      req.body?.items,
    );
    realtimeService.broadcast("data:changed", {
      entity: "waybills",
      action: "updated",
      actorId: req.user?.userId ? String(req.user.userId) : null,
      actorName: req.user?.name || req.user?.email || null,
      timestamp: new Date().toISOString(),
    });
    res.json({ ok: true, ...result });
  } catch (error) {
    console.error("PATCH /api/waybills/medical-register/bulk error:", error);
    const { status, body } = buildErrorResponse(error, {
      where:
        "waybill_medical_register_routes.js -> PATCH /api/waybills/medical-register/bulk",
      endpoint: `${req.method} ${req.originalUrl}`,
      defaultStatus: error?.statusCode || 400,
    });
    res.status(status).json(body);
  }
});

module.exports = router;
