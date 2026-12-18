const db = require("../../config/db");
const { randomUUID } = require("crypto");

const MSK_TIME_ZONE = "Europe/Moscow";
const GAS_KG_TO_LITERS_RATIO = 0.34; // 10 кг газа = 3.4 л топлива
const DRAFT_STATUS = "DRAFT";
const MAX_NUMBER_GENERATION_ATTEMPTS = 5;
const WORKFLOW_REQUIRED_FIELDS = [
  "waybillNumber",
  "issueDate",
  "vehicleId",
  "employeeId",
  "plannedStartAt",
  "plannedEndAt",
];

const FIELD_LABELS_RU = {
  waybillNumber: "номер путевого листа",
  issueDate: "дата выдачи",
  vehicleId: "транспортное средство",
  employeeId: "водитель",
  plannedStartAt: "плановое время выезда",
  plannedEndAt: "плановое время возвращения",
};

const mskSqlPartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: MSK_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function getMskDateParts(date = new Date()) {
  const d =
    date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const parts = mskSqlPartsFormatter.formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value || "00";
  const rawHour = get("hour");
  const hour = (rawHour === "24" ? "00" : rawHour).padStart(2, "0");
  return {
    year: get("year"),
    month: get("month").padStart(2, "0"),
    day: get("day").padStart(2, "0"),
    hour,
    minute: get("minute").padStart(2, "0"),
    second: get("second").padStart(2, "0"),
  };
}

function getMskOffsetString(year, month, day, hour, minute, second) {
  const utcProbe = new Date(
    Date.UTC(year, month - 1, day, hour, minute, second),
  );
  const parts = mskSqlPartsFormatter.formatToParts(utcProbe);
  const get = (type) => parts.find((p) => p.type === type)?.value || "00";
  const rawHour = get("hour");
  const normHour = rawHour === "24" ? 0 : Number(rawHour);
  const mskAsUtcMs = Date.UTC(
    Number(get("year")),
    Number(get("month")) - 1,
    Number(get("day")),
    normHour,
    Number(get("minute")),
    Number(get("second")),
  );
  const offsetMinutes = Math.round((mskAsUtcMs - utcProbe.getTime()) / 60000);
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absMin = Math.abs(offsetMinutes);
  const offH = String(Math.floor(absMin / 60)).padStart(2, "0");
  const offM = String(absMin % 60).padStart(2, "0");
  return `${sign}${offH}:${offM}`;
}

function isNonEmpty(val) {
  if (val === undefined || val === null) return false;
  if (val instanceof Date) return !Number.isNaN(val.getTime());
  return String(val).trim() !== "";
}

function normalizeNullableString(val) {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  return str === "" ? null : str;
}

function normalizeNullableNumber(val) {
  if (val === undefined || val === null || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function isWaybillNumberDuplicateError(err) {
  if (err?.code !== "ER_DUP_ENTRY") return false;
  const msg = String(err.sqlMessage || err.message || "");
  return msg.includes("waybill_number");
}

function formatDuplicateError(err) {
  if (err?.code === "ER_DUP_ENTRY") {
    const msg = String(err.sqlMessage || err.message || "");
    let wrapped;
    if (
      msg.includes("accounting_number") ||
      msg.includes("uq_waybills_accounting_number")
    ) {
      wrapped = new Error("Путевой лист с таким учётным номером уже существует");
    } else if (msg.includes("waybill_number")) {
      wrapped = new Error("Путевой лист с таким номером уже существует");
    } else {
      wrapped = new Error("Дублируется уникальное поле путевого листа");
    }
    wrapped.code = err.code;
    wrapped.sqlMessage = err.sqlMessage;
    wrapped.statusCode = 409;
    return wrapped;
  }
  return err;
}

function normalizeStatus(rawStatus, fallback = "CREATED") {
  if (!isNonEmpty(rawStatus)) return fallback;
  return String(rawStatus).trim().toUpperCase();
}

function calcEquivalentLiters(quantity, unit) {
  const qty = Number(quantity) || 0;
  if (unit === "KG") {
    return Number((qty * GAS_KG_TO_LITERS_RATIO).toFixed(2));
  }
  return Number(qty.toFixed(2));
}

function extractTankId(item) {
  if (!item || typeof item !== "object") return null;
  const raw = item.tankId ?? item.vehicleTankId ?? item.tank_id ?? null;
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return null;
  }
  return String(raw).trim();
}

function hasExplicitTimeZone(str) {
  return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(str.trim());
}

function buildValidatedMskDate(year, month, day, hour = 0, minute = 0, second = 0) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  const hh = Number(hour);
  const mm = Number(minute);
  const ss = Number(second);

  if (
    !Number.isInteger(y) ||
    !Number.isInteger(m) ||
    !Number.isInteger(d) ||
    !Number.isInteger(hh) ||
    !Number.isInteger(mm) ||
    !Number.isInteger(ss) ||
    m < 1 ||
    m > 12 ||
    d < 1 ||
    d > 31 ||
    hh < 0 ||
    hh > 23 ||
    mm < 0 ||
    mm > 59 ||
    ss < 0 ||
    ss > 59
  ) {
    return null;
  }

  const pad2 = (n) => String(n).padStart(2, "0");
  const offset = getMskOffsetString(y, m, d, hh, mm, ss);
  const dt = new Date(
    `${String(y).padStart(4, "0")}-${pad2(m)}-${pad2(d)}T${pad2(hh)}:${pad2(mm)}:${pad2(ss)}${offset}`,
  );
  if (Number.isNaN(dt.getTime())) return null;

  // Reject calendar rollovers such as 2026-02-31 -> 2026-03-03.
  const actual = getMskDateParts(dt);
  if (
    Number(actual.year) !== y ||
    Number(actual.month) !== m ||
    Number(actual.day) !== d
  ) {
    return null;
  }
  return dt;
}

function parseNaiveAsMskDate(str) {
  const trimmed = str.trim();
  const match = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/,
  );
  if (match) {
    const [, year, month, day, hour, minute, second = "00"] = match;
    return buildValidatedMskDate(year, month, day, hour, minute, second);
  }

  const ruDateTimeMatch = trimmed.match(
    /^(\d{2})\.(\d{2})\.(\d{4})[ ,T]+(\d{2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (ruDateTimeMatch) {
    const [, day, month, year, hour, minute, second = "00"] = ruDateTimeMatch;
    return buildValidatedMskDate(year, month, day, hour, minute, second);
  }

  const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const [, year, month, day] = dateOnlyMatch;
    return buildValidatedMskDate(year, month, day, 0, 0, 0);
  }

  const ruDateOnlyMatch = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (ruDateOnlyMatch) {
    const [, day, month, year] = ruDateOnlyMatch;
    return buildValidatedMskDate(year, month, day, 0, 0, 0);
  }

  return null;
}

function normalizeNullableDateTime(val) {
  if (val === undefined || val === null) return null;

  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : formatSqlDateTime(val);
  }

  const str = String(val).trim();
  if (!str) return null;

  if (!hasExplicitTimeZone(str)) {
    const mskDate = parseNaiveAsMskDate(str);
    return mskDate ? formatSqlDateTime(mskDate) : null;
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return formatSqlDateTime(parsed);
  }

  return null;
}

function formatSqlDateTime(date = new Date()) {
  const p = getMskDateParts(date);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

function formatSqlDate(date = new Date()) {
  const p = getMskDateParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

function formatMskDateFromRaw(rawDate) {
  if (!rawDate) return formatSqlDate();
  if (rawDate instanceof Date) {
    return Number.isNaN(rawDate.getTime())
      ? formatSqlDate()
      : formatSqlDate(rawDate);
  }
  const str = String(rawDate).trim();
  if (!str) return formatSqlDate();
  const dateMatch = str.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (dateMatch) {
    return dateMatch[1];
  }
  if (!hasExplicitTimeZone(str)) {
    const mskDate = parseNaiveAsMskDate(str);
    if (mskDate) return formatSqlDate(mskDate);
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime())
    ? formatSqlDate()
    : formatSqlDate(parsed);
}

function normalizeRefuelingItem(item, fallbackDate, tankFuelMap = new Map()) {
  const unit = item.unit === "KG" ? "KG" : "LITERS";
  const quantity =
    item.quantity !== "" && item.quantity != null ? Number(item.quantity) : 0;
  const adblueLiters =
    item.adblueLiters !== "" && item.adblueLiters != null
      ? Number(item.adblueLiters)
      : 0;

  const tankId = extractTankId(item);
  const fuelTypeId =
    item.fuelTypeId || (tankId ? tankFuelMap.get(tankId) || null : null);

  const resolvedRefuelDate = isNonEmpty(item.refuelDate)
    ? formatMskDateFromRaw(item.refuelDate)
    : fallbackDate
      ? formatMskDateFromRaw(fallbackDate)
      : formatSqlDate();

  return {
    refuelDate: resolvedRefuelDate,
    fuelTypeId,
    tankId,
    unit,
    quantity: Number(quantity.toFixed(2)),
    equivalentLiters: calcEquivalentLiters(quantity, unit),
    adblueLiters: Number(adblueLiters.toFixed(2)),
    notes: item.notes ? String(item.notes).trim() : null,
  };
}

function normalizeTankTelemetries(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const result = [];

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const tankId = extractTankId(item);
    if (!tankId || seen.has(tankId)) continue;
    seen.add(tankId);

    const rawStart =
      item.fuelStart !== undefined ? item.fuelStart : item.fuel_start;
    const rawEnd = item.fuelEnd !== undefined ? item.fuelEnd : item.fuel_end;
    const rawConsumption =
      item.fuelConsumption !== undefined
        ? item.fuelConsumption
        : item.fuel_consumption;

    const hasStart =
      rawStart !== "" && rawStart !== undefined && rawStart !== null;
    const hasEnd = rawEnd !== "" && rawEnd !== undefined && rawEnd !== null;
    const hasConsumption =
      rawConsumption !== "" &&
      rawConsumption !== undefined &&
      rawConsumption !== null;

    const fuelStart = hasStart ? Number(Number(rawStart).toFixed(2)) : null;
    const fuelEnd = hasEnd ? Number(Number(rawEnd).toFixed(2)) : null;
    const parsedConsumption = hasConsumption
      ? Number(String(rawConsumption).trim().replace(",", "."))
      : null;
    const fuelConsumption =
      parsedConsumption !== null &&
      Number.isFinite(parsedConsumption) &&
      parsedConsumption >= 0
        ? Number(parsedConsumption.toFixed(2))
        : null;

    if (fuelStart === null && fuelEnd === null && fuelConsumption === null) {
      continue;
    }

    result.push({
      tankId,
      fuelStart,
      fuelEnd,
      fuelConsumption,
    });
  }

  return result;
}

function sumTankField(tankTelemetries, field) {
  const values = tankTelemetries
    .map((t) => t[field])
    .filter((v) => typeof v === "number" && !Number.isNaN(v));
  if (values.length === 0) return null;
  return Number(values.reduce((sum, v) => sum + v, 0).toFixed(2));
}

async function validateRequiredTankTelemetries(
  conn,
  vehicleId,
  tankTelemetries,
  { requireStart = false, requireEnd = false } = {},
) {
  if (!vehicleId || (!requireStart && !requireEnd)) return;
  const [tankRows] = await conn.query(
    `SELECT id, name, tank_number AS tankNumber
     FROM vehicle_tanks
     WHERE vehicle_id = ?
     ORDER BY tank_number ASC`,
    [vehicleId],
  );
  if (!Array.isArray(tankRows) || tankRows.length === 0) return;

  const byTankId = new Map(
    (tankTelemetries || []).map((t) => [String(t.tankId), t]),
  );

  const checkField = (field, stageLabel) => {
    const missing = [];
    for (let i = 0; i < tankRows.length; i++) {
      const vt = tankRows[i];
      const entry = byTankId.get(String(vt.id));
      const val = entry ? entry[field] : null;
      if (val === null || val === undefined) {
        missing.push(vt.name || `Бак ${vt.tankNumber ?? i + 1}`);
      }
    }
    if (missing.length > 0) {
      const err = new Error(
        `Укажите остаток топлива ${stageLabel} для каждого бака машины (можно указать 0): не заполнено — ${missing.join(", ")}`,
      );
      err.statusCode = 400;
      err.code = "TANK_TELEMETRY_REQUIRED";
      throw err;
    }
  };

  if (requireStart) checkField("fuelStart", "при выезде");
  if (requireEnd) checkField("fuelEnd", "при возвращении");
}

function extractTrailerIds(data) {
  if (Array.isArray(data.trailerIds)) {
    const seen = new Set();
    const ids = [];
    for (const item of data.trailerIds) {
      const id =
        typeof item === "string"
          ? item.trim()
          : item?.id || item?.trailerId || "";
      if (id && !seen.has(id)) {
        seen.add(id);
        ids.push(String(id));
      }
    }
    return ids;
  }

  if (Array.isArray(data.trailers)) {
    const seen = new Set();
    const ids = [];
    for (const item of data.trailers) {
      const id =
        typeof item === "string"
          ? item.trim()
          : item?.id || item?.trailerId || "";
      if (id && !seen.has(id)) {
        seen.add(id);
        ids.push(String(id));
      }
    }
    return ids;
  }

  if (data.trailerId !== undefined) {
    return data.trailerId ? [String(data.trailerId)] : [];
  }

  return null;
}

function parseDangerousCargo(val) {
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "number") return val ? 1 : 0;
  if (typeof val === "string") {
    const norm = val.trim().toLowerCase();
    if (norm === "true" || norm === "1" || norm === "yes" || norm === "да") {
      return 1;
    }
    return 0;
  }
  return 0;
}

