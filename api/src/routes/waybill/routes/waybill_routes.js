const express = require("express");
const router = express.Router();
const { requireAuth, requireRole } = require("../../../middleware/authMiddleware");
const WaybillModel = require("../../../models/waybill/waybill_model");
const {
  buildWaybillDiff,
  recordWaybillAuditEvent,
  listWaybillAuditLogs,
  restoreWaybillFromAuditLog,
} = require("../../../models/waybill/waybill_audit_log_model");
const { extractClientIp } = require("../../../models/userAuthLogModel");
const { buildErrorResponse } = require("../../../utils/dbErrorHandler");
const {
  generateWaybillExcelBuffer,
} = require("../../../services/waybillExcelService");
const {
  generateWaybillPdfBuffer,
} = require("../../../services/waybillPdfService");
const { realtimeService } = require("../../../services/realtimeService");

function emitWaybillChange(req, action, waybillOrId) {
  const id =
    typeof waybillOrId === "object" && waybillOrId !== null
      ? waybillOrId.id
      : waybillOrId;
  const waybillNumber =
    typeof waybillOrId === "object" && waybillOrId !== null
      ? waybillOrId.waybillNumber
      : null;
  realtimeService.broadcast("data:changed", {
    entity: "waybills",
    action,
    id: id ? String(id) : null,
    waybillNumber: waybillNumber || null,
    actorId: req.user?.userId ? String(req.user.userId) : null,
    actorName: req.user?.name || req.user?.email || null,
    timestamp: new Date().toISOString(),
  });
}

const WAYBILL_FIELD_LABELS = {
  waybill_number: "Номер путевого листа",
  accounting_number: "Бухгалтерский номер",
  uq_waybills_accounting_number: "Бухгалтерский номер",
};

function sendWaybillError(res, req, error, where, defaultStatus = 500) {
  const endpoint = `${req.method} ${req.originalUrl}`;
  const { status, body } = buildErrorResponse(error, {
    where,
    endpoint,
    defaultStatus,
    fieldLabels: WAYBILL_FIELD_LABELS,
  });
  return res.status(status).json(body);
}

function sendValidationError(res, req, status, message, where, code = "VALIDATION_ERROR") {
  const err = new Error(message);
  err.statusCode = status;
  err.code = code;
  return sendWaybillError(res, req, err, where, status);
}

router.use(requireAuth);

function isNonEmptyValue(val) {
  if (val === undefined || val === null) return false;
  if (val instanceof Date) return !Number.isNaN(val.getTime());
  return String(val).trim() !== "";
}

function getNormalizedStatus(rawStatus, fallback = "CREATED") {
  if (!isNonEmptyValue(rawStatus)) return fallback;
  return String(rawStatus).trim().toUpperCase();
}

function normalizeNullableTextField(body = {}, camelKey, snakeKey) {
  const raw = body[camelKey] !== undefined ? body[camelKey] : body[snakeKey];
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  const trimmed = String(raw).trim();
  return trimmed === "" ? null : trimmed;
}

function normalizeAccountingNumberPayload(body = {}) {
  return normalizeNullableTextField(
    body,
    "accountingNumber",
    "accounting_number",
  );
}

function normalizeCargoDescriptionPayload(body = {}) {
  return normalizeNullableTextField(
    body,
    "cargoDescription",
    "cargo_description",
  );
}

function normalizeDepartureLocationTextPayload(body = {}) {
  return normalizeNullableTextField(
    body,
    "departureLocationText",
    "departure_location_text",
  );
}

function normalizeDestinationLocationTextPayload(body = {}) {
  return normalizeNullableTextField(
    body,
    "destinationLocationText",
    "destination_location_text",
  );
}

function extractTelemetrySnapshot(source = {}) {
  return {
    startOdometer: source.startOdometer ?? source.start_odometer ?? null,
    endOdometer: source.endOdometer ?? source.end_odometer ?? null,
    fuelStart: source.fuelStart ?? source.fuel_start ?? null,
    fuelGiven: source.fuelGiven ?? source.fuel_given ?? null,
    fuelEnd: source.fuelEnd ?? source.fuel_end ?? null,
    adblueEnd: source.adblueEnd ?? source.adblue_end ?? null,
    tankTelemetries:
      source.tankTelemetries ?? source.tank_telemetries ?? undefined,
    tankStartById: source.tankStartById ?? undefined,
    tankFuelStartManual: source.tankFuelStartManual ?? undefined,
    nestedTelemetry: source.telemetry ?? undefined,
  };
}

