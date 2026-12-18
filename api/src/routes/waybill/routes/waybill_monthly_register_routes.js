const express = require("express");
const router = express.Router();
const { requireAuth } = require("../../../middleware/authMiddleware");
const WaybillMonthlyRegisterModel = require("../../../models/waybill/waybill_monthly_register_model");
const MonthlyRegisterExcelService = require("../../../services/monthlyRegisterExcelService");

router.use(requireAuth);

function validateMonthlyRegisterParams(req, res, where) {
  const vehicleId = String(
    req.query.vehicleId ?? req.query.vehicle_id ?? "",
  ).trim();
  const month = String(req.query.month ?? "").trim();

  if (!vehicleId) {
    res.status(400).json({
      error: "Не выбран автомобиль",
      code: "MISSING_VEHICLE_ID",
      details: {
        where,
        endpoint: `${req.method} ${req.originalUrl}`,
        status: 400,
      },
    });
    return null;
  }
  if (!/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({
      error: "Некорректный формат месяца. Выберите год и месяц (ГГГГ-ММ)",
      code: "INVALID_MONTH",
      details: {
        where,
        endpoint: `${req.method} ${req.originalUrl}`,
        status: 400,
      },
    });
    return null;
  }

  const rawTankId = String(
    req.query.tankId ?? req.query.tank_id ?? "",
  ).trim();

  return { vehicleId, month, tankId: rawTankId || null };
}

// GET /api/waybills/monthly-register/export?vehicleId=...&month=YYYY-MM&tankId=...&extraBlankRows=5
router.get("/export", async (req, res, next) => {
  try {
    const validated = validateMonthlyRegisterParams(
      req,
      res,
      "waybill_monthly_register_routes.js -> GET /export",
    );
    if (!validated) return;
    const { vehicleId, month, tankId } = validated;
    const extraBlankRows = Number(req.query.extraBlankRows ?? 0);
    const reportDate = String(req.query.reportDate ?? "").trim();

    const signers = {
      prepared: {
        role: String(req.query.preparedRole ?? "").trim(),
        name: String(req.query.preparedName ?? "").trim(),
      },
      checked: {
        role: String(req.query.checkedRole ?? "").trim(),
        name: String(req.query.checkedName ?? "").trim(),
      },
      accepted: {
        role: String(req.query.acceptedRole ?? "").trim(),
        name: String(req.query.acceptedName ?? "").trim(),
      },
    };

    const { buffer, fileName } =
      await MonthlyRegisterExcelService.generateBuffer({
        vehicleId,
        month,
        tankId,
        extraBlankRows,
        reportDate,
        signers,
      });

    const encodedName = encodeURIComponent(fileName);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="monthly-register.xlsx"; filename*=UTF-8''${encodedName}`,
    );

    return res.send(buffer);
  } catch (err) {
    next(err);
  }
});

// GET /api/waybills/monthly-register?vehicleId=...&month=YYYY-MM&tankId=...
router.get("/", async (req, res, next) => {
  try {
    const validated = validateMonthlyRegisterParams(
      req,
      res,
      "waybill_monthly_register_routes.js -> GET /",
    );
    if (!validated) return;
    const { vehicleId, month, tankId } = validated;

    const report = await WaybillMonthlyRegisterModel.buildMonthlyRegister({
      vehicleId,
      month,
      tankId,
    });

    return res.json(report);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
