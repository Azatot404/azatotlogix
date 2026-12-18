const db = require("../../config/db");

const MSK_TIME_ZONE = "Europe/Moscow";
const GAS_KG_TO_LITERS_RATIO = 0.34; // 10 кг газа = 3.4 л топлива

const MONTHS_RU = [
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

const mskDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: MSK_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function getMskOffsetString(year, month, day, hour, minute, second) {
  const utcProbe = new Date(
    Date.UTC(year, month - 1, day, hour, minute, second),
  );
  const parts = mskDateFormatter.formatToParts(utcProbe);
  const get = (t) => parts.find((p) => p.type === t)?.value || "00";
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

function getMskDayOfMonth(date) {
  if (!date || Number.isNaN(date.getTime())) return "";
  const parts = mskDateFormatter.formatToParts(date);
  const dayStr = parts.find((p) => p.type === "day")?.value || "";
  const dayNum = Number(dayStr);
  return Number.isFinite(dayNum) && dayNum > 0 ? dayNum : "";
}

function round2(val) {
  const num = Number(val ?? 0);
  return Number.isFinite(num) ? Number(num.toFixed(2)) : 0;
}

function toNumOrNull(val) {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function parseDateSafe(val) {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  const str = String(val).trim();
  if (!str) return null;

  // Строка без таймзоны ("YYYY-MM-DD HH:mm[:ss]" или "YYYY-MM-DDTHH:mm[:ss]") трактуется как МСК
  const naiveMatch = str.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/,
  );
  if (naiveMatch) {
    const [, y, m, d, hh, mm, ss = "00"] = naiveMatch;
    const offset = getMskOffsetString(
      Number(y),
      Number(m),
      Number(d),
      Number(hh),
      Number(mm),
      Number(ss),
    );
    const parsedMsk = new Date(
      `${y}-${m}-${d}T${hh}:${mm}:${ss.padStart(2, "0")}${offset}`,
    );
    return Number.isNaN(parsedMsk.getTime()) ? null : parsedMsk;
  }

  // Только дата ("YYYY-MM-DD") — полночь по МСК
  const dateOnlyMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    const offset = getMskOffsetString(Number(y), Number(m), Number(d), 0, 0, 0);
    const parsedMsk = new Date(`${y}-${m}-${d}T00:00:00${offset}`);
    return Number.isNaN(parsedMsk.getTime()) ? null : parsedMsk;
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateKey(val) {
  const d = parseDateSafe(val);
  if (!d) return "";
  const parts = mskDateFormatter.formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value || "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function formatShortName(fullName = "") {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length < 2) return String(fullName || "").trim();
  const last = parts[0];
  const firstInitial = parts[1]?.[0] ? `${parts[1][0]}.` : "";
  const middleInitial = parts[2]?.[0] ? `${parts[2][0]}.` : "";
  return `${last} ${firstInitial}${middleInitial}`.trim();
}

function calcEquivalentLiters(quantity, unit) {
  const qty = Number(quantity || 0);
  if (!Number.isFinite(qty)) return 0;
  return unit === "KG" ? round2(qty * GAS_KG_TO_LITERS_RATIO) : round2(qty);
}

class WaybillMonthlyRegisterModel {
  static async _loadVehicleInfo(vehicleId) {
    const [vehRows] = await db.query(
      `
      SELECT
        id,
        brand_model AS brandModel,
        license_plate AS licensePlate
      FROM vehicles
      WHERE id = ?
      LIMIT 1
      `,
      [vehicleId],
    );

    if (!vehRows[0]) return null;

    let tanks = [];
    try {
      const [tankRows] = await db.query(
        `
        SELECT
          vt.id,
          vt.tank_number AS tankNumber,
          vt.name,
          vt.capacity_liters AS capacityLiters,
          vt.fuel_consumption AS fuelConsumption,
          vt.fuel_type_id AS fuelTypeId,
          ft.name AS fuelTypeName
        FROM vehicle_tanks vt
        LEFT JOIN fuel_types ft ON vt.fuel_type_id = ft.id
        WHERE vt.vehicle_id = ?
        ORDER BY vt.tank_number ASC, vt.created_at ASC
        `,
        [vehicleId],
      );

      tanks = tankRows.map((t) => ({
        id: String(t.id),
        tankNumber: Number(t.tankNumber),
        name: t.name,
        capacityLiters: toNumOrNull(t.capacityLiters),
        fuelConsumption: toNumOrNull(t.fuelConsumption),
        fuelTypeId: t.fuelTypeId || null,
        fuelTypeName: t.fuelTypeName || null,
      }));
    } catch (err) {
      if (err?.code !== "ER_NO_SUCH_TABLE") throw err;
    }

    return {
      id: String(vehRows[0].id),
      brandModel: vehRows[0].brandModel,
      licensePlate: vehRows[0].licensePlate,
      fuelConsumption: null,
      tanks,
    };
  }

  static async _loadCompanyInfo(companyId) {
    try {
      if (companyId) {
        const [rows] = await db.query(
          `
          SELECT
            id,
            company_name AS name,
            owner_info AS ownerInfo,
            address,
            phone,
            ogrn,
            okud,
            okpo
          FROM company_details
          WHERE id = ?
          LIMIT 1
          `,
          [companyId],
        );
        if (rows[0]) return rows[0];
      }

      const [fallbackRows] = await db.query(
        `
        SELECT
          id,
          company_name AS name,
          owner_info AS ownerInfo,
          address,
          phone,
          ogrn,
          okud,
          okpo
        FROM company_details
        LIMIT 1
        `,
      );
      return fallbackRows[0] || null;
    } catch (err) {
      if (err?.code === "ER_NO_SUCH_TABLE") return null;
      throw err;
    }
  }

  static async _loadWaybillsWithMonthRefuelings(
    vehicleId,
    month,
    tankId = null,
  ) {
    const tankFilterSql = tankId ? " AND wr.tank_id = ?" : "";
    const tankParams = tankId ? [tankId] : [];

    // Находим все закрытые/проведённые путевые листы машины, у которых заправки в выбранном месяце
    const [rows] = await db.query(
      `
      SELECT
        w.id,
        w.waybill_number AS waybillNumber,
        w.accounting_number AS accountingNumber,
        w.series,
        w.issue_date AS issueDate,
        w.planned_start_at AS plannedStartAt,
        w.planned_end_at AS plannedEndAt,
        w.actual_start_at AS actualStartAt,
        w.actual_end_at AS actualEndAt,
        w.status,
        w.company_details_id AS companyDetailsId,
        w.start_odometer AS startOdometer,
        w.end_odometer AS endOdometer,
        w.fuel_start AS fuelStart,
        w.fuel_given AS fuelGiven,
        w.fuel_end AS fuelEnd,
        w.created_at AS createdAt,
        e.id AS driverId,
        e.first_name AS driverFirstName,
        e.last_name AS driverLastName,
        e.middle_name AS driverMiddleName,
        e.tab_number AS driverTabNumber,
        MIN(wr.refuel_date) AS firstMonthRefuelDate,
        MAX(wr.refuel_date) AS lastMonthRefuelDate
      FROM waybills w
      INNER JOIN waybill_refuelings wr
        ON wr.waybill_id = w.id
       AND DATE_FORMAT(wr.refuel_date, '%Y-%m') = ?
       ${tankFilterSql}
      LEFT JOIN employees e ON w.employee_id = e.id
      WHERE w.vehicle_id = ?
        AND w.status IN ('CLOSED', 'COMPLETED')
      GROUP BY w.id
      ORDER BY MIN(wr.refuel_date) ASC, w.issue_date ASC, w.created_at ASC, CAST(w.waybill_number AS UNSIGNED) ASC
      `,
      [month, ...tankParams, vehicleId],
    );

    if (rows.length === 0) {
      return {
        waybills: [],
        refuelingsByWaybill: new Map(),
        tankTelemetriesByWaybill: new Map(),
      };
    }

    const waybillIds = rows.map((r) => r.id);
    const placeholders = waybillIds.map(() => "?").join(", ");

    // Загружаем заправки за выбранный месяц (и при необходимости по выбранному баку)
    const refuelingsByWaybill = new Map();
    try {
      const [refRows] = await db.query(
        `
        SELECT
          wr.waybill_id AS waybillId,
          wr.tank_id AS tankId,
          wr.refuel_date AS refuelDate,
          wr.unit,
          wr.quantity,
          wr.equivalent_liters AS equivalentLiters,
          wr.adblue_liters AS adblueLiters
        FROM waybill_refuelings wr
        WHERE wr.waybill_id IN (${placeholders})
          AND DATE_FORMAT(wr.refuel_date, '%Y-%m') = ?
          ${tankFilterSql}
        ORDER BY wr.refuel_date ASC, wr.created_at ASC
        `,
        [...waybillIds, month, ...tankParams],
      );
      for (const rr of refRows) {
        if (!refuelingsByWaybill.has(rr.waybillId)) {
          refuelingsByWaybill.set(rr.waybillId, []);
        }
        refuelingsByWaybill.get(rr.waybillId).push(rr);
      }
    } catch (err) {
      if (err?.code !== "ER_NO_SUCH_TABLE") throw err;
    }

    // Загружаем телеметрию по бакам
    const tankTelemetriesByWaybill = new Map();
    try {
      const ttTankSql = tankId ? " AND wtt.tank_id = ?" : "";
      const [ttRows] = await db.query(
        `
        SELECT
          wtt.waybill_id AS waybillId,
          wtt.tank_id AS tankId,
          wtt.fuel_start AS fuelStart,
          wtt.fuel_end AS fuelEnd,
          wtt.fuel_consumption AS customFuelConsumption,
          vt.fuel_consumption AS defaultFuelConsumption,
          COALESCE(wtt.fuel_consumption, vt.fuel_consumption) AS fuelConsumption
        FROM waybill_tank_telemetries wtt
        LEFT JOIN vehicle_tanks vt ON wtt.tank_id = vt.id
        WHERE wtt.waybill_id IN (${placeholders})
        ${ttTankSql}
        `,
        tankId ? [...waybillIds, tankId] : waybillIds,
      );
      for (const tt of ttRows) {
        if (!tankTelemetriesByWaybill.has(tt.waybillId)) {
          tankTelemetriesByWaybill.set(tt.waybillId, []);
        }
        tankTelemetriesByWaybill.get(tt.waybillId).push(tt);
      }
    } catch (err) {
      if (err?.code !== "ER_NO_SUCH_TABLE") throw err;
    }

    return { waybills: rows, refuelingsByWaybill, tankTelemetriesByWaybill };
  }

  static _resolveRowTankRates(vehicle, tankTelemetries, tankId = null) {
    const telemetryByTankId = new Map();
    for (const tt of tankTelemetries || []) {
      if (tt?.tankId != null) {
        telemetryByTankId.set(String(tt.tankId), tt);
      }
    }

    const filteredVehicleTanks = tankId
      ? (vehicle?.tanks || []).filter((vt) => String(vt.id) === String(tankId))
      : vehicle?.tanks || [];

    const seenTankIds = new Set();
    const tankRates = [];

    for (const vt of filteredVehicleTanks) {
      const tid = String(vt.id);
      seenTankIds.add(tid);
      const tt = telemetryByTankId.get(tid) || null;
      const customCons = toNumOrNull(tt?.customFuelConsumption);
      const defaultCons = toNumOrNull(
        vt.fuelConsumption ?? tt?.defaultFuelConsumption,
      );
      const effectiveCons = customCons !== null ? customCons : defaultCons;

      tankRates.push({
        tankId: tid,
        tankNumber: Number(vt.tankNumber) || tankRates.length + 1,
        tankName: vt.name || `Бак ${vt.tankNumber || tankRates.length + 1}`,
        fuelTypeName: vt.fuelTypeName || null,
        fuelConsumption: effectiveCons,
        customFuelConsumption: customCons,
        defaultFuelConsumption: defaultCons,
        isCustom: customCons !== null,
      });
    }

    for (const tt of tankTelemetries || []) {
      if (tt?.tankId == null) continue;
      const tid = String(tt.tankId);
      if (tankId && tid !== String(tankId)) continue;
      if (seenTankIds.has(tid)) continue;
      seenTankIds.add(tid);

      const customCons = toNumOrNull(tt.customFuelConsumption);
      const defaultCons = toNumOrNull(tt.defaultFuelConsumption);
      const effectiveCons =
        customCons !== null
          ? customCons
          : toNumOrNull(tt.fuelConsumption ?? defaultCons);

      tankRates.push({
        tankId: tid,
        tankNumber: tankRates.length + 1,
        tankName: `Бак ${tankRates.length + 1}`,
        fuelTypeName: null,
        fuelConsumption: effectiveCons,
        customFuelConsumption: customCons,
        defaultFuelConsumption: defaultCons,
        isCustom: customCons !== null,
      });
    }

    const effectiveVals = tankRates
      .map((t) => t.fuelConsumption)
      .filter((v) => v !== null && v > 0);
    const defaultVals = tankRates
      .map((t) => t.defaultFuelConsumption)
      .filter((v) => v !== null && v > 0);

    const fuelConsumptionRate =
      effectiveVals.length > 0
        ? round2(effectiveVals.reduce((acc, v) => acc + v, 0))
        : !tankId && vehicle?.fuelConsumption && vehicle.fuelConsumption > 0
          ? round2(vehicle.fuelConsumption)
          : null;

    const defaultFuelConsumptionRate =
      defaultVals.length > 0
        ? round2(defaultVals.reduce((acc, v) => acc + v, 0))
        : !tankId && vehicle?.fuelConsumption && vehicle.fuelConsumption > 0
          ? round2(vehicle.fuelConsumption)
          : null;

    const isCustomFuelConsumption = tankRates.some((t) => t.isCustom);
    const editableTankId =
      tankRates.length === 1 ? tankRates[0].tankId : tankId ? String(tankId) : null;

    return {
      fuelConsumptionRate,
      defaultFuelConsumptionRate,
      isCustomFuelConsumption,
      editableTankId,
      tankRates,
    };
  }

  static _calcFuelNorm(distanceKm, vehicle, tankTelemetries, tankId = null) {
    if (typeof distanceKm !== "number" || distanceKm <= 0) return null;

    const { fuelConsumptionRate } = this._resolveRowTankRates(
      vehicle,
      tankTelemetries,
      tankId,
    );

    if (fuelConsumptionRate !== null && fuelConsumptionRate > 0) {
      return round2((distanceKm / 100) * fuelConsumptionRate);
    }

    return null;
  }

  static _calcFuelReceivedForMonth(row, monthRefuelings, tankId = null) {
    if (Array.isArray(monthRefuelings) && monthRefuelings.length > 0) {
      const sum = monthRefuelings.reduce((acc, item) => {
        const eq = toNumOrNull(item.equivalentLiters);
        if (eq !== null) return acc + eq;
        return acc + calcEquivalentLiters(item.quantity, item.unit);
      }, 0);
      return round2(sum);
    }

    if (!tankId) {
      const explicitGiven = toNumOrNull(row.fuelGiven);
      if (explicitGiven !== null) {
        return round2(explicitGiven);
      }
    }

    return 0;
  }

  static async buildMonthlyRegister({ vehicleId, month, tankId = null }) {
    const cleanVehicleId = String(vehicleId || "").trim();
    const cleanMonth = String(month || "").trim();
    const cleanTankId =
      tankId !== undefined && tankId !== null && String(tankId).trim() !== ""
        ? String(tankId).trim()
        : null;

    if (!cleanVehicleId) {
      throw new Error("Не выбран автомобиль");
    }
    if (!/^\d{4}-\d{2}$/.test(cleanMonth)) {
      throw new Error("Некорректный формат месяца (ожидается ГГГГ-ММ)");
    }

    const [yearStr, monthStr] = cleanMonth.split("-");
    const yearNum = Number(yearStr);
    const monthIndex = Number(monthStr) - 1;
    if (monthIndex < 0 || monthIndex > 11) {
      throw new Error("Месяц должен быть от 01 до 12");
    }

    const lastDayNum = new Date(
      Date.UTC(yearNum, monthIndex + 1, 0),
    ).getUTCDate();
    const pad2 = (n) => String(n).padStart(2, "0");

    const vehicle = await this._loadVehicleInfo(cleanVehicleId);
    const selectedTank = cleanTankId
      ? vehicle?.tanks?.find((t) => String(t.id) === cleanTankId) || null
      : null;

    const { waybills, refuelingsByWaybill, tankTelemetriesByWaybill } =
      await this._loadWaybillsWithMonthRefuelings(
        cleanVehicleId,
        cleanMonth,
        cleanTankId,
      );

    const firstCompanyId =
      waybills.find((w) => w.companyDetailsId)?.companyDetailsId || null;
    const company = await this._loadCompanyInfo(firstCompanyId);

    const rows = waybills.map((wb, idx) => {
      // В 1-м столбце ("Число месяца") — число открытия/выдачи листа (issue_date)
      const openDate =
        parseDateSafe(wb.issueDate) ||
        parseDateSafe(wb.plannedStartAt) ||
        parseDateSafe(wb.actualStartAt);
      const dayOfMonth = openDate ? getMskDayOfMonth(openDate) : "";

      const driverFullName = [
        wb.driverLastName,
        wb.driverFirstName,
        wb.driverMiddleName,
      ]
        .filter(Boolean)
        .join(" ")
        .trim();

      const startOdometer = toNumOrNull(wb.startOdometer);
      const endOdometer = toNumOrNull(wb.endOdometer);
      const distanceKm =
        startOdometer !== null &&
        endOdometer !== null &&
        endOdometer >= startOdometer
          ? round2(endOdometer - startOdometer)
          : null;

      const refs = refuelingsByWaybill.get(wb.id) || [];
      const tankTelems = tankTelemetriesByWaybill.get(wb.id) || [];

      const matchedTankTelem = cleanTankId
        ? tankTelems.find((tt) => String(tt.tankId) === cleanTankId) || null
        : null;

      const fuelStart = cleanTankId
        ? toNumOrNull(matchedTankTelem?.fuelStart)
        : toNumOrNull(wb.fuelStart);
      const fuelEnd = cleanTankId
        ? toNumOrNull(matchedTankTelem?.fuelEnd)
        : toNumOrNull(wb.fuelEnd);

      const fuelReceived = this._calcFuelReceivedForMonth(
        wb,
        refs,
        cleanTankId,
      );
      const rateInfo = this._resolveRowTankRates(
        vehicle,
        tankTelems,
        cleanTankId,
      );
      const fuelNormLiters =
        typeof distanceKm === "number" &&
        distanceKm > 0 &&
        rateInfo.fuelConsumptionRate !== null &&
        rateInfo.fuelConsumptionRate > 0
          ? round2((distanceKm / 100) * rateInfo.fuelConsumptionRate)
          : null;
      const fuelFactLiters =
        fuelStart !== null && fuelEnd !== null
          ? round2(fuelStart + fuelReceived - fuelEnd)
          : null;

      let economyLiters = null;
      let overrunLiters = null;
      if (fuelNormLiters !== null && fuelFactLiters !== null) {
        const diff = round2(fuelNormLiters - fuelFactLiters);
        if (diff > 0) economyLiters = diff;
        if (diff < 0) overrunLiters = round2(Math.abs(diff));
      }

      const totalGasKg = round2(
        refs
          .filter((r) => r.unit === "KG")
          .reduce((acc, r) => acc + (toNumOrNull(r.quantity) || 0), 0),
      );
      const totalAdblueLiters = round2(
        refs.reduce((acc, r) => acc + (toNumOrNull(r.adblueLiters) || 0), 0),
      );

      const refuelDatesInMonth = [
        ...new Set(
          refs.map((r) => formatDateKey(r.refuelDate)).filter(Boolean),
        ),
      ];

      return {
        lineNumber: idx + 1,
        waybillId: wb.id,
        dayOfMonth,
        waybillNumber: wb.waybillNumber,
        accountingNumber: wb.accountingNumber || null,
        series: wb.series || null,
        driverId: wb.driverId || null,
        driverFullName,
        driverShortName: formatShortName(driverFullName),
        driverTabNumber: wb.driverTabNumber || "",
        startOdometer,
        endOdometer,
        distanceKm,
        fuelStart,
        fuelReceived,
        fuelEnd,
        fuelConsumptionRate: rateInfo.fuelConsumptionRate,
        defaultFuelConsumptionRate: rateInfo.defaultFuelConsumptionRate,
        isCustomFuelConsumption: rateInfo.isCustomFuelConsumption,
        editableTankId: rateInfo.editableTankId,
        tankRates: rateInfo.tankRates,
        fuelNormLiters,
        fuelFactLiters,
        economyLiters,
        overrunLiters,
        totalGasKg,
        totalAdblueLiters,
        issueDate: wb.issueDate,
        actualEndAt: wb.actualEndAt,
        refuelDatesInMonth,
        refuelingsCountInMonth: refs.length,
      };
    });

    const totals = rows.reduce(
      (acc, r) => {
        if (typeof r.distanceKm === "number") {
          acc.distanceKm = round2(acc.distanceKm + r.distanceKm);
        }
        acc.fuelReceived = round2(acc.fuelReceived + (r.fuelReceived || 0));
        if (typeof r.fuelNormLiters === "number") {
          acc.fuelNormLiters = round2(acc.fuelNormLiters + r.fuelNormLiters);
        }
        if (typeof r.fuelFactLiters === "number") {
          acc.fuelFactLiters = round2(acc.fuelFactLiters + r.fuelFactLiters);
        }
        if (typeof r.economyLiters === "number") {
          acc.economyLiters = round2(acc.economyLiters + r.economyLiters);
        }
        if (typeof r.overrunLiters === "number") {
          acc.overrunLiters = round2(acc.overrunLiters + r.overrunLiters);
        }
        acc.totalGasKg = round2(acc.totalGasKg + (r.totalGasKg || 0));
        acc.totalAdblueLiters = round2(
          acc.totalAdblueLiters + (r.totalAdblueLiters || 0),
        );
        return acc;
      },
      {
        waybillsCount: rows.length,
        distanceKm: 0,
        fuelReceived: 0,
        fuelNormLiters: 0,
        fuelFactLiters: 0,
        economyLiters: 0,
        overrunLiters: 0,
        totalGasKg: 0,
        totalAdblueLiters: 0,
      },
    );

    return {
      month: cleanMonth,
      year: yearNum,
      monthNumber: Number(monthStr),
      monthName: MONTHS_RU[monthIndex],
      period: {
        dateFrom: `${yearStr}-${monthStr}-01`,
        dateTo: `${yearStr}-${monthStr}-${pad2(lastDayNum)}`,
        dayFrom: "01",
        dayTo: pad2(lastDayNum),
      },
      tankId: cleanTankId,
      tank: selectedTank,
      availableTanks: vehicle?.tanks || [],
      company,
      vehicle,
      rows,
      totals,
    };
  }
}

module.exports = WaybillMonthlyRegisterModel;