function normalizeTankTelemetriesFromBody(body = {}) {
  const existing = body.tankTelemetries ?? body.tank_telemetries;
  if (Array.isArray(existing)) {
    return existing;
  }

  if (
    body.tankStartById &&
    typeof body.tankStartById === "object" &&
    !Array.isArray(body.tankStartById)
  ) {
    return Object.entries(body.tankStartById).map(([tankId, rawVal]) => {
      const parsed =
        rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== ""
          ? Number(rawVal)
          : null;
      return {
        tankId: String(tankId),
        fuelStart: parsed !== null && !Number.isNaN(parsed) ? parsed : null,
      };
    });
  }

  return undefined;
}

async function getExportableWaybill(id, req, res) {
  const waybill = await WaybillModel.getById(id);
  if (!waybill) {
    sendValidationError(
      res,
      req,
      404,
      "Путевой лист не найден",
      "waybill_routes.js -> getExportableWaybill (WaybillModel.getById)",
      "NOT_FOUND",
    );
    return null;
  }

  if (waybill.status === "DRAFT") {
    sendValidationError(
      res,
      req,
      400,
      "Нельзя выгрузить черновик путевого листа до его проведения",
      "waybill_routes.js -> getExportableWaybill (status === DRAFT)",
      "DRAFT_EXPORT_FORBIDDEN",
    );
    return null;
  }

  return waybill;
}

// GET /api/waybills/:id/export?format=xlsx|pdf
router.get("/:id/export", async (req, res) => {
  try {
    const rawFormat = String(req.query.format || "xlsx")
      .trim()
      .toLowerCase();

    if (!["xlsx", "pdf"].includes(rawFormat)) {
      return sendValidationError(
        res,
        req,
        400,
        "Неподдерживаемый формат выгрузки. Используйте Excel (xlsx) или PDF (pdf)",
        "waybill_routes.js -> GET /api/waybills/:id/export",
        "INVALID_EXPORT_FORMAT",
      );
    }

    const waybill = await getExportableWaybill(req.params.id, req, res);
    if (!waybill) return;

    const safeNumber = encodeURIComponent(waybill.waybillNumber || waybill.id);

    if (rawFormat === "pdf") {
      const pdfBuffer = await generateWaybillPdfBuffer(waybill);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="waybill_${safeNumber}.pdf"`,
      );
      return res.send(Buffer.from(pdfBuffer));
    }

    const xlsxBuffer = await generateWaybillExcelBuffer(waybill);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="waybill_${safeNumber}.xlsx"`,
    );
    return res.send(Buffer.from(xlsxBuffer));
  } catch (err) {
    console.error("GET /api/waybills/:id/export error:", err);
    return sendWaybillError(
      res,
      req,
      err,
      "waybill_routes.js -> GET /api/waybills/:id/export (генерация файла)",
      500,
    );
  }
});