function formatEmployeeFullName(lastName, firstName, middleName) {
  return `${lastName || ""} ${firstName || ""} ${middleName || ""}`.trim();
}

function buildRoutePoint({
  clientId,
  clientName,
  addressId,
  city,
  address,
  locationText,
}) {
  const manualText = normalizeNullableString(locationText);
  const addrParts = [city, address]
    .filter((v) => isNonEmpty(v))
    .map((v) => String(v).trim());
  const combinedClientAddress = [
    isNonEmpty(clientName) ? String(clientName).trim() : null,
    addrParts.length > 0 ? addrParts.join(", ") : null,
  ]
    .filter(Boolean)
    .join(" — ");

  return {
    clientId: clientId || null,
    clientName: clientName || null,
    addressId: addressId || null,
    city: city || null,
    address: address || null,
    locationText: manualText,
    displayText: manualText || combinedClientAddress || null,
  };
}

function validateWorkflowFields(candidate) {
  const missing = WORKFLOW_REQUIRED_FIELDS.filter(
    (field) => !isNonEmpty(candidate[field]),
  );
  if (missing.length > 0) {
    const labels = missing.map((field) => FIELD_LABELS_RU[field] || field);
    throw new Error(
      `Для проведённого путевого листа обязательно заполнить поля: ${labels.join(", ")}`,
    );
  }
}

class WaybillModel {
  static _baseSelectSql() {
    return `
      SELECT 
        w.*,
        cd.company_name, cd.address as comp_address, cd.phone as comp_phone, cd.ogrn, cd.okud, cd.okpo,
        v.brand_model as vehicle_brand, v.license_plate as vehicle_plate,
        t.brand_model as trailer_brand, t.license_plate as trailer_plate, t.garage_number as trailer_garage_number, t.payload_capacity,
        e.first_name, e.last_name, e.middle_name, e.tab_number, e.snils as driver_snils,
        dl.id as driver_license_id, dl.license_number as driver_license_number,
        dl.issue_date as driver_license_issue_date, dl.expiry_date as driver_license_expiry_date,
        disp.first_name as disp_first_name, disp.last_name as disp_last_name, disp.middle_name as disp_middle_name, disp.tab_number as disp_tab_number,
        mech.first_name as mech_first_name, mech.last_name as mech_last_name, mech.middle_name as mech_middle_name, mech.tab_number as mech_tab_number,
        dc.name as dep_client_name, da.address as dep_address_text, da.city as dep_city,
        destc.name as dest_client_name, desta.address as dest_address_text, desta.city as dest_city,
        ct.text as communication_type_name,
        tt.text as transport_type_name,
        oom.text as owner_mark_name
      FROM waybills w
      LEFT JOIN company_details cd ON w.company_details_id = cd.id
      LEFT JOIN vehicles v ON w.vehicle_id = v.id
      LEFT JOIN trailers t ON w.trailer_id = t.id
      LEFT JOIN employees e ON w.employee_id = e.id
      LEFT JOIN driver_licenses dl ON dl.employee_id = e.id
      LEFT JOIN employees disp ON w.dispatcher_id = disp.id
      LEFT JOIN employees mech ON w.mechanic_id = mech.id
      LEFT JOIN clients dc ON w.departure_client_id = dc.id
      LEFT JOIN client_addresses da ON w.departure_address_id = da.id
      LEFT JOIN clients destc ON w.destination_client_id = destc.id
      LEFT JOIN client_addresses desta ON w.destination_address_id = desta.id
      LEFT JOIN communication_types ct ON w.communication_type_id = ct.id
      LEFT JOIN transport_types tt ON w.transport_type_id = tt.id
      LEFT JOIN owner_org_marks oom ON w.owner_mark_id = oom.id
    `;
  }

  static async getNextWaybillNumber(conn = db) {
    const [rows] = await conn.query(
      `
      SELECT waybill_number
      FROM waybills
      WHERE waybill_number IS NOT NULL
        AND waybill_number NOT LIKE 'DRAFT-%'
        AND waybill_number REGEXP '^[0-9]+$'
      ORDER BY CAST(waybill_number AS UNSIGNED) DESC
      LIMIT 1
      `,
    );

    const lastNum = rows[0]?.waybill_number
      ? Number(rows[0].waybill_number)
      : 0;
    const nextNum = Number.isFinite(lastNum) && lastNum >= 0 ? lastNum + 1 : 1;
    return String(nextNum).padStart(4, "0");
  }

  static async _loadLicenseCategoriesByLicenseIds(licenseIds) {
    const validIds = [...new Set((licenseIds || []).filter(Boolean))];
    if (validIds.length === 0) return new Map();

    const placeholders = validIds.map(() => "?").join(", ");
    try {
      const [rows] = await db.query(
        `
        SELECT dlc.driver_license_id AS licenseId, lc.id, lc.code, lc.description
        FROM driver_license_categories dlc
        JOIN license_categories lc ON dlc.category_id = lc.id
        WHERE dlc.driver_license_id IN (${placeholders})
        ORDER BY lc.code ASC
        `,
        validIds,
      );

      const map = new Map();
      for (const row of rows) {
        if (!map.has(row.licenseId)) {
          map.set(row.licenseId, []);
        }
        map.get(row.licenseId).push({
          id: row.id,
          code: row.code,
          description: row.description,
        });
      }
      return map;
    } catch (err) {
      if (err?.code === "ER_NO_SUCH_TABLE") {
        return new Map();
      }
      throw err;
    }
  }

  static async _loadVehicleTanksByVehicleIds(vehicleIds) {
    const validIds = [...new Set((vehicleIds || []).filter(Boolean))];
    if (validIds.length === 0) return new Map();

    const placeholders = validIds.map(() => "?").join(", ");
    try {
      const [rows] = await db.query(
        `
        SELECT
          vt.id,
          vt.vehicle_id AS vehicleId,
          vt.fuel_type_id AS fuelTypeId,
          vt.tank_number AS tankNumber,
          vt.name,
          vt.capacity_liters AS capacityLiters,
          vt.fuel_consumption AS fuelConsumption,
          ft.name AS ft_name,
          ft.description AS ft_desc
        FROM vehicle_tanks vt
        LEFT JOIN fuel_types ft ON vt.fuel_type_id = ft.id
        WHERE vt.vehicle_id IN (${placeholders})
        ORDER BY vt.tank_number ASC, vt.created_at ASC
        `,
        validIds,
      );

      const map = new Map();
      for (const tr of rows) {
        if (!map.has(tr.vehicleId)) {
          map.set(tr.vehicleId, []);
        }
        map.get(tr.vehicleId).push({
          id: tr.id,
          tankNumber: Number(tr.tankNumber),
          name: tr.name,
          capacityLiters: Number(tr.capacityLiters ?? 0),
          fuelConsumption:
            tr.fuelConsumption !== null && tr.fuelConsumption !== undefined
              ? Number(tr.fuelConsumption)
              : null,
          fuelTypeId: tr.fuelTypeId || null,
          fuelType: tr.fuelTypeId
            ? {
                id: tr.fuelTypeId,
                name: tr.ft_name,
                description: tr.ft_desc,
              }
            : null,
        });
      }
      return map;
    } catch (err) {
      if (err?.code === "ER_NO_SUCH_TABLE") {
        return new Map();
      }
      throw err;
    }
  }

  static async _loadTankFuelMap(refuelings = [], conn = db) {
    const tankIds = [
      ...new Set(refuelings.map((r) => extractTankId(r)).filter(Boolean)),
    ];
    if (tankIds.length === 0) return new Map();

    const placeholders = tankIds.map(() => "?").join(", ");
    const [rows] = await conn.query(
      `SELECT id, fuel_type_id AS fuelTypeId FROM vehicle_tanks WHERE id IN (${placeholders})`,
      tankIds,
    );

    const map = new Map();
    for (const row of rows) {
      map.set(String(row.id), row.fuelTypeId || null);
    }
    return map;
  }

