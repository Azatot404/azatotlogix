const db = require("../../config/db");

const mskPartsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Moscow",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const MONTHS_RU_NOM = [
  "январь",
  "февраль",
  "март",
  "апрель",
  "май",
  "июнь",
  "июль",
  "август",
  "сентябрь",
  "октябрь",
  "ноябрь",
  "декабрь",
];

function parseDateSafe(val) {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  const str = String(val).trim();
  if (!str) return null;
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(str);
  if (!hasTz && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?$/.test(str)) {
    const [dPart, tPart] = str.split(/[T ]/);
    const [y, m, d] = dPart.split("-").map(Number);
    const [hh, mm, ss = 0] = tPart.split(":").map(Number);
    return new Date(Date.UTC(y, m - 1, d, hh - 3, mm, ss));
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatSqlDateTimeMsk(date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value || "00";
  const h = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")} ${h}:${get("minute")}:${get("second")}`;
}

function normalizeNullableDateTimeSql(val) {
  if (val === undefined || val === null || String(val).trim() === "") {
    return null;
  }
  const d = parseDateSafe(val);
  if (!d) {
    throw new Error("Некорректный формат даты и времени медосмотра");
  }
  return formatSqlDateTimeMsk(d);
}

function getMskParts(val) {
  const date = parseDateSafe(val);
  if (!date) return null;
  const parts = mskPartsFormatter.formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value || "";
  const day = get("day").padStart(2, "0");
  const month = get("month").padStart(2, "0");
  const year = get("year");
  const rawHour = get("hour");
  const hour = (rawHour === "24" ? "00" : rawHour).padStart(2, "0");
  const minute = get("minute").padStart(2, "0");
  return {
    day,
    dayNoZero: String(Number(day)),
    month,
    year,
    shortYear: year.slice(-2),
    hour,
    minute,
    dateShort: `${Number(day)}.${month}.${year.slice(-2)}.`,
    dateTimeShort: `${day}.${month}.${year.slice(-2)} ${hour}:${minute}`,
  };
}

function formatShortName(fullName = "") {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length < 2) return String(fullName || "").trim();
  const last = parts[0];
  const f = parts[1]?.[0] ? `${parts[1][0]}.` : "";
  const m = parts[2]?.[0] ? `${parts[2][0]}.` : "";
  return `${last} ${f}${m}`.trim();
}

class WaybillMedicalRegisterModel {
  static async buildMedicalRegister({
    month,
    vehicleId = null,
    driverId = null,
  }) {
    if (!month || !/^\d{4}-\d{2}$/.test(String(month).trim())) {
      const err = new Error("Укажите корректный месяц отчёта в формате ГГГГ-ММ");
      err.statusCode = 400;
      err.code = "INVALID_MONTH";
      throw err;
    }

    const cleanMonth = String(month).trim();
    const [yearStr, monthStr] = cleanMonth.split("-");
    const monthIndex = Number(monthStr) - 1;

    const where = [
      "w.status IN ('CLOSED', 'COMPLETED')",
      "DATE_FORMAT(w.issue_date, '%Y-%m') = ?",
    ];
    const params = [cleanMonth];

    if (vehicleId) {
      where.push("w.vehicle_id = ?");
      params.push(String(vehicleId));
    }
    if (driverId) {
      where.push("w.employee_id = ?");
      params.push(String(driverId));
    }

    const [[companyRows], [rows]] = await Promise.all([
      db.query(
        `SELECT id, company_name AS name FROM company_details ORDER BY created_at DESC LIMIT 1`,
      ),
      db.query(
        `
        SELECT
          w.id AS waybillId,
          w.waybill_number AS waybillNumber,
          w.accounting_number AS accountingNumber,
          w.issue_date AS issueDate,
          w.planned_start_at AS plannedStartAt,
          w.actual_start_at AS actualStartAt,
          w.actual_end_at AS actualEndAt,
          w.pre_trip_medical_at AS preTripMedicalAt,
          w.post_trip_medical_at AS postTripMedicalAt,
          v.id AS vehicleId,
          v.brand_model AS vehicleBrandModel,
          v.license_plate AS vehicleLicensePlate,
          e.id AS driverId,
          TRIM(CONCAT_WS(' ', e.last_name, e.first_name, e.middle_name)) AS driverFullName,
          e.tab_number AS driverTabNumber
        FROM waybills w
        LEFT JOIN vehicles v ON w.vehicle_id = v.id
        LEFT JOIN employees e ON w.employee_id = e.id
        WHERE ${where.join(" AND ")}
        ORDER BY w.issue_date ASC, w.waybill_number ASC
        `,
        params,
      ),
    ]);

    const items = rows.map((r, idx) => {
      const issueParts = getMskParts(r.issueDate);
      const preParts = getMskParts(r.preTripMedicalAt);
      const postParts = getMskParts(r.postTripMedicalAt);
      const fullName = r.driverFullName || "";

      return {
        lineNumber: idx + 1,
        waybillId: String(r.waybillId),
        issueDate: r.issueDate,
        issueDateDisplay: issueParts ? issueParts.dateShort : "",
        plannedStartAt: r.plannedStartAt || null,
        actualStartAt: r.actualStartAt || null,
        actualEndAt: r.actualEndAt || null,
        waybillNumber: r.waybillNumber || "",
        accountingNumber: r.accountingNumber || null,
        vehicleId: r.vehicleId ? String(r.vehicleId) : null,
        vehicleLabel: r.vehicleBrandModel
          ? `${r.vehicleBrandModel} (${r.vehicleLicensePlate || "—"})`
          : "",
        driverId: r.driverId ? String(r.driverId) : null,
        driverFullName: fullName,
        driverShortName: formatShortName(fullName),
        driverTabNumber: r.driverTabNumber || "",
        preTripMedicalAt: r.preTripMedicalAt || null,
        preTripMedicalDisplay: preParts ? preParts.dateTimeShort : "",
        postTripMedicalAt: r.postTripMedicalAt || null,
        postTripMedicalDisplay: postParts ? postParts.dateTimeShort : "",
      };
    });

    return {
      month: cleanMonth,
      year: Number(yearStr),
      monthName: MONTHS_RU_NOM[monthIndex] || monthStr,
      company: companyRows[0] || { id: null, name: "" },
      filters: {
        vehicleId: vehicleId ? String(vehicleId) : null,
        driverId: driverId ? String(driverId) : null,
      },
      rows: items,
      totals: {
        waybillsCount: items.length,
        withPreTripCount: items.filter((i) => Boolean(i.preTripMedicalDisplay))
          .length,
        withPostTripCount: items.filter((i) => Boolean(i.postTripMedicalDisplay))
          .length,
      },
    };
  }

  static async bulkUpdateMedicalTimes(items) {
    if (!Array.isArray(items) || items.length === 0) {
      const err = new Error("Не переданы записи медосмотров для сохранения");
      err.statusCode = 400;
      throw err;
    }

    const normalized = items.map((item) => {
      const waybillId = item?.waybillId ? String(item.waybillId).trim() : "";
      if (!waybillId) {
        const err = new Error("В одной из строк отсутствует waybillId");
        err.statusCode = 400;
        throw err;
      }
      return {
        waybillId,
        preTripMedicalAt: normalizeNullableDateTimeSql(item.preTripMedicalAt),
        postTripMedicalAt: normalizeNullableDateTimeSql(item.postTripMedicalAt),
      };
    });

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      for (const row of normalized) {
        await conn.query(
          `UPDATE waybills
           SET pre_trip_medical_at = ?,
               post_trip_medical_at = ?
           WHERE id = ?`,
          [row.preTripMedicalAt, row.postTripMedicalAt, row.waybillId],
        );
      }
      await conn.commit();
      return { updatedCount: normalized.length };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
}

module.exports = WaybillMedicalRegisterModel;
