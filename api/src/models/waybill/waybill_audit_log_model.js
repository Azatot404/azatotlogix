const { randomUUID } = require("crypto");
const db = require("../../config/db");
const WaybillModel = require("./waybill_model");

const ALLOWED_ACTIONS = new Set([
  "CREATE",
  "UPDATE",
  "DELETE",
  "ADD_REFUELING",
  "DELETE_REFUELING",
  "RESTORE",
]);

const STATUS_LABELS = {
  DRAFT: "Черновик",
  CREATED: "Создан / Проведён",
  CLOSED: "Закрыт",
  COMPLETED: "Завершён",
  CANCELLED: "Отменён",
};

function formatScalar(val) {
  if (val === undefined || val === null || val === "") return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString();
  }
  if (typeof val === "boolean") return val ? "Да" : "Нет";
  return String(val);
}

function formatRefuelingBrief(items) {
  if (!Array.isArray(items) || items.length === 0) return "нет";
  return `${items.length} шт. (${items
    .map((r) => `${r.quantity ?? 0} ${r.unit === "KG" ? "кг" : "л"}`)
    .join(", ")})`;
}

function formatTankTelemetriesBrief(items) {
  if (!Array.isArray(items) || items.length === 0) return "нет";
  return items
    .map(
      (t) =>
        `${t.tankName || `Бак ${t.tankNumber ?? ""}`}: ${t.fuelStart ?? "—"} → ${t.fuelEnd ?? "—"}`,
    )
    .join("; ");
}

function formatTrailersBrief(items) {
  if (!Array.isArray(items) || items.length === 0) return "нет";
  return items
    .map((t) => [t.brandModel, t.licensePlate].filter(Boolean).join(" "))
    .join(", ");
}

function extractComparableFields(wb) {
  if (!wb) return {};
  const vehicleLabel = wb.vehicle
    ? [wb.vehicle.brandModel, wb.vehicle.licensePlate].filter(Boolean).join(" ")
    : wb.vehicleId || null;
  const driverLabel = wb.driver
    ? wb.driver.fullName ||
      [wb.driver.lastName, wb.driver.firstName, wb.driver.middleName]
        .filter(Boolean)
        .join(" ")
    : wb.employeeId || null;
  const clientLabel = wb.client?.name || wb.clientId || null;

  return {
    status: STATUS_LABELS[wb.status] || wb.status || null,
    waybillNumber: formatScalar(wb.waybillNumber),
    accountingNumber: formatScalar(wb.accountingNumber),
    issueDate: formatScalar(wb.issueDate),
    vehicle: formatScalar(vehicleLabel),
    driver: formatScalar(driverLabel),
    client: formatScalar(clientLabel),
    plannedStartAt: formatScalar(wb.plannedStartAt),
    plannedEndAt: formatScalar(wb.plannedEndAt),
    actualStartAt: formatScalar(wb.actualStartAt),
    actualEndAt: formatScalar(wb.actualEndAt),
    preTripMedicalAt: formatScalar(wb.preTripMedicalAt),
    postTripMedicalAt: formatScalar(wb.postTripMedicalAt),
    startOdometer: formatScalar(wb.telemetry?.startOdometer),
    endOdometer: formatScalar(wb.telemetry?.endOdometer),
    fuelStart: formatScalar(wb.telemetry?.fuelStart),
    fuelGiven: formatScalar(wb.telemetry?.fuelGiven),
    fuelEnd: formatScalar(wb.telemetry?.fuelEnd),
    adblueEnd: formatScalar(wb.telemetry?.adblueEnd),
    cargoDescription: formatScalar(wb.cargoDescription),
    departureLocationText: formatScalar(wb.departureLocationText),
    destinationLocationText: formatScalar(wb.destinationLocationText),
    notes: formatScalar(wb.notes),
    refuelings: formatRefuelingBrief(wb.refuelings),
    tankTelemetries: formatTankTelemetriesBrief(wb.tankTelemetries),
    trailers: formatTrailersBrief(wb.trailers),
  };
}

const FIELD_LABELS = {
  status: "Статус",
  waybillNumber: "Номер ПЛ",
  accountingNumber: "Учётный номер",
  issueDate: "Дата выписки",
  vehicle: "Автомобиль",
  driver: "Водитель",
  client: "Клиент",
  plannedStartAt: "Плановый выезд",
  plannedEndAt: "Плановое возвращение",
  actualStartAt: "Фактический выезд",
  actualEndAt: "Фактическое возвращение",
  preTripMedicalAt: "Предрейсовый медосмотр",
  postTripMedicalAt: "Послерейсовый медосмотр",
  startOdometer: "Одометр при выезде",
  endOdometer: "Одометр при возвращении",
  fuelStart: "Топливо при выезде",
  fuelGiven: "Выдано топлива",
  fuelEnd: "Топливо при возвращении",
  adblueEnd: "AdBlue при возвращении",
  cargoDescription: "Характер груза",
  departureLocationText: "Пункт отправления",
  destinationLocationText: "Пункт назначения",
  notes: "Примечания",
  refuelings: "Заправки",
  tankTelemetries: "Показания по бакам",
  trailers: "Прицепы",
};