  static async _loadTankTelemetriesByWaybillIds(waybillIds) {
    if (!Array.isArray(waybillIds) || waybillIds.length === 0) {
      return new Map();
    }
    const placeholders = waybillIds.map(() => "?").join(", ");
    try {
      const [rows] = await db.query(
        `
        SELECT
          wtt.id,
          wtt.waybill_id AS waybillId,
          wtt.tank_id AS tankId,
          wtt.fuel_start AS fuelStart,
          wtt.fuel_end AS fuelEnd,
          wtt.fuel_consumption AS customFuelConsumption,
          vt.tank_number AS tankNumber,
          vt.name AS tankName,
          vt.capacity_liters AS capacityLiters,
          vt.fuel_consumption AS defaultFuelConsumption,
          COALESCE(wtt.fuel_consumption, vt.fuel_consumption) AS fuelConsumption,
          vt.fuel_type_id AS fuelTypeId,
          ft.name AS fuelTypeName,
          ft.description AS fuelTypeDescription
        FROM waybill_tank_telemetries wtt
        INNER JOIN vehicle_tanks vt ON wtt.tank_id = vt.id
        LEFT JOIN fuel_types ft ON vt.fuel_type_id = ft.id
        WHERE wtt.waybill_id IN (${placeholders})
        ORDER BY vt.tank_number ASC, vt.created_at ASC
        `,
        waybillIds,
      );

      const map = new Map();
      for (const row of rows) {
        if (!map.has(row.waybillId)) {
          map.set(row.waybillId, []);
        }
        map.get(row.waybillId).push({
          id: row.id,
          tankId: row.tankId,
          tankNumber: row.tankNumber,
          name: row.tankName,
          capacityLiters:
            row.capacityLiters != null ? Number(row.capacityLiters) : null,
          fuelConsumption:
            row.fuelConsumption != null ? Number(row.fuelConsumption) : null,
          customFuelConsumption:
            row.customFuelConsumption != null
              ? Number(row.customFuelConsumption)
              : null,
          defaultFuelConsumption:
            row.defaultFuelConsumption != null
              ? Number(row.defaultFuelConsumption)
              : null,
          fuelTypeId: row.fuelTypeId || null,
          fuelType: row.fuelTypeId
            ? {
                id: row.fuelTypeId,
                name: row.fuelTypeName,
                description: row.fuelTypeDescription,
              }
            : null,
          fuelStart: row.fuelStart != null ? Number(row.fuelStart) : null,
          fuelEnd: row.fuelEnd != null ? Number(row.fuelEnd) : null,
        });
      }
      return map;
    } catch (err) {
      if (err?.code === "ER_NO_SUCH_TABLE") {
        return new Map();
      }
      throw err;
    }
  }