router.get("/:id/export-xlsx", async (req, res) => {
  try {
    const waybill = await getExportableWaybill(req.params.id, req, res);
    if (!waybill) return;

    const buffer = await generateWaybillExcelBuffer(waybill);
    const safeNumber = encodeURIComponent(waybill.waybillNumber || waybill.id);

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="waybill_${safeNumber}.xlsx"`,
    );
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error("GET /api/waybills/:id/export-xlsx error:", err);
    return sendWaybillError(
      res,
      req,
      err,
      "waybill_routes.js -> GET /api/waybills/:id/export-xlsx (generateWaybillExcelBuffer)",
      500,
    );
  }
});

// GET /api/waybills/next-number — получить следующий автогенерируемый номер путевого листа
router.get("/next-number", async (req, res) => {
  try {
    const nextNumber = await WaybillModel.getNextWaybillNumber();
    res.json({ nextNumber, waybillNumber: nextNumber });
  } catch (error) {
    console.error("GET /api/waybills/next-number error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> GET /api/waybills/next-number (WaybillModel.getNextWaybillNumber)",
      500,
    );
  }
});

// GET /api/waybills/previous-telemetry?vehicleId=...&referenceDate=...&excludeWaybillId=...
router.get("/previous-telemetry", async (req, res) => {
  try {
    const vehicleId = String(
      req.query.vehicleId ?? req.query.vehicle_id ?? "",
    ).trim();
    const referenceDate = String(
      req.query.referenceDate ?? req.query.reference_date ?? "",
    ).trim();
    const excludeWaybillId = String(
      req.query.excludeWaybillId ?? req.query.exclude_waybill_id ?? "",
    ).trim();

    console.log(
      "[TELEMETRY][GET /api/waybills/previous-telemetry] query:",
      JSON.stringify({
        vehicleId,
        referenceDate: referenceDate || null,
        excludeWaybillId: excludeWaybillId || null,
      }),
    );

    if (!vehicleId) {
      return sendValidationError(
        res,
        req,
        400,
        "Не выбран автомобиль для поиска предыдущей путёвки",
        "waybill_routes.js -> GET /api/waybills/previous-telemetry",
        "MISSING_VEHICLE_ID",
      );
    }

    const telemetry = await WaybillModel.getPreviousTelemetry({
      vehicleId,
      referenceDate: referenceDate || undefined,
      excludeWaybillId: excludeWaybillId || undefined,
    });

    console.log(
      "[TELEMETRY][GET /api/waybills/previous-telemetry] outgoing:",
      JSON.stringify(telemetry),
    );

    res.json({ telemetry });
  } catch (error) {
    console.error("GET /api/waybills/previous-telemetry error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> GET /api/waybills/previous-telemetry (WaybillModel.getPreviousTelemetry)",
      500,
    );
  }
});

// GET /api/waybills/fleet-stats?month=YYYY-MM — агрегированная статистика по машинам и месяцам
router.get("/fleet-stats", async (req, res) => {
  try {
    const { month } = req.query;
    const stats = await WaybillModel.getFleetStats({
      month: month ? String(month) : undefined,
    });
    res.json(stats);
  } catch (error) {
    console.error("GET /api/waybills/fleet-stats error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> GET /api/waybills/fleet-stats (WaybillModel.getFleetStats)",
      500,
    );
  }
});

// GET /api/waybills?vehicleId=...&closed=true|false&status=DRAFT|CREATED|...&month=YYYY-MM&includeDrafts=true&page=1&limit=25&search=...&sortDir=desc
router.get("/", async (req, res) => {
  try {
    const {
      vehicleId,
      closed,
      status,
      month,
      includeDrafts,
      page,
      limit,
      paginated,
      search,
      sortDir,
    } = req.query;

    const filters = {
      vehicleId: vehicleId ? String(vehicleId) : undefined,
      closed,
      status: status ? String(status) : undefined,
      month: month ? String(month) : undefined,
      includeDrafts,
      search: search ? String(search) : undefined,
      sortDir: sortDir ? String(sortDir) : undefined,
    };

    const wantsPagination =
      paginated === "true" ||
      paginated === "1" ||
      page !== undefined ||
      limit !== undefined;

    if (wantsPagination) {
      const result = await WaybillModel.getPaginated({
        ...filters,
        page,
        limit,
      });
      return res.json(result);
    }

    const waybills = await WaybillModel.getAll(filters);
    res.json(waybills);
  } catch (error) {
    console.error("GET /api/waybills error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> GET /api/waybills (WaybillModel.getAll)",
      500,
    );
  }
});

// GET /api/waybills/audit-logs — общий журнал изменений путевых листов (только admin)
router.get("/audit-logs", requireRole("admin"), async (req, res) => {
  try {
    const { waybillId, actorUserId, action, search, limit } = req.query;
    const logs = await listWaybillAuditLogs({
      waybillId,
      actorUserId,
      action,
      search,
      limit,
    });
    res.json({ logs });
  } catch (error) {
    console.error("GET /api/waybills/audit-logs error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> GET /api/waybills/audit-logs",
      500,
    );
  }
});

// POST /api/waybills/audit-logs/:logId/restore — восстановить удалённый путевой лист (только admin)
router.post("/audit-logs/:logId/restore", requireRole("admin"), async (req, res) => {
  try {
    const restored = await restoreWaybillFromAuditLog(
      req.params.logId,
      req.user || null,
      extractClientIp(req),
    );
    emitWaybillChange(req, "restored", restored);
    res.status(201).json({ waybill: restored });
  } catch (error) {
    console.error("POST /api/waybills/audit-logs/:logId/restore error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> POST /api/waybills/audit-logs/:logId/restore",
      error?.statusCode || 409,
    );
  }
});

// GET /api/waybills/:id/history — история изменений конкретного путевого листа
router.get("/:id/history", async (req, res) => {
  try {
    const logs = await listWaybillAuditLogs({
      waybillId: req.params.id,
      limit: req.query.limit || 200,
    });
    res.json({ logs });
  } catch (error) {
    console.error("GET /api/waybills/:id/history error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> GET /api/waybills/:id/history",
      500,
    );
  }
});

// GET /api/waybills/:id — получить путевой лист по ID
router.get("/:id", async (req, res) => {
  try {
    const waybill = await WaybillModel.getById(req.params.id);
    if (!waybill) {
      return sendValidationError(
        res,
        req,
        404,
        "Путевой лист не найден",
        "waybill_routes.js -> GET /api/waybills/:id (WaybillModel.getById)",
        "NOT_FOUND",
      );
    }
    res.json(waybill);
  } catch (error) {
    console.error("GET /api/waybills/:id error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> GET /api/waybills/:id (WaybillModel.getById)",
      500,
    );
  }
});

function buildSanitizedWaybillPayload(body, extraFields = {}) {
  const sanitizedBody = { ...body };
  delete sanitizedBody.waybillNumber;
  delete sanitizedBody.waybill_number;
  delete sanitizedBody._restoreId;
  delete sanitizedBody._restoreWaybillNumber;

  const optionalNormalizers = [
    ["tankTelemetries", normalizeTankTelemetriesFromBody(body)],
    ["accountingNumber", normalizeAccountingNumberPayload(body)],
    ["cargoDescription", normalizeCargoDescriptionPayload(body)],
    ["departureLocationText", normalizeDepartureLocationTextPayload(body)],
    ["destinationLocationText", normalizeDestinationLocationTextPayload(body)],
  ];

  for (const [key, value] of optionalNormalizers) {
    if (value !== undefined) {
      sanitizedBody[key] = value;
    }
  }

  return {
    ...sanitizedBody,
    ...extraFields,
  };
}

// POST /api/waybills — создать новый путевой лист (или черновик при status === "DRAFT"); waybillNumber назначается сервером
router.post("/", async (req, res) => {
  try {
    const status = getNormalizedStatus(req.body.status, "CREATED");
    const isDraft = status === "DRAFT";

    console.log(
      "[TELEMETRY][POST /api/waybills] incoming:",
      JSON.stringify({
        status,
        vehicleId: req.body.vehicleId ?? req.body.vehicle_id ?? null,
        telemetry: extractTelemetrySnapshot(req.body),
      }),
    );

    const requiredCreateFields = [
      req.body.issueDate ?? req.body.issue_date,
      req.body.vehicleId ?? req.body.vehicle_id,
      req.body.employeeId ?? req.body.employee_id,
      req.body.plannedStartAt ?? req.body.planned_start_at,
      req.body.plannedEndAt ?? req.body.planned_end_at,
    ];

    if (!isDraft && requiredCreateFields.some((val) => !isNonEmptyValue(val))) {
      return sendValidationError(
        res,
        req,
        400,
        "Для проведённого путевого листа обязательно заполнить дату выдачи, транспортное средство, водителя, плановое время выезда и плановое время возвращения",
        "waybill_routes.js -> POST /api/waybills (валидация обязательных полей)",
        "REQUIRED_FIELDS_MISSING",
      );
    }

    const newWaybill = await WaybillModel.create(
      buildSanitizedWaybillPayload(req.body, { status }),
    );

    const createDiff = buildWaybillDiff(null, newWaybill);
    await recordWaybillAuditEvent({
      waybillId: newWaybill?.id || null,
      waybillNumber: newWaybill?.waybillNumber || null,
      actorUser: req.user || null,
      action: "CREATE",
      summary: `Создан путевой лист № ${newWaybill?.waybillNumber || newWaybill?.id}`,
      changes: createDiff,
      ipAddress: extractClientIp(req),
    });

    console.log(
      "[TELEMETRY][POST /api/waybills] saved:",
      JSON.stringify({
        id: newWaybill?.id,
        waybillNumber: newWaybill?.waybillNumber,
        status: newWaybill?.status,
        telemetry: newWaybill?.telemetry,
      }),
    );

    emitWaybillChange(req, "created", newWaybill);
    res.status(201).json(newWaybill);
  } catch (error) {
    console.error("POST /api/waybills error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> POST /api/waybills (WaybillModel.create)",
      400,
    );
  }
});

// PUT /api/waybills/:id — обновить / провести / закрыть путевой лист
router.put("/:id", async (req, res) => {
  try {
    const targetStatus =
      req.body.status !== undefined
        ? getNormalizedStatus(req.body.status, "CREATED")
        : null;
    const isTargetDraft = targetStatus === "DRAFT";

    console.log(
      "[TELEMETRY][PUT /api/waybills/:id] incoming:",
      JSON.stringify({
        id: req.params.id,
        status: targetStatus,
        vehicleId: req.body.vehicleId ?? req.body.vehicle_id ?? null,
        telemetry: extractTelemetrySnapshot(req.body),
      }),
    );

    if (targetStatus !== null && !isTargetDraft) {
      const nextIssueDate = req.body.issueDate ?? req.body.issue_date;
      if (nextIssueDate !== undefined && !isNonEmptyValue(nextIssueDate)) {
        return sendValidationError(
          res,
          req,
          400,
          "Дата выдачи не может быть пустой",
          "waybill_routes.js -> PUT /api/waybills/:id (валидация issueDate)",
          "EMPTY_ISSUE_DATE",
        );
      }

      const nextPlannedStart =
        req.body.plannedStartAt ?? req.body.planned_start_at;
      const nextPlannedEnd = req.body.plannedEndAt ?? req.body.planned_end_at;
      if (
        (nextPlannedStart !== undefined && !isNonEmptyValue(nextPlannedStart)) ||
        (nextPlannedEnd !== undefined && !isNonEmptyValue(nextPlannedEnd))
      ) {
        return sendValidationError(
          res,
          req,
          400,
          "Плановое время выезда и плановое время возвращения не могут быть пустыми",
          "waybill_routes.js -> PUT /api/waybills/:id (валидация plannedStartAt/plannedEndAt)",
          "EMPTY_PLANNED_SCHEDULE",
        );
      }
    }

    const beforeWaybill = await WaybillModel.getById(req.params.id);
    const updated = await WaybillModel.update(
      req.params.id,
      buildSanitizedWaybillPayload(req.body),
    );
    if (!updated) {
      return sendValidationError(
        res,
        req,
        404,
        "Путевой лист не найден",
        "waybill_routes.js -> PUT /api/waybills/:id (WaybillModel.update)",
        "NOT_FOUND",
      );
    }

    const updateDiff = buildWaybillDiff(beforeWaybill, updated);
    if (updateDiff.length > 0) {
      const changedLabels = updateDiff.slice(0, 4).map((c) => c.label).join(", ");
      const suffix = updateDiff.length > 4 ? ` и ещё ${updateDiff.length - 4}` : "";
      await recordWaybillAuditEvent({
        waybillId: updated.id,
        waybillNumber: updated.waybillNumber,
        actorUser: req.user || null,
        action: "UPDATE",
        summary: `Изменены поля: ${changedLabels}${suffix}`,
        changes: updateDiff,
        ipAddress: extractClientIp(req),
      });
    }

    console.log(
      "[TELEMETRY][PUT /api/waybills/:id] saved:",
      JSON.stringify({
        id: updated?.id,
        waybillNumber: updated?.waybillNumber,
        status: updated?.status,
        telemetry: updated?.telemetry,
      }),
    );

    emitWaybillChange(req, "updated", updated);
    res.json(updated);
  } catch (error) {
    console.error("PUT /api/waybills/:id error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> PUT /api/waybills/:id (WaybillModel.update)",
      400,
    );
  }
});

// DELETE /api/waybills/:id — удалить путевой лист
router.delete("/:id", async (req, res) => {
  try {
    const beforeWaybill = await WaybillModel.getById(req.params.id);
    const success = await WaybillModel.delete(req.params.id);
    if (!success) {
      return sendValidationError(
        res,
        req,
        404,
        "Путевой лист не найден",
        "waybill_routes.js -> DELETE /api/waybills/:id (WaybillModel.delete)",
        "NOT_FOUND",
      );
    }

    await recordWaybillAuditEvent({
      waybillId: null,
      waybillNumber: beforeWaybill?.waybillNumber || null,
      actorUser: req.user || null,
      action: "DELETE",
      summary: `Удалён путевой лист № ${beforeWaybill?.waybillNumber || req.params.id}`,
      changes: buildWaybillDiff(beforeWaybill, null),
      snapshot: beforeWaybill || null,
      ipAddress: extractClientIp(req),
    });
    emitWaybillChange(req, "deleted", beforeWaybill || req.params.id);
    res.json({ message: "Путевой лист успешно удалён" });
  } catch (error) {
    console.error("DELETE /api/waybills/:id error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> DELETE /api/waybills/:id (WaybillModel.delete)",
      500,
    );
  }
});

// DELETE /api/waybills/:id/refuelings/:refuelingId — удалить заправку из путевого листа
router.delete("/:id/refuelings/:refuelingId", async (req, res) => {
  try {
    const beforeWaybill = await WaybillModel.getById(req.params.id);
    const updated = await WaybillModel.deleteRefueling(
      req.params.id,
      req.params.refuelingId,
    );
    if (!updated) {
      return sendValidationError(
        res,
        req,
        404,
        "Путевой лист или заправка не найдены",
        "waybill_routes.js -> DELETE /api/waybills/:id/refuelings/:refuelingId",
        "NOT_FOUND",
      );
    }
    await recordWaybillAuditEvent({
      waybillId: updated.id,
      waybillNumber: updated.waybillNumber,
      actorUser: req.user || null,
      action: "DELETE_REFUELING",
      summary: "Удалена заправка из путевого листа",
      changes: buildWaybillDiff(beforeWaybill, updated),
      ipAddress: extractClientIp(req),
    });
    emitWaybillChange(req, "updated", updated);
    res.json(updated);
  } catch (error) {
    console.error(
      "DELETE /api/waybills/:id/refuelings/:refuelingId error:",
      error,
    );
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> DELETE /api/waybills/:id/refuelings/:refuelingId (WaybillModel.deleteRefueling)",
      400,
    );
  }
});

// POST /api/waybills/:id/refuelings — добавить одну заправку в бак в путевом листе
router.post("/:id/refuelings", async (req, res) => {
  try {
    const payload = {
      ...req.body,
      tankId: req.body?.tankId ?? req.body?.vehicleTankId ?? req.body?.tank_id,
    };
    const beforeWaybill = await WaybillModel.getById(req.params.id);
    const updated = await WaybillModel.addRefueling(req.params.id, payload);
    if (!updated) {
      return sendValidationError(
        res,
        req,
        404,
        "Путевой лист не найден",
        "waybill_routes.js -> POST /api/waybills/:id/refuelings",
        "NOT_FOUND",
      );
    }
    await recordWaybillAuditEvent({
      waybillId: updated.id,
      waybillNumber: updated.waybillNumber,
      actorUser: req.user || null,
      action: "ADD_REFUELING",
      summary: "Добавлена заправка в путевой лист",
      changes: buildWaybillDiff(beforeWaybill, updated),
      ipAddress: extractClientIp(req),
    });
    emitWaybillChange(req, "updated", updated);
    res.status(201).json(updated);
  } catch (error) {
    console.error("POST /api/waybills/:id/refuelings error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> POST /api/waybills/:id/refuelings (WaybillModel.addRefueling)",
      400,
    );
  }
});

// PATCH /api/waybills/:id/tank-consumption — обновить норму расхода для конкретного бака в путевом листе
router.patch("/:id/tank-consumption", async (req, res) => {
  try {
    const tankId =
      req.body?.tankId ?? req.body?.vehicleTankId ?? req.body?.tank_id;
    const rawConsumption =
      req.body?.fuelConsumption !== undefined
        ? req.body.fuelConsumption
        : req.body?.fuel_consumption;

    const beforeWaybill = await WaybillModel.getById(req.params.id);
    if (!beforeWaybill) {
      return sendValidationError(
        res,
        req,
        404,
        "Путевой лист не найден",
        "waybill_routes.js -> PATCH /api/waybills/:id/tank-consumption",
        "NOT_FOUND",
      );
    }

    const updated = await WaybillModel.updateTankFuelConsumption(
      req.params.id,
      tankId,
      rawConsumption,
    );

    await recordWaybillAuditEvent({
      waybillId: updated.id,
      waybillNumber: updated.waybillNumber,
      actorUser: req.user || null,
      action: "UPDATE",
      summary: "Изменена норма расхода топлива по баку в путевом листе",
      changes: buildWaybillDiff(beforeWaybill, updated),
      ipAddress: extractClientIp(req),
    });

    emitWaybillChange(req, "updated", updated);
    return res.json(updated);
  } catch (error) {
    console.error("PATCH /api/waybills/:id/tank-consumption error:", error);
    return sendWaybillError(
      res,
      req,
      error,
      "waybill_routes.js -> PATCH /api/waybills/:id/tank-consumption",
      400,
    );
  }
});

module.exports = router;