function buildWaybillDiff(beforeWb, afterWb) {
  const before = extractComparableFields(beforeWb);
  const after = extractComparableFields(afterWb);
  const changes = [];

  for (const [field, label] of Object.entries(FIELD_LABELS)) {
    const prevVal = before[field] ?? null;
    const nextVal = after[field] ?? null;
    if (prevVal !== nextVal) {
      changes.push({
        field,
        label,
        before: prevVal,
        after: nextVal,
      });
    }
  }

  return changes;
}

function safeParseChanges(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function recordWaybillAuditEvent({
  waybillId = null,
  waybillNumber = null,
  actorUser = null,
  action,
  summary = null,
  changes = [],
  snapshot = null,
  ipAddress = null,
}) {
  if (!ALLOWED_ACTIONS.has(action)) return;

  try {
    const serializedChanges =
      Array.isArray(changes) && changes.length > 0
        ? JSON.stringify(changes)
        : null;
    const serializedSnapshot = snapshot ? JSON.stringify(snapshot) : null;

    await db.query(
      `INSERT INTO waybill_audit_logs (
        id, waybill_id, waybill_number, actor_user_id, actor_email, actor_name, action, summary, changes_json, snapshot_json, ip_address, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        waybillId || null,
        waybillNumber ? String(waybillNumber).slice(0, 100) : null,
        actorUser?.userId || null,
        actorUser?.email ? String(actorUser.email).slice(0, 255) : null,
        actorUser?.name ? String(actorUser.name).slice(0, 255) : null,
        action,
        summary ? String(summary).slice(0, 500) : null,
        serializedChanges,
        serializedSnapshot,
        ipAddress ? String(ipAddress).slice(0, 64) : null,
        new Date(),
      ],
    );
  } catch (err) {
    console.error(
      "Failed to record waybill_audit_logs event:",
      err?.message || err,
    );
  }
}

async function listWaybillAuditLogs({
  waybillId = null,
  actorUserId = null,
  action = null,
  search = null,
  limit = 100,
} = {}) {
  const numericLimit = Number(limit);
  const safeLimit =
    Number.isFinite(numericLimit) && numericLimit > 0
      ? Math.min(Math.floor(numericLimit), 500)
      : 100;

  const where = [];
  const params = [];

  if (waybillId) {
    where.push("l.waybill_id = ?");
    params.push(String(waybillId).trim());
  }
  if (actorUserId) {
    where.push("l.actor_user_id = ?");
    params.push(String(actorUserId).trim());
  }
  if (action && ALLOWED_ACTIONS.has(String(action).toUpperCase())) {
    where.push("l.action = ?");
    params.push(String(action).toUpperCase());
  }
  if (search && String(search).trim()) {
    const pattern = `%${String(search).trim()}%`;
    where.push(
      "(COALESCE(w.waybill_number, l.waybill_number) LIKE ? OR l.summary LIKE ? OR COALESCE(u.name, l.actor_name, '') LIKE ?)",
    );
    params.push(pattern, pattern, pattern);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const [rows] = await db.query(
    `SELECT
       l.id,
       l.waybill_id AS waybillId,
       COALESCE(w.waybill_number, l.waybill_number) AS waybillNumber,
       l.actor_user_id AS actorUserId,
       COALESCE(u.email, l.actor_email) AS actorEmail,
       COALESCE(u.name, l.actor_name) AS actorName,
       l.action,
       l.summary,
       l.changes_json AS changesJson,
       l.snapshot_json AS snapshotJson,
       l.ip_address AS ipAddress,
       l.created_at AS createdAt
     FROM waybill_audit_logs l
     LEFT JOIN waybills w ON w.id = l.waybill_id
     LEFT JOIN users u ON u.id = l.actor_user_id
     ${whereSql}
     ORDER BY l.created_at DESC
     LIMIT ?`,
    [...params, safeLimit],
  );

  return rows.map((row) => ({
    id: row.id,
    waybillId: row.waybillId,
    waybillNumber: row.waybillNumber,
    actorUserId: row.actorUserId,
    actorEmail: row.actorEmail,
    actorName: row.actorName,
    action: row.action,
    summary: row.summary,
    changes: safeParseChanges(row.changesJson),
    canRestore: Boolean(
      row.action === "DELETE" && !row.waybillId && row.snapshotJson,
    ),
    ipAddress: row.ipAddress,
    createdAt: row.createdAt,
  }));
}

function createConflictError(message, code = "RESTORE_CONFLICT", status = 409) {
  const err = new Error(message);
  err.statusCode = status;
  err.code = code;
  return err;
}

async function validateRestoreSnapshot(snapshot) {
  const vehicleId = snapshot.vehicleId || snapshot.vehicle?.id || null;
  const employeeId = snapshot.employeeId || snapshot.driver?.id || null;

  if (snapshot.id) {
    const [existingById] = await db.query(
      "SELECT id FROM waybills WHERE id = ? LIMIT 1",
      [snapshot.id],
    );
    if (existingById.length > 0) {
      throw createConflictError("Этот путевой лист уже восстановлен в базе данных");
    }
  }

  if (snapshot.waybillNumber) {
    const [existingByNumber] = await db.query(
      "SELECT id FROM waybills WHERE waybill_number = ? LIMIT 1",
      [snapshot.waybillNumber],
    );
    if (existingByNumber.length > 0) {
      throw createConflictError(
        `Невозможно восстановить: номер путевого листа «${snapshot.waybillNumber}» уже занят`,
      );
    }
  }

  if (snapshot.accountingNumber) {
    const [existingByAcc] = await db.query(
      "SELECT id FROM waybills WHERE accounting_number = ? LIMIT 1",
      [snapshot.accountingNumber],
    );
    if (existingByAcc.length > 0) {
      throw createConflictError(
        `Невозможно восстановить: учётный номер «${snapshot.accountingNumber}» уже занят другим путевым листом`,
      );
    }
  }

  if (vehicleId) {
    const [vehRows] = await db.query(
      "SELECT id FROM vehicles WHERE id = ? LIMIT 1",
      [vehicleId],
    );
    if (vehRows.length === 0) {
      throw createConflictError(
        "Невозможно восстановить: автомобиль из этого путевого листа был удалён",
      );
    }
  }

  if (employeeId) {
    const [empRows] = await db.query(
      "SELECT id FROM employees WHERE id = ? LIMIT 1",
      [employeeId],
    );
    if (empRows.length === 0) {
      throw createConflictError(
        "Невозможно восстановить: водитель из этого путевого листа был удалён",
      );
    }
  }
}

async function buildRestorePayload(snapshot) {
  const vehicleId = snapshot.vehicleId || snapshot.vehicle?.id || null;
  const employeeId = snapshot.employeeId || snapshot.driver?.id || null;
  const companyDetailsId =
    snapshot.companyDetailsId || snapshot.company?.id || null;

  let validClientId = snapshot.clientId || snapshot.client?.id || null;
  if (validClientId) {
    const [cliRows] = await db.query(
      "SELECT id FROM clients WHERE id = ? LIMIT 1",
      [validClientId],
    );
    if (cliRows.length === 0) validClientId = null;
  }

  const validTankIds = new Set();
  if (vehicleId) {
    const [tankRows] = await db.query(
      "SELECT id FROM vehicle_tanks WHERE vehicle_id = ?",
      [vehicleId],
    );
    for (const tr of tankRows) validTankIds.add(String(tr.id));
  }

  const tankTelemetries = Array.isArray(snapshot.tankTelemetries)
    ? snapshot.tankTelemetries
        .filter((tt) => tt?.tankId && validTankIds.has(String(tt.tankId)))
        .map((tt) => ({
          tankId: tt.tankId,
          fuelStart: tt.fuelStart,
          fuelEnd: tt.fuelEnd,
        }))
    : [];

  const refuelings = Array.isArray(snapshot.refuelings)
    ? snapshot.refuelings.map((ref) => ({
        refuelDate: ref.refuelDate,
        fuelTypeId: ref.fuelTypeId || null,
        tankId:
          ref.tankId && validTankIds.has(String(ref.tankId))
            ? ref.tankId
            : null,
        unit: ref.unit || "L",
        quantity: ref.quantity ?? 0,
        adblueLiters: ref.adblueLiters ?? null,
        notes: ref.notes ?? null,
      }))
    : [];

  let trailerIds = [];
  const rawTrailerIds = Array.isArray(snapshot.trailers)
    ? snapshot.trailers.map((t) => t?.id).filter(Boolean)
    : Array.isArray(snapshot.trailerIds)
      ? snapshot.trailerIds.filter(Boolean)
      : [];
  if (rawTrailerIds.length > 0) {
    const placeholders = rawTrailerIds.map(() => "?").join(", ");
    const [trRows] = await db.query(
      `SELECT id FROM trailers WHERE id IN (${placeholders})`,
      rawTrailerIds,
    );
    trailerIds = trRows.map((r) => r.id);
  }

  return {
    _restoreId: snapshot.id || null,
    _restoreWaybillNumber: snapshot.waybillNumber || null,
    status: snapshot.status || "CREATED",
    series: snapshot.series || null,
    accountingNumber: snapshot.accountingNumber ?? null,
    issueDate: snapshot.issueDate || null,
    vehicleId,
    employeeId,
    clientId: validClientId,
    companyDetailsId,
    dispatcherId: snapshot.dispatcherId ?? snapshot.dispatcher?.id ?? null,
    mechanicId: snapshot.mechanicId ?? snapshot.mechanic?.id ?? null,
    communicationTypeId:
      snapshot.communicationTypeId ?? snapshot.communicationType?.id ?? null,
    transportTypeId:
      snapshot.transportTypeId ?? snapshot.transportType?.id ?? null,
    ownerMarkId: snapshot.ownerMarkId ?? snapshot.ownerMark?.id ?? null,
    isDangerousCargo: Boolean(snapshot.isDangerousCargo),
    departureClientId: snapshot.route?.from?.clientId ?? null,
    departureAddressId: snapshot.route?.from?.addressId ?? null,
    destinationClientId: snapshot.route?.to?.clientId ?? null,
    destinationAddressId: snapshot.route?.to?.addressId ?? null,
    trailerIds,
    plannedStartAt: snapshot.plannedStartAt || null,
    plannedEndAt: snapshot.plannedEndAt || null,
    actualStartAt: snapshot.actualStartAt || null,
    actualEndAt: snapshot.actualEndAt || null,
    preTripMedicalAt: snapshot.preTripMedicalAt || null,
    postTripMedicalAt: snapshot.postTripMedicalAt || null,
    startOdometer: snapshot.telemetry?.startOdometer ?? null,
    endOdometer: snapshot.telemetry?.endOdometer ?? null,
    fuelStart: snapshot.telemetry?.fuelStart ?? null,
    fuelGiven: snapshot.telemetry?.fuelGiven ?? null,
    fuelEnd: snapshot.telemetry?.fuelEnd ?? null,
    adblueEnd: snapshot.telemetry?.adblueEnd ?? null,
    tankTelemetries,
    refuelings,
    cargoDescription: snapshot.cargoDescription ?? null,
    departureLocationText: snapshot.departureLocationText ?? null,
    destinationLocationText: snapshot.destinationLocationText ?? null,
    notes: snapshot.notes ?? null,
  };
}

async function restoreWaybillFromAuditLog(logId, actorUser = null, ipAddress = null) {
  const [rows] = await db.query(
    `SELECT id, waybill_id AS waybillId, waybill_number AS waybillNumber, action, snapshot_json AS snapshotJson
     FROM waybill_audit_logs
     WHERE id = ?
     LIMIT 1`,
    [logId],
  );
  const logRow = rows[0];
  if (!logRow) {
    throw createConflictError("Запись журнала не найдена", "NOT_FOUND", 404);
  }
  if (logRow.action !== "DELETE" || !logRow.snapshotJson) {
    throw createConflictError(
      "Восстановить можно только удалённый путевой лист с сохранённым снимком",
      "NOT_RESTORABLE",
      400,
    );
  }
  if (logRow.waybillId) {
    throw createConflictError("Этот путевой лист уже был восстановлен");
  }

  let snapshot = null;
  try {
    snapshot = JSON.parse(logRow.snapshotJson);
  } catch {
    throw createConflictError(
      "Не удалось прочитать сохранённые данные путевого листа",
      "INVALID_SNAPSHOT",
      400,
    );
  }

  await validateRestoreSnapshot(snapshot);
  const payload = await buildRestorePayload(snapshot);
  const restored = await WaybillModel.create(payload);

  await db.query(
    "UPDATE waybill_audit_logs SET waybill_id = ? WHERE id = ?",
    [restored.id, logRow.id],
  );

  await recordWaybillAuditEvent({
    waybillId: restored.id,
    waybillNumber: restored.waybillNumber,
    actorUser,
    action: "RESTORE",
    summary: `Восстановлен путевой лист № ${restored.waybillNumber || restored.id}`,
    changes: buildWaybillDiff(null, restored),
    ipAddress,
  });

  return restored;
}

module.exports = {
  buildWaybillDiff,
  recordWaybillAuditEvent,
  listWaybillAuditLogs,
  restoreWaybillFromAuditLog,
};