  static async _syncTankTelemetries(conn, waybillId, items) {
    await conn.query(
      "DELETE FROM waybill_tank_telemetries WHERE waybill_id = ?",
      [waybillId],
    );

    for (const item of items) {
      await conn.query(
        `
        INSERT INTO waybill_tank_telemetries (id, waybill_id, tank_id, fuel_start, fuel_end, fuel_consumption)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
        [
          randomUUID(),
          waybillId,
          item.tankId,
          item.fuelStart,
          item.fuelEnd,
          item.fuelConsumption ?? null,
        ],
      );
    }
  }

  static async _loadRefuelingsByWaybillIds(waybillIds) {
    const placeholders = waybillIds.map(() => "?").join(", ");
    try {
      const [refRows] = await db.query(
        `
        SELECT 
          wr.id, wr.waybill_id AS waybillId, wr.refuel_date AS refuelDate,
          wr.fuel_type_id AS fuelTypeId, wr.tank_id AS tankId,
          wr.unit, wr.quantity,
          wr.equivalent_liters AS equivalentLiters,
          wr.adblue_liters AS adblueLiters, wr.notes, wr.created_at AS createdAt,
          ft.name AS ft_name, ft.description AS ft_desc,
          vt.tank_number AS vt_tankNumber, vt.name AS vt_name,
          vt.capacity_liters AS vt_capacityLiters, vt.fuel_consumption AS vt_fuelConsumption
        FROM waybill_refuelings wr
        LEFT JOIN fuel_types ft ON wr.fuel_type_id = ft.id
        LEFT JOIN vehicle_tanks vt ON wr.tank_id = vt.id
        WHERE wr.waybill_id IN (${placeholders})
        ORDER BY wr.refuel_date ASC, wr.created_at ASC
        `,
        waybillIds,
      );

      const map = new Map();
      for (const rr of refRows) {
        if (!map.has(rr.waybillId)) {
          map.set(rr.waybillId, []);
        }
        map.get(rr.waybillId).push(this._formatRefuelingRow(rr));
      }
      return map;
    } catch (err) {
      if (err?.code === "ER_NO_SUCH_TABLE") {
        return new Map();
      }
      throw err;
    }
  }

  static async _loadTrailersByWaybillIds(waybillIds) {
    if (!Array.isArray(waybillIds) || waybillIds.length === 0) {
      return new Map();
    }
    const placeholders = waybillIds.map(() => "?").join(", ");
    try {
      const [rows] = await db.query(
        `
        SELECT
          wt.waybill_id AS waybillId,
          t.id,
          t.brand_model AS brandModel,
          t.license_plate AS licensePlate,
          t.garage_number AS garageNumber,
          t.payload_capacity AS payloadCapacity
        FROM waybill_trailers wt
        INNER JOIN trailers t ON wt.trailer_id = t.id
        WHERE wt.waybill_id IN (${placeholders})
        ORDER BY wt.sort_order ASC, wt.created_at ASC
        `,
        waybillIds,
      );

      const map = new Map();
      for (const row of rows) {
        if (!map.has(row.waybillId)) {
          map.set(row.waybillId, []);
        }
        map.get(row.waybillId).push({
          id: row.id,
          brandModel: row.brandModel,
          licensePlate: row.licensePlate,
          garageNumber: row.garageNumber,
          payloadCapacity: row.payloadCapacity,
        });
      }
      return map;
    } catch (err) {
      if (err?.code === "ER_NO_SUCH_TABLE") {
        return new Map();
      }
      throw err;
    }
  }

  static async _syncWaybillTrailers(conn, waybillId, trailerIds) {
    await conn.query("DELETE FROM waybill_trailers WHERE waybill_id = ?", [
      waybillId,
    ]);

    for (let i = 0; i < trailerIds.length; i++) {
      await conn.query(
        `
        INSERT INTO waybill_trailers (id, waybill_id, trailer_id, sort_order)
        VALUES (?, ?, ?, ?)
        `,
        [randomUUID(), waybillId, trailerIds[i], i],
      );
    }
  }

  static _buildListFilters(filters = {}, { includeStatus = true } = {}) {
    const { vehicleId, closed, status, month, includeDrafts, search } = filters;

    const whereClauses = [];
    const params = [];

    if (vehicleId) {
      whereClauses.push("w.vehicle_id = ?");
      params.push(vehicleId);
    }

    if (includeStatus) {
      if (status && status !== "ALL") {
        if (String(status).toUpperCase() === "ACTIVE") {
          whereClauses.push(
            "w.status IN ('DRAFT', 'CREATED', 'IN_PROGRESS')",
          );
        } else {
          const normalizedStatus = normalizeStatus(status, "");
          if (normalizedStatus) {
            whereClauses.push("w.status = ?");
            params.push(normalizedStatus);
          }
        }
      } else if (closed === true || closed === "true" || closed === "1") {
        whereClauses.push("w.status IN ('CLOSED', 'COMPLETED')");
      } else if (closed === false || closed === "false" || closed === "0") {
        whereClauses.push(
          "w.status NOT IN ('DRAFT', 'CLOSED', 'COMPLETED', 'CANCELLED')",
        );
      } else if (
        includeDrafts !== true &&
        includeDrafts !== "true" &&
        includeDrafts !== "1"
      ) {
        whereClauses.push("w.status <> 'DRAFT'");
      }
    } else if (
      includeDrafts !== true &&
      includeDrafts !== "true" &&
      includeDrafts !== "1"
    ) {
      whereClauses.push("w.status <> 'DRAFT'");
    }

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      whereClauses.push("DATE_FORMAT(w.issue_date, '%Y-%m') = ?");
      params.push(month);
    }

    const q = typeof search === "string" ? search.trim() : "";
    if (q) {
      const like = `%${q}%`;
      const qLower = q.toLowerCase();
      const searchParts = [
        "w.waybill_number LIKE ?",
        "w.accounting_number LIKE ?",
        "w.series LIKE ?",
        "w.cargo_description LIKE ?",
        "v.license_plate LIKE ?",
        "v.brand_model LIKE ?",
        "t.license_plate LIKE ?",
        "t.brand_model LIKE ?",
        `EXISTS (
          SELECT 1
          FROM waybill_trailers wt
          JOIN trailers wt_tr ON wt.trailer_id = wt_tr.id
          WHERE wt.waybill_id = w.id
            AND (wt_tr.license_plate LIKE ? OR wt_tr.brand_model LIKE ?)
        )`,
        "CONCAT_WS(' ', e.last_name, e.first_name, e.middle_name) LIKE ?",
        "CONCAT_WS(' ', disp.last_name, disp.first_name, disp.middle_name) LIKE ?",
        "CONCAT_WS(' ', mech.last_name, mech.first_name, mech.middle_name) LIKE ?",
        "dc.name LIKE ?",
        "destc.name LIKE ?",
        "w.departure_location_text LIKE ?",
        "w.destination_location_text LIKE ?",
      ];
      for (let i = 0; i < 17; i++) {
        params.push(like);
      }
      if ("опасный груз".includes(qLower) || "допог".includes(qLower)) {
        searchParts.push("w.is_dangerous_cargo = 1");
      }
      if ("черновик".includes(qLower)) {
        searchParts.push("w.status = 'DRAFT'");
      }
      whereClauses.push(`(${searchParts.join(" OR ")})`);
    }

    const whereSql =
      whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
    return { whereSql, params };
  }

  static _buildListOrderSql(sortDir) {
    const dir = String(sortDir || "").toLowerCase() === "asc" ? "ASC" : "DESC";
    return `ORDER BY COALESCE(w.issue_date, w.created_at) ${dir}, w.created_at ${dir}, w.waybill_number ${dir}`;
  }

  static async _hydrateWaybillRows(rows) {
    if (!rows || rows.length === 0) {
      return [];
    }

    const waybillIds = rows.map((r) => r.id);
    const licenseIds = rows.map((r) => r.driver_license_id).filter(Boolean);
    const vehicleIds = rows.map((r) => r.vehicle_id).filter(Boolean);
    const [
      refuelingsByWaybill,
      trailersByWaybill,
      categoriesByLicense,
      tankTelemetriesByWaybill,
      vehicleTanksByVehicle,
    ] = await Promise.all([
      this._loadRefuelingsByWaybillIds(waybillIds),
      this._loadTrailersByWaybillIds(waybillIds),
      this._loadLicenseCategoriesByLicenseIds(licenseIds),
      this._loadTankTelemetriesByWaybillIds(waybillIds),
      this._loadVehicleTanksByVehicleIds(vehicleIds),
    ]);

    return rows.map((r) =>
      this._formatRow(
        r,
        refuelingsByWaybill.get(r.id) || [],
        trailersByWaybill.get(r.id) || [],
        r.driver_license_id
          ? categoriesByLicense.get(r.driver_license_id) || []
          : [],
        tankTelemetriesByWaybill.get(r.id) || [],
        r.vehicle_id ? vehicleTanksByVehicle.get(r.vehicle_id) || [] : [],
      ),
    );
  }

  static async getAll(filters = {}) {
    const { whereSql, params } = this._buildListFilters(filters, {
      includeStatus: true,
    });
    const orderSql = this._buildListOrderSql(filters.sortDir);

    const [rows] = await db.query(
      `
      ${this._baseSelectSql()}
      ${whereSql}
      ${orderSql}
      `,
      params,
    );

    return this._hydrateWaybillRows(rows);
  }

  static async getPaginated(filters = {}) {
    const showAll =
      String(filters.limit || "").toLowerCase() === "all" ||
      Number(filters.limit) === -1;
    const parsedPage = Number.parseInt(filters.page, 10);
    const parsedLimit = Number.parseInt(filters.limit, 10);
    const page =
      !showAll && Number.isFinite(parsedPage) && parsedPage > 0
        ? parsedPage
        : 1;
    const limit = showAll
      ? null
      : Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 500)
        : 25;
    const offset = limit ? (page - 1) * limit : 0;

    const { whereSql, params } = this._buildListFilters(filters, {
      includeStatus: true,
    });
    const { whereSql: statsWhereSql, params: statsParams } =
      this._buildListFilters(filters, { includeStatus: false });
    const orderSql = this._buildListOrderSql(filters.sortDir);

    const statsJoinSql = `
      FROM waybills w
      LEFT JOIN vehicles v ON w.vehicle_id = v.id
      LEFT JOIN trailers t ON w.trailer_id = t.id
      LEFT JOIN employees e ON w.employee_id = e.id
      LEFT JOIN employees disp ON w.dispatcher_id = disp.id
      LEFT JOIN employees mech ON w.mechanic_id = mech.id
      LEFT JOIN clients dc ON w.departure_client_id = dc.id
      LEFT JOIN clients destc ON w.destination_client_id = destc.id
    `;

    const [[countRows], [statsRows], [rows]] = await Promise.all([
      db.query(
        `SELECT COUNT(*) AS total ${statsJoinSql} ${whereSql}`,
        params,
      ),
      db.query(
        `
        SELECT
          COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN w.status IN ('DRAFT', 'CREATED', 'IN_PROGRESS') THEN 1 ELSE 0 END), 0) AS active,
          COALESCE(SUM(CASE WHEN w.status IN ('CLOSED', 'COMPLETED') THEN 1 ELSE 0 END), 0) AS closed
        ${statsJoinSql}
        ${statsWhereSql}
        `,
        statsParams,
      ),
      db.query(
        `
        ${this._baseSelectSql()}
        ${whereSql}
        ${orderSql}
        ${limit !== null ? "LIMIT ? OFFSET ?" : ""}
        `,
        limit !== null ? [...params, limit, offset] : params,
      ),
    ]);

    const total = Number(countRows[0]?.total || 0);
    const totalPages = limit ? Math.max(1, Math.ceil(total / limit)) : 1;
    const items = await this._hydrateWaybillRows(rows);

    return {
      items,
      total,
      page,
      limit: limit ?? -1,
      totalPages,
      stats: {
        total: Number(statsRows[0]?.total || 0),
        active: Number(statsRows[0]?.active || 0),
        closed: Number(statsRows[0]?.closed || 0),
      },
    };
  }

  static async getById(id) {
    const [rows] = await db.query(
      `
      ${this._baseSelectSql()}
      WHERE w.id = ?
      `,
      [id],
    );

    if (!rows[0]) return null;

    const waybillIds = [id];
    const licenseIds = rows[0].driver_license_id
      ? [rows[0].driver_license_id]
      : [];
    const vehicleIds = rows[0].vehicle_id ? [rows[0].vehicle_id] : [];
    const [
      refuelingsByWaybill,
      trailersByWaybill,
      categoriesByLicense,
      tankTelemetriesByWaybill,
      vehicleTanksByVehicle,
    ] = await Promise.all([
      this._loadRefuelingsByWaybillIds(waybillIds),
      this._loadTrailersByWaybillIds(waybillIds),
      this._loadLicenseCategoriesByLicenseIds(licenseIds),
      this._loadTankTelemetriesByWaybillIds(waybillIds),
      this._loadVehicleTanksByVehicleIds(vehicleIds),
    ]);

    return this._formatRow(
      rows[0],
      refuelingsByWaybill.get(id) || [],
      trailersByWaybill.get(id) || [],
      rows[0].driver_license_id
        ? categoriesByLicense.get(rows[0].driver_license_id) || []
        : [],
      tankTelemetriesByWaybill.get(id) || [],
      rows[0].vehicle_id
        ? vehicleTanksByVehicle.get(rows[0].vehicle_id) || []
        : [],
    );
  }

  static async create(data) {
    const id = data._restoreId ? String(data._restoreId) : randomUUID();
    const status = normalizeStatus(data.status, "CREATED");
    const isDraft = status === DRAFT_STATUS;

    const rawIssueDate =
      data.issueDate !== undefined ? data.issueDate : data.issue_date;
    const rawPlannedStart = data.plannedStartAt ?? data.planned_start_at;
    const rawPlannedEnd = data.plannedEndAt ?? data.planned_end_at;
    const rawActualStart = data.actualStartAt ?? data.actual_start_at;
    const rawActualEnd = data.actualEndAt ?? data.actual_end_at;
    const rawPreTripMedical =
      data.preTripMedicalAt ?? data.pre_trip_medical_at;
    const rawPostTripMedical =
      data.postTripMedicalAt ?? data.post_trip_medical_at;

    const parsedIssueDate = normalizeNullableDateTime(rawIssueDate);
    if (isNonEmpty(rawIssueDate) && !parsedIssueDate) {
      throw new Error("Некорректный формат даты и времени выдачи");
    }

    const parsedPlannedStart = normalizeNullableDateTime(rawPlannedStart);
    if (isNonEmpty(rawPlannedStart) && !parsedPlannedStart) {
      throw new Error("Некорректный формат планового времени выезда");
    }

    const parsedPlannedEnd = normalizeNullableDateTime(rawPlannedEnd);
    if (isNonEmpty(rawPlannedEnd) && !parsedPlannedEnd) {
      throw new Error("Некорректный формат планового времени возвращения");
    }

    const actualStartAt = normalizeNullableDateTime(rawActualStart);
    if (isNonEmpty(rawActualStart) && !actualStartAt) {
      throw new Error("Некорректный формат фактического времени выезда");
    }

    const actualEndAt = normalizeNullableDateTime(rawActualEnd);
    if (isNonEmpty(rawActualEnd) && !actualEndAt) {
      throw new Error("Некорректный формат фактического времени возвращения");
    }

    const preTripMedicalAt = normalizeNullableDateTime(rawPreTripMedical);
    if (isNonEmpty(rawPreTripMedical) && !preTripMedicalAt) {
      throw new Error("Некорректный формат времени предрейсового медосмотра");
    }

    const postTripMedicalAt = normalizeNullableDateTime(rawPostTripMedical);
    if (isNonEmpty(rawPostTripMedical) && !postTripMedicalAt) {
      throw new Error("Некорректный формат времени послерейсового медосмотра");
    }

    const nowSql = formatSqlDateTime();
    const issueDateValue = parsedIssueDate || (isDraft ? nowSql : null);

    const plannedStartAt =
      parsedPlannedStart || (isDraft ? issueDateValue || nowSql : null);
    const plannedEndAt =
      parsedPlannedEnd || (isDraft ? plannedStartAt || nowSql : null);

    const rawAccountingNumber =
      data.accountingNumber !== undefined
        ? data.accountingNumber
        : data.accounting_number;
    const accountingNumberValue =
      rawAccountingNumber !== undefined
        ? normalizeNullableString(rawAccountingNumber)
        : null;

    const rawCargoDescription =
      data.cargoDescription !== undefined
        ? data.cargoDescription
        : data.cargo_description;
    const cargoDescriptionValue =
      rawCargoDescription !== undefined
        ? normalizeNullableString(rawCargoDescription)
        : null;

    const rawDepartureLocationText =
      data.departureLocationText !== undefined
        ? data.departureLocationText
        : data.departure_location_text;
    const departureLocationTextValue =
      rawDepartureLocationText !== undefined
        ? normalizeNullableString(rawDepartureLocationText)
        : null;

    const rawDestinationLocationText =
      data.destinationLocationText !== undefined
        ? data.destinationLocationText
        : data.destination_location_text;
    const destinationLocationTextValue =
      rawDestinationLocationText !== undefined
        ? normalizeNullableString(rawDestinationLocationText)
        : null;

    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();

      const generatedWaybillNumber = data._restoreWaybillNumber
        ? String(data._restoreWaybillNumber)
        : isDraft
          ? `DRAFT-${id.slice(0, 8).toUpperCase()}`
          : await this.getNextWaybillNumber(conn);

      if (!isDraft) {
        validateWorkflowFields({
          waybillNumber: generatedWaybillNumber,
          issueDate: issueDateValue,
          vehicleId: data.vehicleId,
          employeeId: data.employeeId,
          plannedStartAt,
          plannedEndAt,
        });
      }

      const hasRefuelings = Array.isArray(data.refuelings);
      const rawRefs = hasRefuelings
        ? data.refuelings.filter(
            (r) =>
              r &&
              (Number(r.quantity) > 0 ||
                Number(r.adblueLiters) > 0 ||
                r.fuelTypeId ||
                extractTankId(r)),
          )
        : [];

      const tankFuelMap = await this._loadTankFuelMap(rawRefs, conn);
      const refuelFallbackDate = formatMskDateFromRaw(issueDateValue);
      const normalizedRefs = rawRefs.map((r) =>
        normalizeRefuelingItem(r, refuelFallbackDate, tankFuelMap),
      );

      const totalFuelGiven = hasRefuelings
        ? Number(
            normalizedRefs
              .reduce((sum, r) => sum + r.equivalentLiters, 0)
              .toFixed(2),
          )
        : normalizeNullableNumber(data.fuelGiven);

      const rawTankTelemetries =
        data.tankTelemetries !== undefined
          ? data.tankTelemetries
          : data.tank_telemetries;
      const normalizedTankTelemetries =
        normalizeTankTelemetries(rawTankTelemetries);

      if (!isDraft && Array.isArray(rawTankTelemetries) && !data._restoreId) {
        await validateRequiredTankTelemetries(
          conn,
          data.vehicleId,
          normalizedTankTelemetries,
          {
            requireStart: true,
            requireEnd: status === "CLOSED",
          },
        );
      }

      const resolvedFuelStart =
        data.fuelStart !== undefined && data.fuelStart !== ""
          ? normalizeNullableNumber(data.fuelStart)
          : sumTankField(normalizedTankTelemetries, "fuelStart");

      const resolvedFuelEnd =
        data.fuelEnd !== undefined && data.fuelEnd !== ""
          ? normalizeNullableNumber(data.fuelEnd)
          : sumTankField(normalizedTankTelemetries, "fuelEnd");

      const resolvedAdblueEnd = normalizeNullableNumber(
        data.adblueEnd !== undefined ? data.adblueEnd : data.adblue_end,
      );

      const requestedTrailerIds = extractTrailerIds(data) || [];
      const primaryTrailerId = requestedTrailerIds[0] || null;

      const dispatcherId =
        data.dispatcherId !== undefined
          ? data.dispatcherId
          : data.dispatcher_id;
      const mechanicId =
        data.mechanicId !== undefined ? data.mechanicId : data.mechanic_id;
      const dangerousRaw =
        data.isDangerousCargo !== undefined
          ? data.isDangerousCargo
          : data.is_dangerous_cargo;

      const startOdometer = normalizeNullableNumber(
        data.startOdometer ?? data.start_odometer,
      );
      const endOdometer = normalizeNullableNumber(
        data.endOdometer ?? data.end_odometer,
      );

      const insertValuesBase = [
        id,
        accountingNumberValue,
        data.series || null,
        issueDateValue,
        plannedStartAt,
        plannedEndAt,
        actualStartAt,
        actualEndAt,
        preTripMedicalAt,
        postTripMedicalAt,
        data.companyDetailsId || null,
        data.vehicleId || null,
        primaryTrailerId,
        data.employeeId || null,
        dispatcherId || null,
        mechanicId || null,
        data.departureClientId || null,
        data.departureAddressId || null,
        departureLocationTextValue,
        data.destinationClientId || null,
        data.destinationAddressId || null,
        destinationLocationTextValue,
        data.communicationTypeId || null,
        data.transportTypeId || null,
        data.ownerMarkId || null,
        parseDangerousCargo(dangerousRaw),
        cargoDescriptionValue,
        startOdometer,
        endOdometer,
        resolvedFuelStart,
        totalFuelGiven,
        resolvedFuelEnd,
        resolvedAdblueEnd,
        status,
      ];

      let inserted = false;
      let attemptNumber = generatedWaybillNumber;

      for (
        let attempt = 0;
        attempt < MAX_NUMBER_GENERATION_ATTEMPTS;
        attempt++
      ) {
        if (attempt > 0) {
          attemptNumber = isDraft
            ? `DRAFT-${randomUUID().slice(0, 8).toUpperCase()}`
            : await this.getNextWaybillNumber(conn);
        }

        try {
          await conn.query(
            `INSERT INTO waybills (
              id, waybill_number, accounting_number, series, issue_date,
              planned_start_at, planned_end_at, actual_start_at, actual_end_at,
              pre_trip_medical_at, post_trip_medical_at,
              company_details_id,
              vehicle_id, trailer_id, employee_id, dispatcher_id, mechanic_id,
              departure_client_id, departure_address_id, departure_location_text,
              destination_client_id, destination_address_id, destination_location_text,
              communication_type_id, transport_type_id, owner_mark_id,
              is_dangerous_cargo, cargo_description,
              start_odometer, end_odometer, fuel_start, fuel_given, fuel_end, adblue_end, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [insertValuesBase[0], attemptNumber, ...insertValuesBase.slice(1)],
          );
          inserted = true;
          break;
        } catch (insertErr) {
          if (
            isWaybillNumberDuplicateError(insertErr) &&
            attempt < MAX_NUMBER_GENERATION_ATTEMPTS - 1
          ) {
            continue;
          }
          throw insertErr;
        }
      }

      if (!inserted) {
        throw new Error(
          "Не удалось сгенерировать уникальный номер путевого листа",
        );
      }

      if (requestedTrailerIds.length > 0) {
        await this._syncWaybillTrailers(conn, id, requestedTrailerIds);
      }

      if (normalizedTankTelemetries.length > 0) {
        await this._syncTankTelemetries(conn, id, normalizedTankTelemetries);
      }

      for (const ref of normalizedRefs) {
        await conn.query(
          `INSERT INTO waybill_refuelings (
            id, waybill_id, refuel_date, fuel_type_id, tank_id, unit, quantity, equivalent_liters, adblue_liters, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            randomUUID(),
            id,
            ref.refuelDate,
            ref.fuelTypeId,
            ref.tankId,
            ref.unit,
            ref.quantity,
            ref.equivalentLiters,
            ref.adblueLiters,
            ref.notes,
          ],
        );
      }

      await conn.commit();
      return this.getById(id);
    } catch (err) {
      await conn.rollback();
      throw formatDuplicateError(err);
    } finally {
      conn.release();
    }
  }

  static async update(id, data) {
    const existing = await this.getById(id);
    if (!existing) return null;

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const fields = [];
      const params = [];

      const mapping = {
        accountingNumber: "accounting_number",
        series: "series",
        issueDate: "issue_date",
        plannedStartAt: "planned_start_at",
        plannedEndAt: "planned_end_at",
        actualStartAt: "actual_start_at",
        actualEndAt: "actual_end_at",
        preTripMedicalAt: "pre_trip_medical_at",
        postTripMedicalAt: "post_trip_medical_at",
        companyDetailsId: "company_details_id",
        vehicleId: "vehicle_id",
        trailerId: "trailer_id",
        employeeId: "employee_id",
        dispatcherId: "dispatcher_id",
        mechanicId: "mechanic_id",
        departureClientId: "departure_client_id",
        departureAddressId: "departure_address_id",
        departureLocationText: "departure_location_text",
        destinationClientId: "destination_client_id",
        destinationAddressId: "destination_address_id",
        destinationLocationText: "destination_location_text",
        communicationTypeId: "communication_type_id",
        transportTypeId: "transport_type_id",
        ownerMarkId: "owner_mark_id",
        isDangerousCargo: "is_dangerous_cargo",
        cargoDescription: "cargo_description",
        startOdometer: "start_odometer",
        endOdometer: "end_odometer",
        fuelStart: "fuel_start",
        fuelGiven: "fuel_given",
        fuelEnd: "fuel_end",
        adblueEnd: "adblue_end",
        status: "status",
      };

      const payload = { ...data };
      delete payload.waybillNumber;
      delete payload.waybill_number;

      if (payload.issueDate === undefined && payload.issue_date !== undefined) {
        payload.issueDate = payload.issue_date;
      }

      if (
        payload.startOdometer === undefined &&
        payload.start_odometer !== undefined
      ) {
        payload.startOdometer = payload.start_odometer;
      }
      if (
        payload.endOdometer === undefined &&
        payload.end_odometer !== undefined
      ) {
        payload.endOdometer = payload.end_odometer;
      }
      if (payload.startOdometer !== undefined) {
        payload.startOdometer = normalizeNullableNumber(payload.startOdometer);
      }
      if (payload.endOdometer !== undefined) {
        payload.endOdometer = normalizeNullableNumber(payload.endOdometer);
      }

      if (payload.adblueEnd === undefined && payload.adblue_end !== undefined) {
        payload.adblueEnd = payload.adblue_end;
      }
      if (payload.adblueEnd !== undefined) {
        payload.adblueEnd = normalizeNullableNumber(payload.adblueEnd);
      }

      if (
        payload.accountingNumber === undefined &&
        payload.accounting_number !== undefined
      ) {
        payload.accountingNumber = payload.accounting_number;
      }
      if (payload.accountingNumber !== undefined) {
        payload.accountingNumber = normalizeNullableString(
          payload.accountingNumber,
        );
      }

      if (
        payload.cargoDescription === undefined &&
        payload.cargo_description !== undefined
      ) {
        payload.cargoDescription = payload.cargo_description;
      }
      if (payload.cargoDescription !== undefined) {
        payload.cargoDescription = normalizeNullableString(
          payload.cargoDescription,
        );
      }

      if (
        payload.departureLocationText === undefined &&
        payload.departure_location_text !== undefined
      ) {
        payload.departureLocationText = payload.departure_location_text;
      }
      if (payload.departureLocationText !== undefined) {
        payload.departureLocationText = normalizeNullableString(
          payload.departureLocationText,
        );
      }

      if (
        payload.destinationLocationText === undefined &&
        payload.destination_location_text !== undefined
      ) {
        payload.destinationLocationText = payload.destination_location_text;
      }
      if (payload.destinationLocationText !== undefined) {
        payload.destinationLocationText = normalizeNullableString(
          payload.destinationLocationText,
        );
      }

      if (payload.status !== undefined) {
        payload.status = normalizeStatus(payload.status, existing.status);
      }
      const nextStatus = payload.status ?? existing.status;
      const isNextDraft = nextStatus === DRAFT_STATUS;

      if (
        payload.plannedStartAt === undefined &&
        payload.planned_start_at !== undefined
      ) {
        payload.plannedStartAt = payload.planned_start_at;
      }
      if (
        payload.plannedEndAt === undefined &&
        payload.planned_end_at !== undefined
      ) {
        payload.plannedEndAt = payload.planned_end_at;
      }
      if (
        payload.actualStartAt === undefined &&
        payload.actual_start_at !== undefined
      ) {
        payload.actualStartAt = payload.actual_start_at;
      }
      if (
        payload.actualEndAt === undefined &&
        payload.actual_end_at !== undefined
      ) {
        payload.actualEndAt = payload.actual_end_at;
      }

      if (payload.issueDate !== undefined) {
        const rawIssue = payload.issueDate;
        const normalizedIssue = normalizeNullableDateTime(rawIssue);
        if (isNonEmpty(rawIssue) && !normalizedIssue) {
          throw new Error("Некорректный формат даты и времени выдачи");
        }
        if (!normalizedIssue && !isNextDraft) {
          throw new Error("Дата выдачи не может быть пустой");
        }
        payload.issueDate =
          normalizedIssue ||
          normalizeNullableDateTime(existing.issueDate) ||
          formatSqlDateTime();
      }

      if (payload.plannedStartAt !== undefined) {
        const rawVal = payload.plannedStartAt;
        const normalized = normalizeNullableDateTime(rawVal);
        if (isNonEmpty(rawVal) && !normalized) {
          throw new Error("Некорректный формат планового времени выезда");
        }
        if (!normalized && !isNextDraft) {
          throw new Error("Плановое время выезда не может быть пустым");
        }
        payload.plannedStartAt =
          normalized ||
          normalizeNullableDateTime(existing.plannedStartAt) ||
          formatSqlDateTime();
      }

      if (payload.plannedEndAt !== undefined) {
        const rawVal = payload.plannedEndAt;
        const normalized = normalizeNullableDateTime(rawVal);
        if (isNonEmpty(rawVal) && !normalized) {
          throw new Error("Некорректный формат планового времени возвращения");
        }
        if (!normalized && !isNextDraft) {
          throw new Error("Плановое время возвращения не может быть пустым");
        }
        payload.plannedEndAt =
          normalized ||
          normalizeNullableDateTime(existing.plannedEndAt) ||
          formatSqlDateTime();
      }

      if (payload.actualStartAt !== undefined) {
        const rawVal = payload.actualStartAt;
        const normalized = normalizeNullableDateTime(rawVal);
        if (isNonEmpty(rawVal) && !normalized) {
          throw new Error("Некорректный формат фактического времени выезда");
        }
        payload.actualStartAt = normalized;
      }

      if (payload.actualEndAt !== undefined) {
        const rawVal = payload.actualEndAt;
        const normalized = normalizeNullableDateTime(rawVal);
        if (isNonEmpty(rawVal) && !normalized) {
          throw new Error("Некорректный формат фактического времени возвращения");
        }
        payload.actualEndAt = normalized;
      }

      if (
        payload.preTripMedicalAt === undefined &&
        payload.pre_trip_medical_at !== undefined
      ) {
        payload.preTripMedicalAt = payload.pre_trip_medical_at;
      }
      if (payload.preTripMedicalAt !== undefined) {
        const rawVal = payload.preTripMedicalAt;
        const normalized = normalizeNullableDateTime(rawVal);
        if (isNonEmpty(rawVal) && !normalized) {
          throw new Error(
            "Некорректный формат времени предрейсового медосмотра",
          );
        }
        payload.preTripMedicalAt = normalized;
      }

      if (
        payload.postTripMedicalAt === undefined &&
        payload.post_trip_medical_at !== undefined
      ) {
        payload.postTripMedicalAt = payload.post_trip_medical_at;
      }
      if (payload.postTripMedicalAt !== undefined) {
        const rawVal = payload.postTripMedicalAt;
        const normalized = normalizeNullableDateTime(rawVal);
        if (isNonEmpty(rawVal) && !normalized) {
          throw new Error(
            "Некорректный формат времени послерейсового медосмотра",
          );
        }
        payload.postTripMedicalAt = normalized;
      }

      if (
        payload.dispatcherId === undefined &&
        payload.dispatcher_id !== undefined
      ) {
        payload.dispatcherId = payload.dispatcher_id;
      }
      if (
        payload.mechanicId === undefined &&
        payload.mechanic_id !== undefined
      ) {
        payload.mechanicId = payload.mechanic_id;
      }
      if (
        payload.isDangerousCargo === undefined &&
        payload.is_dangerous_cargo !== undefined
      ) {
        payload.isDangerousCargo = payload.is_dangerous_cargo;
      }

      for (const optKey of [
        "communicationTypeId",
        "transportTypeId",
        "ownerMarkId",
        "dispatcherId",
        "mechanicId",
        "vehicleId",
        "employeeId",
        "departureClientId",
        "departureAddressId",
        "destinationClientId",
        "destinationAddressId",
      ]) {
        if (payload[optKey] === "") {
          payload[optKey] = null;
        }
      }

      if (!isNextDraft) {
        const mergedForValidation = {
          waybillNumber: existing.waybillNumber,
          issueDate:
            payload.issueDate !== undefined
              ? payload.issueDate
              : existing.issueDate,
          vehicleId:
            payload.vehicleId !== undefined
              ? payload.vehicleId
              : existing.vehicle?.id,
          employeeId:
            payload.employeeId !== undefined
              ? payload.employeeId
              : existing.driver?.id,
          plannedStartAt:
            payload.plannedStartAt !== undefined
              ? payload.plannedStartAt
              : existing.plannedStartAt,
          plannedEndAt:
            payload.plannedEndAt !== undefined
              ? payload.plannedEndAt
              : existing.plannedEndAt,
        };
        validateWorkflowFields(mergedForValidation);
      }

      if (payload.isDangerousCargo !== undefined) {
        payload.isDangerousCargo = parseDangerousCargo(
          payload.isDangerousCargo,
        );
      }

      const rawTankTelemetries =
        data.tankTelemetries !== undefined
          ? data.tankTelemetries
          : data.tank_telemetries;
      if (Array.isArray(rawTankTelemetries)) {
        const effectiveVehicleId =
          payload.vehicleId !== undefined
            ? payload.vehicleId
            : existing.vehicle?.id || existing.vehicleId;
        const sameVehicle =
          String(effectiveVehicleId || "") ===
          String(existing.vehicle?.id || existing.vehicleId || "");
        const existingTankById = new Map(
          sameVehicle
            ? (existing.telemetry?.tanks || []).map((t) => [
                String(t.tankId),
                t,
              ])
            : [],
        );
        const hasExplicitFuelEnd = rawTankTelemetries.some(
          (item) =>
            item &&
            typeof item === "object" &&
            (item.fuelEnd !== undefined || item.fuel_end !== undefined),
        );
        const mergedRawTankTelemetries = rawTankTelemetries.map((item) => {
          if (!item || typeof item !== "object") return item;
          const hasEndField =
            item.fuelEnd !== undefined || item.fuel_end !== undefined;
          const hasConsumptionField =
            item.fuelConsumption !== undefined ||
            item.fuel_consumption !== undefined;
          if (hasEndField && hasConsumptionField) return item;
          const tid = extractTankId(item);
          const prevTank = tid ? existingTankById.get(tid) : null;
          if (!prevTank) return item;
          const next = { ...item };
          if (
            !hasEndField &&
            prevTank.fuelEnd !== undefined &&
            prevTank.fuelEnd !== null
          ) {
            next.fuelEnd = prevTank.fuelEnd;
          }
          if (
            !hasConsumptionField &&
            prevTank.customFuelConsumption !== undefined &&
            prevTank.customFuelConsumption !== null
          ) {
            next.fuelConsumption = prevTank.customFuelConsumption;
          }
          return next;
        });

        const normalizedTankTelemetries = normalizeTankTelemetries(
          mergedRawTankTelemetries,
        );
        if (!isNextDraft) {
          const requireEnd =
            nextStatus === "CLOSED" &&
            (existing.status !== "CLOSED" ||
              hasExplicitFuelEnd ||
              data.fuelEnd !== undefined ||
              data.endOdometer !== undefined);
          await validateRequiredTankTelemetries(
            conn,
            effectiveVehicleId,
            normalizedTankTelemetries,
            {
              requireStart:
                existing.status === DRAFT_STATUS || nextStatus === "CREATED",
              requireEnd,
            },
          );
        }
        await this._syncTankTelemetries(conn, id, normalizedTankTelemetries);

        const summedStart = sumTankField(
          normalizedTankTelemetries,
          "fuelStart",
        );
        if (summedStart !== null && payload.fuelStart === undefined) {
          payload.fuelStart = summedStart;
        }
        const summedEnd = sumTankField(normalizedTankTelemetries, "fuelEnd");
        if (summedEnd !== null) {
          payload.fuelEnd = summedEnd;
        }
      }

      const nextTrailerIds = extractTrailerIds(data);
      if (nextTrailerIds !== null) {
        await this._syncWaybillTrailers(conn, id, nextTrailerIds);
        if (payload.trailerId === undefined) {
          payload.trailerId = nextTrailerIds[0] || null;
        }
      }

      if (Array.isArray(data.refuelings)) {
        const fallbackDate = formatMskDateFromRaw(
          data.issueDate || existing.issueDate,
        );

        const rawRefs = data.refuelings.filter(
          (r) =>
            r &&
            (Number(r.quantity) > 0 ||
              Number(r.adblueLiters) > 0 ||
              r.fuelTypeId ||
              extractTankId(r)),
        );

        const tankFuelMap = await this._loadTankFuelMap(rawRefs, conn);
        const normalizedRefs = rawRefs.map((r) =>
          normalizeRefuelingItem(r, fallbackDate, tankFuelMap),
        );

        await conn.query(
          "DELETE FROM waybill_refuelings WHERE waybill_id = ?",
          [id],
        );

        for (const ref of normalizedRefs) {
          await conn.query(
            `INSERT INTO waybill_refuelings (
              id, waybill_id, refuel_date, fuel_type_id, tank_id, unit, quantity, equivalent_liters, adblue_liters, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              randomUUID(),
              id,
              ref.refuelDate,
              ref.fuelTypeId,
              ref.tankId,
              ref.unit,
              ref.quantity,
              ref.equivalentLiters,
              ref.adblueLiters,
              ref.notes,
            ],
          );
        }

        if (payload.fuelGiven === undefined) {
          payload.fuelGiven = Number(
            normalizedRefs
              .reduce((sum, r) => sum + r.equivalentLiters, 0)
              .toFixed(2),
          );
        }
      }

      for (const [key, dbCol] of Object.entries(mapping)) {
        if (payload[key] !== undefined) {
          fields.push(`${dbCol} = ?`);
          params.push(payload[key]);
        }
      }

      if (fields.length > 0) {
        params.push(id);
        await conn.query(
          `UPDATE waybills SET ${fields.join(", ")} WHERE id = ?`,
          params,
        );
      }

      const shouldAssignNumberFromDraft =
        existing.status === DRAFT_STATUS &&
        !isNextDraft &&
        String(existing.waybillNumber || "").startsWith("DRAFT-");

      if (shouldAssignNumberFromDraft) {
        for (
          let attempt = 0;
          attempt < MAX_NUMBER_GENERATION_ATTEMPTS;
          attempt++
        ) {
          const nextNum = await this.getNextWaybillNumber(conn);
          try {
            await conn.query(
              "UPDATE waybills SET waybill_number = ? WHERE id = ?",
              [nextNum, id],
            );
            break;
          } catch (numErr) {
            if (
              isWaybillNumberDuplicateError(numErr) &&
              attempt < MAX_NUMBER_GENERATION_ATTEMPTS - 1
            ) {
              continue;
            }
            throw numErr;
          }
        }
      }

      await conn.commit();
      return this.getById(id);
    } catch (err) {
      await conn.rollback();
      throw formatDuplicateError(err);
    } finally {
      conn.release();
    }
  }

  static async addRefueling(waybillId, item) {
    const existing = await this.getById(waybillId);
    if (!existing) return null;

    const fallbackDate = formatMskDateFromRaw(existing.issueDate);
    const tankFuelMap = await this._loadTankFuelMap([item]);
    const ref = normalizeRefuelingItem(item, fallbackDate, tankFuelMap);

    await db.query(
      `INSERT INTO waybill_refuelings (
        id, waybill_id, refuel_date, fuel_type_id, tank_id, unit, quantity, equivalent_liters, adblue_liters, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        waybillId,
        ref.refuelDate,
        ref.fuelTypeId,
        ref.tankId,
        ref.unit,
        ref.quantity,
        ref.equivalentLiters,
        ref.adblueLiters,
        ref.notes,
      ],
    );

    await this._recalculateFuelGiven(waybillId);
    return this.getById(waybillId);
  }

  static async deleteRefueling(waybillId, refuelingId) {
    const [result] = await db.query(
      "DELETE FROM waybill_refuelings WHERE id = ? AND waybill_id = ?",
      [refuelingId, waybillId],
    );
    if (result.affectedRows === 0) return null;

    await this._recalculateFuelGiven(waybillId);
    return this.getById(waybillId);
  }

  static async _recalculateFuelGiven(waybillId) {
    const [rows] = await db.query(
      "SELECT COALESCE(SUM(equivalent_liters), 0) AS total FROM waybill_refuelings WHERE waybill_id = ?",
      [waybillId],
    );
    const total = Number(rows[0]?.total || 0);
    await db.query("UPDATE waybills SET fuel_given = ? WHERE id = ?", [
      total,
      waybillId,
    ]);
  }

  static async delete(id) {
    const [result] = await db.query("DELETE FROM waybills WHERE id = ?", [id]);
    return result.affectedRows > 0;
  }

  static _formatRefuelingRow(rr) {
    return {
      id: rr.id,
      refuelDate: rr.refuelDate,
      fuelTypeId: rr.fuelTypeId,
      fuelType: rr.fuelTypeId
        ? {
            id: rr.fuelTypeId,
            name: rr.ft_name,
            description: rr.ft_desc,
          }
        : null,
      tankId: rr.tankId || null,
      tank: rr.tankId
        ? {
            id: rr.tankId,
            tankNumber: rr.vt_tankNumber,
            name: rr.vt_name,
            capacityLiters:
              rr.vt_capacityLiters != null
                ? Number(rr.vt_capacityLiters)
                : null,
            fuelConsumption:
              rr.vt_fuelConsumption != null
                ? Number(rr.vt_fuelConsumption)
                : null,
          }
        : null,
      unit: rr.unit,
      quantity: Number(rr.quantity ?? 0),
      equivalentLiters: Number(rr.equivalentLiters ?? 0),
      adblueLiters: Number(rr.adblueLiters ?? 0),
      notes: rr.notes,
      createdAt: rr.createdAt,
    };
  }

  static _formatRow(
    r,
    refuelings = [],
    trailers = [],
    licenseCategories = [],
    tankTelemetries = [],
    vehicleTanks = [],
  ) {
    const totalFuelLiters = Number(
      refuelings
        .reduce((sum, item) => sum + Number(item.equivalentLiters || 0), 0)
        .toFixed(2),
    );
    const totalGasKg = Number(
      refuelings
        .filter((item) => item.unit === "KG")
        .reduce((sum, item) => sum + Number(item.quantity || 0), 0)
        .toFixed(2),
    );
    const totalLiquidLiters = Number(
      refuelings
        .filter((item) => item.unit === "LITERS")
        .reduce((sum, item) => sum + Number(item.quantity || 0), 0)
        .toFixed(2),
    );
    const totalAdblueLiters = Number(
      refuelings
        .reduce((sum, item) => sum + Number(item.adblueLiters || 0), 0)
        .toFixed(2),
    );

    const legacyTrailer = r.trailer_id
      ? {
          id: r.trailer_id,
          brandModel: r.trailer_brand,
          licensePlate: r.trailer_plate,
          garageNumber: r.trailer_garage_number,
          payloadCapacity: r.payload_capacity,
        }
      : null;

    const resolvedTrailers =
      trailers.length > 0 ? trailers : legacyTrailer ? [legacyTrailer] : [];
    const primaryTrailer = resolvedTrailers[0] || legacyTrailer || null;

    const isDangerousCargo = Boolean(r.is_dangerous_cargo);
    const isDraft = r.status === DRAFT_STATUS;

    const plannedStartAt = r.planned_start_at ?? null;
    const plannedEndAt = r.planned_end_at ?? null;
    const actualStartAt = r.actual_start_at ?? null;
    const actualEndAt = r.actual_end_at ?? null;
    const preTripMedicalAt = r.pre_trip_medical_at ?? null;
    const postTripMedicalAt = r.post_trip_medical_at ?? null;

    const fromRoute = buildRoutePoint({
      clientId: r.departure_client_id,
      clientName: r.dep_client_name,
      addressId: r.departure_address_id,
      city: r.dep_city,
      address: r.dep_address_text,
      locationText: r.departure_location_text,
    });

    const toRoute = buildRoutePoint({
      clientId: r.destination_client_id,
      clientName: r.dest_client_name,
      addressId: r.destination_address_id,
      city: r.dest_city,
      address: r.dest_address_text,
      locationText: r.destination_location_text,
    });

    return {
      id: r.id,
      waybillNumber: r.waybill_number,
      accountingNumber: r.accounting_number ?? null,
      series: r.series,
      issueDate: r.issue_date,
      plannedStartAt,
      plannedEndAt,
      actualStartAt,
      actualEndAt,
      preTripMedicalAt,
      postTripMedicalAt,
      schedule: {
        plannedStartAt,
        plannedEndAt,
        actualStartAt,
        actualEndAt,
      },
      status: r.status,
      isDraft,
      createdAt: r.created_at,
      isDangerousCargo,
      cargoDescription: r.cargo_description ?? null,
      company: r.company_details_id
        ? {
            id: r.company_details_id,
            name: r.company_name,
            address: r.comp_address,
            phone: r.comp_phone,
            ogrn: r.ogrn,
            okud: r.okud,
            okpo: r.okpo,
          }
        : null,
      vehicle: r.vehicle_id
        ? {
            id: r.vehicle_id,
            brandModel: r.vehicle_brand,
            licensePlate: r.vehicle_plate,
            tanks: vehicleTanks,
          }
        : null,
      trailer: primaryTrailer,
      trailers: resolvedTrailers,
      trailerIds: resolvedTrailers.map((t) => t.id),
      driver: r.employee_id
        ? {
            id: r.employee_id,
            tabNumber: r.tab_number,
            fullName: formatEmployeeFullName(
              r.last_name,
              r.first_name,
              r.middle_name,
            ),
            snils: r.driver_snils || null,
            license: r.driver_license_id
              ? {
                  id: r.driver_license_id,
                  number: r.driver_license_number,
                  issueDate: r.driver_license_issue_date,
                  expiryDate: r.driver_license_expiry_date,
                  categories: licenseCategories,
                }
              : null,
          }
        : null,
      dispatcherId: r.dispatcher_id || null,
      dispatcher: r.dispatcher_id
        ? {
            id: r.dispatcher_id,
            tabNumber: r.disp_tab_number,
            fullName: formatEmployeeFullName(
              r.disp_last_name,
              r.disp_first_name,
              r.disp_middle_name,
            ),
          }
        : null,
      mechanicId: r.mechanic_id || null,
      mechanic: r.mechanic_id
        ? {
            id: r.mechanic_id,
            tabNumber: r.mech_tab_number,
            fullName: formatEmployeeFullName(
              r.mech_last_name,
              r.mech_first_name,
              r.mech_middle_name,
            ),
          }
        : null,
      departureLocationText: fromRoute.locationText,
      destinationLocationText: toRoute.locationText,
      route: {
        from: fromRoute,
        to: toRoute,
      },
      communicationTypeId: r.communication_type_id || null,
      communicationType: r.communication_type_id
        ? {
            id: r.communication_type_id,
            name: r.communication_type_name,
          }
        : null,
      transportTypeId: r.transport_type_id || null,
      transportType: r.transport_type_id
        ? {
            id: r.transport_type_id,
            name: r.transport_type_name,
          }
        : null,
      ownerMarkId: r.owner_mark_id || null,
      ownerMark: r.owner_mark_id
        ? {
            id: r.owner_mark_id,
            name: r.owner_mark_name,
          }
        : null,
      telemetry: {
        startOdometer: r.start_odometer,
        endOdometer: r.end_odometer,
        fuelStart: r.fuel_start,
        fuelGiven: r.fuel_given,
        fuelEnd: r.fuel_end,
        adblueEnd: r.adblue_end ?? null,
        tanks: tankTelemetries,
      },
      refuelings,
      refuelingSummary: {
        totalFuelLiters,
        totalGasKg,
        totalLiquidLiters,
        totalAdblueLiters,
      },
    };
  }

  static async getPreviousTelemetry({
    vehicleId,
    referenceDate,
    excludeWaybillId = null,
  }) {
    if (!vehicleId) return null;

    const normalizedRefDt =
      normalizeNullableDateTime(referenceDate) || formatSqlDateTime();

    const startDateExpr =
      "COALESCE(w.actual_start_at, w.planned_start_at, w.issue_date)";
    const endDateExpr =
      "COALESCE(w.actual_end_at, w.planned_end_at, w.issue_date)";

    const params = [String(vehicleId)];
    let excludeSql = "";
    let dateFilterSql = ` AND ${startDateExpr} <= ?`;
    params.push(normalizedRefDt);

    if (excludeWaybillId) {
      excludeSql = " AND w.id <> ?";
      params.push(String(excludeWaybillId));

      const [currRows] = await db.query(
        "SELECT created_at AS createdAt, waybill_number AS waybillNumber FROM waybills WHERE id = ? LIMIT 1",
        [String(excludeWaybillId)],
      );
      const curr = currRows[0];
      if (curr?.createdAt) {
        const currCreatedSql = normalizeNullableDateTime(curr.createdAt);
        const currNum = Number(curr.waybillNumber);
        const hasNumericNum =
          Number.isFinite(currNum) && /^\d+$/.test(String(curr.waybillNumber || "").trim());

        if (currCreatedSql) {
          // Replace the simple <= filter with strict tie-breaking when two waybills share the exact same start time
          params.pop();
          dateFilterSql = hasNumericNum
            ? ` AND (
                ${startDateExpr} < ?
                OR (
                  ${startDateExpr} = ?
                  AND (
                    w.created_at < ?
                    OR (w.created_at = ? AND w.waybill_number REGEXP '^[0-9]+$' AND CAST(w.waybill_number AS UNSIGNED) < ?)
                  )
                )
              )`
            : ` AND (
                ${startDateExpr} < ?
                OR (${startDateExpr} = ? AND w.created_at < ?)
              )`;

          // Rebuild params in exact placeholder order: vehicleId, dateFilterParams..., excludeWaybillId
          params.length = 0;
          params.push(String(vehicleId), normalizedRefDt, normalizedRefDt, currCreatedSql);
          if (hasNumericNum) {
            params.push(currCreatedSql, currNum);
          }
          params.push(String(excludeWaybillId));
        }
      }
    }

    const [rows] = await db.query(
      `
      SELECT
        w.id,
        w.waybill_number AS waybillNumber,
        w.issue_date AS issueDate,
        w.planned_start_at AS plannedStartAt,
        w.planned_end_at AS plannedEndAt,
        w.actual_start_at AS actualStartAt,
        w.actual_end_at AS actualEndAt,
        w.start_odometer AS startOdometer,
        w.end_odometer AS endOdometer,
        w.fuel_start AS fuelStart,
        w.fuel_end AS fuelEnd,
        w.status
      FROM waybills w
      WHERE w.vehicle_id = ?
        AND w.status NOT IN ('DRAFT', 'CANCELLED')
        ${dateFilterSql}
        ${excludeSql}
      ORDER BY
        CASE
          WHEN w.status IN ('CLOSED', 'COMPLETED')
            OR w.end_odometer IS NOT NULL
            OR w.fuel_end IS NOT NULL
          THEN 0
          ELSE 1
        END ASC,
        ${startDateExpr} DESC,
        ${endDateExpr} DESC,
        w.created_at DESC
      LIMIT 1
      `,
      params,
    );

    const prev = rows[0];
    if (!prev) return null;

    const tankTelemetriesMap = await this._loadTankTelemetriesByWaybillIds([
      prev.id,
    ]);
    const tanks = tankTelemetriesMap.get(prev.id) || [];

    const endOdometer = normalizeNullableNumber(prev.endOdometer);
    const startOdometer = normalizeNullableNumber(prev.startOdometer);
    const fuelEnd = normalizeNullableNumber(prev.fuelEnd);
    const fuelStart = normalizeNullableNumber(prev.fuelStart);

    return {
      sourceWaybillId: prev.id,
      sourceWaybillNumber: prev.waybillNumber,
      sourceIssueDate: prev.issueDate,
      sourcePlannedStartAt: prev.plannedStartAt,
      sourceActualStartAt: prev.actualStartAt,
      sourceActualEndAt: prev.actualEndAt,
      sourcePlannedEndAt: prev.plannedEndAt,
      startOdometer: endOdometer !== null ? endOdometer : startOdometer,
      fuelStart: fuelEnd !== null ? fuelEnd : fuelStart,
      fuelEnd,
      tanks: tanks.map((t) => ({
        tankId: String(t.tankId),
        fuelStart:
          t.fuelEnd !== null && t.fuelEnd !== undefined
            ? Number(t.fuelEnd)
            : t.fuelStart !== null && t.fuelStart !== undefined
              ? Number(t.fuelStart)
              : null,
        fuelEnd:
          t.fuelEnd !== null && t.fuelEnd !== undefined
            ? Number(t.fuelEnd)
            : null,
      })),
    };
  }

  static async updateTankFuelConsumption(waybillId, tankId, rawFuelConsumption) {
    const cleanWaybillId = String(waybillId || "").trim();
    const cleanTankId = String(tankId || "").trim();
    if (!cleanWaybillId) {
      const err = new Error("Не указан идентификатор путевого листа");
      err.statusCode = 400;
      throw err;
    }
    if (!cleanTankId) {
      const err = new Error("Не указан бак автомобиля");
      err.statusCode = 400;
      throw err;
    }

    let fuelConsumption = null;
    if (
      rawFuelConsumption !== null &&
      rawFuelConsumption !== undefined &&
      String(rawFuelConsumption).trim() !== ""
    ) {
      const parsed = Number(String(rawFuelConsumption).trim().replace(",", "."));
      if (!Number.isFinite(parsed) || parsed < 0) {
        const err = new Error(
          "Норма расхода должна быть неотрицательным числом",
        );
        err.statusCode = 400;
        throw err;
      }
      fuelConsumption = Number(parsed.toFixed(2));
    }

    const [wbRows] = await db.query(
      "SELECT id, vehicle_id AS vehicleId FROM waybills WHERE id = ? LIMIT 1",
      [cleanWaybillId],
    );
    if (!wbRows[0]) return null;

    const [tankRows] = await db.query(
      "SELECT id, vehicle_id AS vehicleId, fuel_consumption AS defaultFuelConsumption FROM vehicle_tanks WHERE id = ? LIMIT 1",
      [cleanTankId],
    );
    if (!tankRows[0]) {
      const err = new Error("Указанный бак автомобиля не найден");
      err.statusCode = 404;
      throw err;
    }
    if (
      wbRows[0].vehicleId &&
      String(tankRows[0].vehicleId) !== String(wbRows[0].vehicleId)
    ) {
      const err = new Error("Указанный бак не принадлежит автомобилю путевого листа");
      err.statusCode = 400;
      throw err;
    }

    const [existingRows] = await db.query(
      `SELECT id, fuel_start AS fuelStart, fuel_end AS fuelEnd
       FROM waybill_tank_telemetries
       WHERE waybill_id = ? AND tank_id = ?
       LIMIT 1`,
      [cleanWaybillId, cleanTankId],
    );

    if (existingRows[0]) {
      await db.query(
        `UPDATE waybill_tank_telemetries
         SET fuel_consumption = ?
         WHERE id = ?`,
        [fuelConsumption, existingRows[0].id],
      );
    } else if (fuelConsumption !== null) {
      await db.query(
        `INSERT INTO waybill_tank_telemetries (id, waybill_id, tank_id, fuel_start, fuel_end, fuel_consumption)
         VALUES (?, ?, ?, NULL, NULL, ?)`,
        [randomUUID(), cleanWaybillId, cleanTankId, fuelConsumption],
      );
    }

    return this.getById(cleanWaybillId);
  }

  static async getFleetStats(filters = {}) {
    const { month } = filters;
    const hasMonth = Boolean(month && /^\d{4}-\d{2}$/.test(String(month)));

    const monthWhereSql = hasMonth
      ? " AND DATE_FORMAT(w.issue_date, '%Y-%m') = ?"
      : "";
    const monthParams = hasMonth ? [String(month)] : [];

    const refJoinSql = `
      LEFT JOIN (
        SELECT
          waybill_id,
          COALESCE(SUM(COALESCE(equivalent_liters, quantity, 0)), 0) AS refuelLiters
        FROM waybill_refuelings
        GROUP BY waybill_id
      ) ref ON ref.waybill_id = w.id
    `;

    const distanceExpr =
      "CASE WHEN w.start_odometer IS NOT NULL AND w.end_odometer IS NOT NULL AND w.end_odometer >= w.start_odometer THEN (w.end_odometer - w.start_odometer) ELSE 0 END";
    const fuelGivenExpr = "COALESCE(ref.refuelLiters, w.fuel_given, 0)";
    const fuelConsumedExpr = `
      CASE
        WHEN w.status IN ('CLOSED', 'COMPLETED')
          AND w.fuel_start IS NOT NULL
          AND w.fuel_end IS NOT NULL
        THEN GREATEST(0, w.fuel_start + ${fuelGivenExpr} - w.fuel_end)
        ELSE 0
      END
    `;

    const [[summaryRows], [byVehicleRows], [byDriverRows], [byMonthRows]] = await Promise.all([
      db.query(
        `
        SELECT
          COUNT(*) AS totalWaybills,
          COALESCE(SUM(CASE WHEN w.status IN ('CLOSED', 'COMPLETED') THEN 1 ELSE 0 END), 0) AS closedWaybills,
          COALESCE(SUM(CASE WHEN w.status IN ('CREATED', 'IN_PROGRESS') THEN 1 ELSE 0 END), 0) AS activeWaybills,
          COALESCE(SUM(CASE WHEN w.status = 'DRAFT' THEN 1 ELSE 0 END), 0) AS draftWaybills,
          COALESCE(SUM(${distanceExpr}), 0) AS totalDistanceKm,
          COALESCE(SUM(${fuelGivenExpr}), 0) AS totalFuelGiven,
          COALESCE(SUM(${fuelConsumedExpr}), 0) AS totalFuelConsumed,
          COUNT(DISTINCT w.vehicle_id) AS activeVehiclesCount
        FROM waybills w
        ${refJoinSql}
        WHERE w.status <> 'CANCELLED'
        ${monthWhereSql}
        `,
        monthParams,
      ),
      db.query(
        `
        SELECT
          v.id AS vehicleId,
          v.brand_model AS brandModel,
          v.license_plate AS licensePlate,
          COUNT(w.id) AS waybillsCount,
          COALESCE(SUM(CASE WHEN w.status IN ('CLOSED', 'COMPLETED') THEN 1 ELSE 0 END), 0) AS closedCount,
          COALESCE(SUM(CASE WHEN w.status IN ('DRAFT', 'CREATED', 'IN_PROGRESS') THEN 1 ELSE 0 END), 0) AS activeCount,
          COALESCE(SUM(${distanceExpr}), 0) AS distanceKm,
          COALESCE(SUM(${fuelGivenExpr}), 0) AS fuelGiven,
          COALESCE(SUM(${fuelConsumedExpr}), 0) AS fuelConsumed
        FROM vehicles v
        LEFT JOIN waybills w
          ON w.vehicle_id = v.id
         AND w.status <> 'CANCELLED'
         ${monthWhereSql}
        ${refJoinSql}
        WHERE COALESCE(v.is_draft, 0) = 0
        GROUP BY v.id, v.brand_model, v.license_plate
        ORDER BY distanceKm DESC, waybillsCount DESC, v.brand_model ASC
        `,
        monthParams,
      ),
      db.query(
        `
        SELECT
          e.id AS driverId,
          TRIM(CONCAT_WS(' ', e.last_name, e.first_name, e.middle_name)) AS fullName,
          e.tab_number AS tabNumber,
          COUNT(w.id) AS waybillsCount,
          COALESCE(SUM(CASE WHEN w.status IN ('CLOSED', 'COMPLETED') THEN 1 ELSE 0 END), 0) AS closedCount,
          COALESCE(SUM(CASE WHEN w.status IN ('DRAFT', 'CREATED', 'IN_PROGRESS') THEN 1 ELSE 0 END), 0) AS activeCount,
          COALESCE(SUM(${distanceExpr}), 0) AS distanceKm,
          COALESCE(SUM(${fuelGivenExpr}), 0) AS fuelGiven,
          COALESCE(SUM(${fuelConsumedExpr}), 0) AS fuelConsumed
        FROM employees e
        INNER JOIN waybills w
          ON w.employee_id = e.id
         AND w.status <> 'CANCELLED'
         ${monthWhereSql}
        ${refJoinSql}
        GROUP BY e.id, e.last_name, e.first_name, e.middle_name, e.tab_number
        ORDER BY distanceKm DESC, waybillsCount DESC, fullName ASC
        `,
        monthParams,
      ),
      db.query(
        `
        SELECT
          DATE_FORMAT(w.issue_date, '%Y-%m') AS month,
          COUNT(*) AS waybillsCount,
          COALESCE(SUM(CASE WHEN w.status IN ('CLOSED', 'COMPLETED') THEN 1 ELSE 0 END), 0) AS closedCount,
          COALESCE(SUM(${distanceExpr}), 0) AS distanceKm,
          COALESCE(SUM(${fuelGivenExpr}), 0) AS fuelGiven,
          COALESCE(SUM(${fuelConsumedExpr}), 0) AS fuelConsumed
        FROM waybills w
        ${refJoinSql}
        WHERE w.status <> 'CANCELLED'
          AND w.issue_date IS NOT NULL
        GROUP BY DATE_FORMAT(w.issue_date, '%Y-%m')
        ORDER BY month DESC
        LIMIT 12
        `,
      ),
    ]);

    const s = summaryRows[0] || {};
    const round2 = (v) => Number(Number(v || 0).toFixed(2));

    const byVehicle = byVehicleRows.map((row) => {
      const distanceKm = round2(row.distanceKm);
      const fuelGiven = round2(row.fuelGiven);
      const fuelConsumed = round2(row.fuelConsumed);
      return {
        vehicleId: String(row.vehicleId),
        brandModel: row.brandModel || "Без названия",
        licensePlate: row.licensePlate || "—",
        waybillsCount: Number(row.waybillsCount || 0),
        closedCount: Number(row.closedCount || 0),
        activeCount: Number(row.activeCount || 0),
        distanceKm,
        fuelGiven,
        fuelConsumed,
        avgConsumptionPer100:
          distanceKm > 0 && fuelConsumed > 0
            ? round2((fuelConsumed / distanceKm) * 100)
            : null,
      };
    });

    const byDriver = byDriverRows.map((row) => {
      const distanceKm = round2(row.distanceKm);
      const fuelGiven = round2(row.fuelGiven);
      const fuelConsumed = round2(row.fuelConsumed);
      return {
        driverId: String(row.driverId),
        fullName: row.fullName || "Без имени",
        tabNumber: row.tabNumber || "",
        waybillsCount: Number(row.waybillsCount || 0),
        closedCount: Number(row.closedCount || 0),
        activeCount: Number(row.activeCount || 0),
        distanceKm,
        fuelGiven,
        fuelConsumed,
        avgConsumptionPer100:
          distanceKm > 0 && fuelConsumed > 0
            ? round2((fuelConsumed / distanceKm) * 100)
            : null,
      };
    });

    const byMonth = [...byMonthRows]
      .reverse()
      .map((row) => ({
        month: String(row.month),
        waybillsCount: Number(row.waybillsCount || 0),
        closedCount: Number(row.closedCount || 0),
        distanceKm: round2(row.distanceKm),
        fuelGiven: round2(row.fuelGiven),
        fuelConsumed: round2(row.fuelConsumed),
      }));

    return {
      month: hasMonth ? String(month) : null,
      summary: {
        totalWaybills: Number(s.totalWaybills || 0),
        closedWaybills: Number(s.closedWaybills || 0),
        activeWaybills: Number(s.activeWaybills || 0),
        draftWaybills: Number(s.draftWaybills || 0),
        totalDistanceKm: round2(s.totalDistanceKm),
        totalFuelGiven: round2(s.totalFuelGiven),
        totalFuelConsumed: round2(s.totalFuelConsumed),
        vehiclesCount: byVehicle.length,
        activeVehiclesCount: Number(s.activeVehiclesCount || 0),
      },
      byVehicle,
      byDriver,
      byMonth,
    };
  }
}

module.exports = WaybillModel;
