const fs = require("fs/promises");
const path = require("path");
const JSZip = require("jszip");

const MSK_TIME_ZONE = "Europe/Moscow";

const MONTHS_RU = [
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

const mskDateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: MSK_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function getMskOffsetString(year, month, day, hour, minute, second) {
  // Вычисляем смещение МСК для конкретной календарной даты (на случай исторических сдвигов)
  const utcProbe = new Date(
    Date.UTC(year, month - 1, day, hour, minute, second),
  );
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: MSK_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(utcProbe);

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

function parseDateSafe(value, fallback = null) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? fallback : value;
  }

  const str = String(value).trim();
  if (!str) return fallback;

  // Строка без таймзоны ("YYYY-MM-DD HH:mm[:ss]" или "YYYY-MM-DDTHH:mm[:ss]") трактуется как время в МСК
  const naiveDateTimeMatch = str.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/,
  );
  if (naiveDateTimeMatch) {
    const [, y, m, d, hh, mm, ss = "00"] = naiveDateTimeMatch;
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
    return Number.isNaN(parsedMsk.getTime()) ? fallback : parsedMsk;
  }

  // Только дата ("YYYY-MM-DD") — полночь по МСК
  const dateOnlyMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    const offset = getMskOffsetString(Number(y), Number(m), Number(d), 0, 0, 0);
    const parsedMsk = new Date(`${y}-${m}-${d}T00:00:00${offset}`);
    return Number.isNaN(parsedMsk.getTime()) ? fallback : parsedMsk;
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

function formatDateParts(date) {
  if (!date || Number.isNaN(date.getTime())) {
    return {
      day: "",
      month: "",
      monthNum: "",
      year: "",
      dateStr: "",
      timeStr: "",
      hour: "",
      minute: "",
    };
  }

  const parts = mskDateTimeFormatter.formatToParts(date);
  const getPart = (type) => parts.find((p) => p.type === type)?.value || "";

  const day = getPart("day").padStart(2, "0");
  const monthNum = getPart("month").padStart(2, "0");
  const monthIndex = Number(monthNum) - 1;
  const month = MONTHS_RU[monthIndex] || "";
  const year = getPart("year");
  const rawHour = getPart("hour");
  const hour = (rawHour === "24" ? "00" : rawHour).padStart(2, "0");
  const minute = getPart("minute").padStart(2, "0");

  return {
    day,
    month,
    monthNum,
    year,
    dateStr: `${day}.${monthNum}.${year}`,
    timeStr: `${hour}:${minute}`,
    hour,
    minute,
  };
}

function formatFactDateTime(parts) {
  if (!parts || !parts.day || !parts.monthNum || !parts.timeStr) return "";
  const shortYear = parts.year ? String(parts.year).slice(-2) : "";
  const datePart = shortYear
    ? `${parts.day}.${parts.monthNum}.${shortYear}`
    : `${parts.day}.${parts.monthNum}`;
  return `${datePart} ${parts.timeStr}`;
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

function formatTrailerBrandTwoWords(brandModel) {
  if (!brandModel || String(brandModel).trim() === "") return "-";
  const trimmed = String(brandModel).trim();
  if (trimmed === "-") return "-";
  const words = trimmed.split(/\s+/).filter(Boolean);
  return words.slice(0, 2).join(" ");
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function normalizeTextValue(val) {
  if (val === undefined || val === null) return "";
  return String(val).trim();
}

function getManualLocationText(routePoint = {}, fallbackText = null) {
  const candidates = [
    routePoint?.locationText,
    routePoint?.location_text,
    fallbackText,
  ];
  for (const candidate of candidates) {
    const normalized = normalizeTextValue(candidate);
    if (normalized) return normalized;
  }

  const displayText = normalizeTextValue(routePoint?.displayText);
  if (displayText) {
    const clientName = normalizeTextValue(
      routePoint?.clientName ?? routePoint?.client?.name,
    );
    const addr = [
      normalizeTextValue(routePoint?.city),
      normalizeTextValue(routePoint?.address ?? routePoint?.client?.address),
    ]
      .filter(Boolean)
      .join(", ");
    const combined = [clientName, addr].filter(Boolean).join(" — ");
    if (!combined || displayText !== combined) {
      return displayText;
    }
  }

  return "";
}

function resolveRouteAddressText(routePoint = {}, fallbackText = null) {
  const manualText = getManualLocationText(routePoint, fallbackText);
  if (manualText) return manualText;

  return [
    normalizeTextValue(routePoint?.city),
    normalizeTextValue(routePoint?.address ?? routePoint?.client?.address),
  ]
    .filter(Boolean)
    .join(", ");
}

function getTrailersList(waybill) {
  if (Array.isArray(waybill.trailers) && waybill.trailers.length > 0) {
    return waybill.trailers.filter(Boolean);
  }
  if (waybill.trailer) {
    return [waybill.trailer];
  }
  return [];
}

function formatDriverLicenseInfo(driver) {
  if (!driver) return "";
  const license = driver.license || null;
  const number = license?.number || driver.licenseNumber || "";
  const issueDateRaw = license?.issueDate || driver.licenseIssueDate || null;

  if (!number && !issueDateRaw) return "";
  if (issueDateRaw) {
    const parsed = parseDateSafe(issueDateRaw, null);
    const formattedDate = parsed
      ? formatDateParts(parsed).dateStr
      : String(issueDateRaw);
    return number ? `${number} от ${formattedDate}` : `от ${formattedDate}`;
  }
  return String(number);
}

function formatDriverCategories(driver) {
  if (!driver) return "";
  const rawCats = driver.license?.categories || driver.categories || [];
  if (!Array.isArray(rawCats)) return String(rawCats || "");

  return rawCats
    .map((c) => (typeof c === "string" ? c : c?.code))
    .filter(Boolean)
    .join(", ");
}

function getRefueledFuelLiters(waybill) {
  if (
    waybill.telemetry?.fuelGiven != null &&
    waybill.telemetry?.fuelGiven !== ""
  ) {
    return Number(waybill.telemetry.fuelGiven);
  }
  if (
    waybill.refuelingSummary &&
    typeof waybill.refuelingSummary.totalFuelLiters === "number"
  ) {
    return waybill.refuelingSummary.totalFuelLiters;
  }
  if (Array.isArray(waybill.refuelings) && waybill.refuelings.length > 0) {
    return waybill.refuelings.reduce((sum, item) => {
      if (typeof item.equivalentLiters === "number") {
        return sum + item.equivalentLiters;
      }
      if (item.unit === "LITERS") {
        return sum + Number(item.quantity || 0);
      }
      return sum;
    }, 0);
  }
  return 0;
}

function getRefuelingLitersForItem(item) {
  if (!item) return 0;
  if (typeof item.equivalentLiters === "number") {
    return Number(item.equivalentLiters);
  }
  if (item.unit === "LITERS") {
    return Number(item.quantity || 0);
  }
  return Number(item.quantity || 0);
}

function parseOptionalNumber(val) {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function buildVehicleTanksList(waybill, distance) {
  const vehicleTanks = Array.isArray(waybill.vehicle?.tanks)
    ? waybill.vehicle.tanks
    : [];
  const tankTelemetries = Array.isArray(waybill.telemetry?.tanks)
    ? waybill.telemetry.tanks
    : [];
  const refuelings = Array.isArray(waybill.refuelings)
    ? waybill.refuelings
    : [];

  const telemetryByTankId = new Map();
  const telemetryByTankNumber = new Map();
  for (const tt of tankTelemetries) {
    if (tt?.tankId != null) {
      telemetryByTankId.set(String(tt.tankId), tt);
    }
    if (tt?.tankNumber != null) {
      telemetryByTankNumber.set(Number(tt.tankNumber), tt);
    }
  }

  const refueledByTankId = new Map();
  const refueledByTankNumber = new Map();
  for (const ref of refuelings) {
    const liters = getRefuelingLitersForItem(ref);
    const tid = ref?.tankId ?? ref?.tank?.id ?? null;
    const tnum = ref?.tankNumber ?? ref?.tank?.tankNumber ?? null;
    if (tid != null) {
      const key = String(tid);
      refueledByTankId.set(
        key,
        Number(((refueledByTankId.get(key) || 0) + liters).toFixed(2)),
      );
    } else if (tnum != null) {
      const numKey = Number(tnum);
      refueledByTankNumber.set(
        numKey,
        Number(((refueledByTankNumber.get(numKey) || 0) + liters).toFixed(2)),
      );
    }
  }

  const defaultFuelName =
    refuelings?.[0]?.fuelType?.name ||
    waybill.fuelType?.name ||
    vehicleTanks?.[0]?.fuelType?.name ||
    "ДТ";

  const tanks = [];
  const seenTankIds = new Set();

  for (let i = 0; i < vehicleTanks.length; i++) {
    const vt = vehicleTanks[i];
    const tankNumber = Number(vt.tankNumber) || i + 1;
    const tankId = vt.id != null ? String(vt.id) : null;
    if (tankId) seenTankIds.add(tankId);

    const tt =
      (tankId ? telemetryByTankId.get(tankId) : null) ||
      telemetryByTankNumber.get(tankNumber) ||
      null;

    const rawStart = parseOptionalNumber(
      tt?.fuelStart ?? tt?.startFuel ?? tt?.fuel_start,
    );
    const rawEnd = parseOptionalNumber(
      tt?.fuelEnd ?? tt?.endFuel ?? tt?.fuel_end,
    );

    const given =
      (tankId ? refueledByTankId.get(tankId) : null) ??
      refueledByTankNumber.get(tankNumber) ??
      0;

    const consumption = parseOptionalNumber(
      tt?.customFuelConsumption ??
        tt?.fuelConsumption ??
        tt?.fuel_consumption ??
        vt.fuelConsumption ??
        vt.fuel_consumption,
    );

    const fuelNorm =
      typeof distance === "number" &&
      distance > 0 &&
      consumption !== null &&
      consumption > 0
        ? ((distance / 100) * consumption).toFixed(2)
        : "";

    const fuelFact =
      rawStart !== null && rawEnd !== null
        ? (rawStart + given - rawEnd).toFixed(2)
        : "";

    tanks.push({
      tankNumber,
      name: vt.name || `Бак ${tankNumber}`,
      fuelName: vt.fuelType?.name || tt?.fuelType?.name || defaultFuelName,
      fuelGiven: given > 0 ? given : "",
      fuelStart: rawStart !== null ? rawStart : "",
      fuelEnd: rawEnd !== null ? rawEnd : "",
      fuelNorm,
      fuelFact,
    });
  }

  for (let i = 0; i < tankTelemetries.length; i++) {
    const tt = tankTelemetries[i];
    const tankId = tt?.tankId != null ? String(tt.tankId) : null;
    if (tankId && seenTankIds.has(tankId)) continue;
    if (tankId) seenTankIds.add(tankId);

    const tankNumber = Number(tt?.tankNumber) || tanks.length + 1;
    const rawStart = parseOptionalNumber(
      tt?.fuelStart ?? tt?.startFuel ?? tt?.fuel_start,
    );
    const rawEnd = parseOptionalNumber(
      tt?.fuelEnd ?? tt?.endFuel ?? tt?.fuel_end,
    );
    const given =
      (tankId ? refueledByTankId.get(tankId) : null) ??
      refueledByTankNumber.get(tankNumber) ??
      0;
    const consumption = parseOptionalNumber(
      tt?.fuelConsumption ?? tt?.fuel_consumption,
    );

    const fuelNorm =
      typeof distance === "number" &&
      distance > 0 &&
      consumption !== null &&
      consumption > 0
        ? ((distance / 100) * consumption).toFixed(2)
        : "";

    const fuelFact =
      rawStart !== null && rawEnd !== null
        ? (rawStart + given - rawEnd).toFixed(2)
        : "";

    tanks.push({
      tankNumber,
      name: tt?.name || `Бак ${tankNumber}`,
      fuelName: tt?.fuelType?.name || defaultFuelName,
      fuelGiven: given > 0 ? given : "",
      fuelStart: rawStart !== null ? rawStart : "",
      fuelEnd: rawEnd !== null ? rawEnd : "",
      fuelNorm,
      fuelFact,
    });
  }

  return tanks;
}

function setCellInlineString(rowXml, cellRef, value) {
  if (value === "" || value === undefined || value === null) return rowXml;
  const escaped = escapeXml(String(value));
  const cellRegex = new RegExp(
    `<c\\b([^>]*?\\br="${cellRef}"[^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/c>)`,
  );
  const match = rowXml.match(cellRegex);
  if (!match) return rowXml;

  const fullMatch = match[0];
  const attrs = (match[1] ?? "").replace(/\/+$/, "");
  const styleMatch = attrs.match(/\s+s="([^"]*)"/);
  const styleAttr = styleMatch ? ` s="${styleMatch[1]}"` : "";
  const cleanAttrs = attrs
    .replace(/\s+t="[^"]*"/g, "")
    .replace(/\s+s="[^"]*"/g, "");

  const replacement = `<c${cleanAttrs}${styleAttr} t="inlineStr"><is><t>${escaped}</t></is></c>`;
  return rowXml.replace(fullMatch, replacement);
}

function populateSecondTankRowInSheetXml(sheetXml, tanks) {
  const tank2 = tanks[1];
  if (!tank2) return sheetXml;

  const row23Match = sheetXml.match(/<row\b[^>]*\br="23"[^>]*>[\s\S]*?<\/row>/);
  if (!row23Match) return sheetXml;

  const row23Xml = row23Match[0];
  let updatedRow23Xml = row23Xml;

  const fuelLabel = tank2.fuelName || tank2.name || "";
  if (fuelLabel) {
    updatedRow23Xml = setCellInlineString(updatedRow23Xml, "T23", fuelLabel);
  }
  if (tank2.fuelGiven !== "") {
    updatedRow23Xml = setCellInlineString(
      updatedRow23Xml,
      "W23",
      tank2.fuelGiven,
    );
  }
  if (tank2.fuelStart !== "") {
    updatedRow23Xml = setCellInlineString(
      updatedRow23Xml,
      "Y23",
      tank2.fuelStart,
    );
  }
  if (tank2.fuelEnd !== "") {
    updatedRow23Xml = setCellInlineString(
      updatedRow23Xml,
      "AA23",
      tank2.fuelEnd,
    );
  }

  return sheetXml.replace(row23Xml, updatedRow23Xml);
}

function buildCustomerInfo(waybill, companyName) {
  const toRoute = waybill.route?.to || {};
  const fromRoute = waybill.route?.from || {};

  const manualToText = getManualLocationText(
    toRoute,
    waybill.destinationLocationText ?? waybill.destination_location_text,
  );
  if (manualToText) return manualToText;

  const manualFromText = getManualLocationText(
    fromRoute,
    waybill.departureLocationText ?? waybill.departure_location_text,
  );
  if (manualFromText) return manualFromText;

  const orgName =
    toRoute.clientName ||
    toRoute.client?.name ||
    fromRoute.clientName ||
    fromRoute.client?.name ||
    companyName ||
    "";

  const orgAddress = [
    toRoute.city || fromRoute.city,
    toRoute.address ||
      toRoute.client?.address ||
      fromRoute.address ||
      fromRoute.client?.address ||
      waybill.company?.address,
  ]
    .filter(Boolean)
    .join(", ");

  const parts = [];
  if (orgName) parts.push(orgName);
  if (orgAddress && !orgName.includes(orgAddress)) {
    parts.push(orgAddress);
  }
  return parts.join(", ");
}

function buildReplacements(waybill) {
  const issueDate = parseDateSafe(waybill.issueDate, new Date());
  const issueParts = formatDateParts(issueDate);

  const rawPlannedStart =
    waybill.plannedStartAt ??
    waybill.planned_start_at ??
    waybill.schedule?.plannedStartAt ??
    null;
  const rawPlannedEnd =
    waybill.plannedEndAt ??
    waybill.planned_end_at ??
    waybill.schedule?.plannedEndAt ??
    null;
  const rawActualStart =
    waybill.actualStartAt ??
    waybill.actual_start_at ??
    waybill.schedule?.actualStartAt ??
    null;
  const rawActualEnd =
    waybill.actualEndAt ??
    waybill.actual_end_at ??
    waybill.schedule?.actualEndAt ??
    null;

  const plannedStartDate = parseDateSafe(rawPlannedStart, null);
  const plannedEndDate = parseDateSafe(rawPlannedEnd, null);
  const actualStartDate = parseDateSafe(rawActualStart, null);
  const actualEndDate = parseDateSafe(rawActualEnd, null);

  const validFromDate = plannedStartDate || actualStartDate || issueDate;
  const validToDate =
    plannedEndDate || actualEndDate || plannedStartDate || issueDate;

  const validFromParts = formatDateParts(validFromDate);
  const validToParts = formatDateParts(validToDate);

  const depDate = actualStartDate || plannedStartDate || issueDate;
  const retDate = actualEndDate || plannedEndDate || null;
  const effectiveDepFactDate =
    actualStartDate || (waybill.status === "CLOSED" ? depDate : null);
  const effectiveRetFactDate =
    actualEndDate || (waybill.status === "CLOSED" ? retDate : null);

  const depParts = formatDateParts(depDate);
  const depFactParts = formatDateParts(effectiveDepFactDate);
  const retParts = formatDateParts(retDate);
  const retFactParts = formatDateParts(effectiveRetFactDate);

  const startOdo = parseOptionalNumber(waybill.telemetry?.startOdometer);
  const endOdo = parseOptionalNumber(waybill.telemetry?.endOdometer);
  const hasStartOdo = startOdo !== null;
  const hasEndOdo = endOdo !== null;

  const distance =
    hasStartOdo && hasEndOdo && endOdo >= startOdo ? endOdo - startOdo : "";

  const tanks = buildVehicleTanksList(waybill, distance);
  const tank1 = tanks[0] || null;
  const tank2 = tanks[1] || null;

  const parsedFuelStart = parseOptionalNumber(waybill.telemetry?.fuelStart);
  const parsedFuelEnd = parseOptionalNumber(waybill.telemetry?.fuelEnd);
  const hasFuelStart = parsedFuelStart !== null;
  const hasFuelEnd = parsedFuelEnd !== null;

  const fuelStart = hasFuelStart ? parsedFuelStart : 0;
  const fuelEnd = hasFuelEnd ? parsedFuelEnd : 0;
  const fuelGiven = getRefueledFuelLiters(waybill);

  const fuelFact =
    hasFuelStart && hasFuelEnd
      ? (fuelStart + fuelGiven - fuelEnd).toFixed(2)
      : "";

  const primaryConsumption = parseOptionalNumber(
    waybill.vehicle?.fuelConsumption ??
      waybill.vehicle?.tanks?.[0]?.fuelConsumption,
  );

  const fuelNorm =
    typeof distance === "number" && distance > 0 && primaryConsumption
      ? ((distance / 100) * primaryConsumption).toFixed(2)
      : "";

  const companyName =
    waybill.company?.name || waybill.company?.companyName || "";

  const depLocationText = getManualLocationText(
    waybill.route?.from,
    waybill.departureLocationText ?? waybill.departure_location_text,
  );
  const destLocationText = getManualLocationText(
    waybill.route?.to,
    waybill.destinationLocationText ?? waybill.destination_location_text,
  );

  const depAddr = resolveRouteAddressText(
    waybill.route?.from,
    waybill.departureLocationText ?? waybill.departure_location_text,
  );
  const destAddr = resolveRouteAddressText(
    waybill.route?.to,
    waybill.destinationLocationText ?? waybill.destination_location_text,
  );

  const trailers = getTrailersList(waybill);

  const driver = waybill.driver || null;
  const driverFullName = driver?.fullName || "";
  const driverShortName = formatShortName(driverFullName);
  const driverSnils = driver?.snils || driver?.license?.snils || "";
  const driverLicenseInfo = formatDriverLicenseInfo(driver);
  const driverCategories = formatDriverCategories(driver);

  const dispatcherShortName = formatShortName(
    waybill.dispatcher?.fullName || "",
  );
  const mechanicShortName = formatShortName(waybill.mechanic?.fullName || "");
  const medicShortName = formatShortName(waybill.medic?.fullName || "");
  const taxerShortName = formatShortName(waybill.taxer?.fullName || "");

  const ownerNotes1 = waybill.isDangerousCargo ? "ОПАСНЫЙ ГРУЗ (ДОПОГ)" : "";
  const ownerNotes2 = waybill.ownerMark?.name || "";

  const rawCargoText =
    waybill.cargoDescription ?? waybill.cargo_description ?? "";
  const cargoDescriptionText =
    typeof rawCargoText === "string" ? rawCargoText.trim() : "";

  const cargoDisplayValue = cargoDescriptionText
    ? cargoDescriptionText
    : waybill.isDangerousCargo
      ? "Опасный груз"
      : "";

  const fuelName =
    tank1?.fuelName ||
    waybill.refuelings?.[0]?.fuelType?.name ||
    waybill.fuelType?.name ||
    waybill.vehicle?.tanks?.[0]?.fuelType?.name ||
    "";

  const hasTank2Given = Boolean(tank2 && tank2.fuelGiven !== "");
  const hasTank2Start = Boolean(tank2 && tank2.fuelStart !== "");
  const hasTank2End = Boolean(tank2 && tank2.fuelEnd !== "");

  const fuelGivenRow1 =
    tank1 && tank1.fuelGiven !== ""
      ? tank1.fuelGiven
      : !hasTank2Given && fuelGiven > 0
        ? fuelGiven
        : "";
  const fuelStartRow1 =
    tank1 && tank1.fuelStart !== ""
      ? tank1.fuelStart
      : !hasTank2Start && hasFuelStart
        ? fuelStart
        : "";
  const fuelEndRow1 =
    tank1 && tank1.fuelEnd !== ""
      ? tank1.fuelEnd
      : !hasTank2End && hasFuelEnd
        ? fuelEnd
        : "";

  const accountingNumber = String(
    waybill.accountingNumber ?? waybill.accounting_number ?? "",
  ).trim();
  const waybillNumber = String(waybill.waybillNumber || "").trim();

  const replacements = {
    company_header: [
      companyName,
      waybill.company?.address,
      waybill.company?.ogrn ? `ОГРН ${waybill.company.ogrn}` : "",
    ]
      .filter(Boolean)
      .join(", "),
    series: accountingNumber || waybillNumber,
    waybill_number: waybillNumber,
    company_okud: waybill.company?.okud || "0345004",
    company_okpo: waybill.company?.okpo || "",
    company_full_info: [
      companyName,
      waybill.company?.address,
      waybill.company?.phone ? `т. ${waybill.company.phone}` : "",
    ]
      .filter(Boolean)
      .join(", "),

    issue_day: issueParts.day,
    issue_month: issueParts.month,
    issue_year: issueParts.year,

    valid_from: validFromParts.dateStr,
    valid_to: validToParts.dateStr,
    valid_from_date: validFromParts.dateStr,
    valid_from_time: validFromParts.timeStr,
    valid_from_day: validFromParts.day,
    valid_from_month: validFromParts.month,
    valid_from_year: validFromParts.year,
    valid_to_date: validToParts.dateStr,
    valid_to_time: validToParts.timeStr,
    valid_to_day: validToParts.day,
    valid_to_month: validToParts.month,
    valid_to_year: validToParts.year,

    transport_mode: waybill.transportType?.name || "междугороднее",
    shipment_type: waybill.communicationType?.name || "",
    work_mode_code: "",
    column_code: "",
    brigade_code: "",

    dep_day: depParts.day,
    dep_month: depParts.month,
    dep_hour: actualStartDate || plannedStartDate ? depParts.hour : "",
    dep_min: actualStartDate || plannedStartDate ? depParts.minute : "",
    zero_mileage: "",
    start_odometer: hasStartOdo ? startOdo : "",
    dep_fact_time: effectiveDepFactDate
      ? formatFactDateTime(depFactParts)
      : "",

    ret_day: retParts.day,
    ret_month: retParts.month,
    ret_hour: retDate ? retParts.hour : "",
    ret_min: retDate ? retParts.minute : "",
    end_odometer: hasEndOdo ? endOdo : "",
    ret_fact_time: effectiveRetFactDate
      ? formatFactDateTime(retFactParts)
      : "",

    vehicle_brand: waybill.vehicle?.brandModel || "",
    vehicle_plate: waybill.vehicle?.licensePlate || "",
    vehicle_garage_no: waybill.vehicle?.garageNumber || "-",
    driver_full_name: driverFullName,
    driver_short_name: driverShortName,
    driver_tab_number: driver?.tabNumber || "",
    driver_license_info: driverLicenseInfo,
    driver_categories: driverCategories,
    driver_snils: driverSnils,

    reg_no: "",
    reg_series: "",
    reg_num: "",

    trailer1_brand: formatTrailerBrandTwoWords(trailers[0]?.brandModel),
    trailer1_plate: trailers[0]?.licensePlate || "-",
    trailer1_garage: trailers[0]?.garageNumber || "-",
    trailer2_brand: formatTrailerBrandTwoWords(trailers[1]?.brandModel),
    trailer2_plate: trailers[1]?.licensePlate || "-",
    trailer2_garage: trailers[1]?.garageNumber || "-",
    trailer3_brand: formatTrailerBrandTwoWords(trailers[2]?.brandModel),
    trailer3_plate: trailers[2]?.licensePlate || "-",
    trailer3_garage: trailers[2]?.garageNumber || "-",
    trailer4_brand: formatTrailerBrandTwoWords(trailers[3]?.brandModel),
    trailer4_plate: trailers[3]?.licensePlate || "-",
    trailer4_garage: trailers[3]?.garageNumber || "-",
    accompanying_persons: "-",

    fuel_name: fuelName,
    fuel_code: "",
    fuel_given: fuelGivenRow1,
    fuel_start: fuelStartRow1,
    fuel_end: fuelEndRow1,
    fuel_returned: "",
    fuel_coeff: "",
    equip_hours: "",
    engine_hours: "",

    customer_info: buildCustomerInfo(waybill, companyName),
    arrival_time: "",
    departure_address: depAddr,
    destination_address: destAddr,
    departure_location_text: depLocationText,
    destination_location_text: destLocationText,
    cargo_name: cargoDisplayValue,
    cargo_description: cargoDescriptionText,
    trips_count: distance !== "" ? "1" : "",
    distance_km: distance,
    cargo_weight_tons: "",
    total_trips: distance !== "" ? "1" : "",
    total_distance_km: distance,
    total_tons: "",

    dispatcher_name: dispatcherShortName,
    owner_notes_1: ownerNotes1,
    owner_notes_2: ownerNotes2,
    owner_notes_3: "",
    medic_position: "",
    medic_name: medicShortName,
    mechanic_name: mechanicShortName,

    total_seq_trips: "",
    ttd_count_words: "",

    special_notes_1: "",
    special_notes_2: "",
    special_notes_3: "",
    special_notes_4: "",
    downtime_reason: "",
    downtime_code: "",
    downtime_start: "",
    downtime_end: "",

    fuel_norm_total: fuelNorm,
    fuel_fact_total: fuelFact,
    time_veh_total: "",
    time_tr_total: "",
    time_moving: "",
    time_idle_total: "",
    time_idle_load: "",
    time_idle_over: "",
    time_idle_repair: "",
    res_trips: distance !== "" ? "1" : "",
    res_entries: "",
    mileage_veh_total: distance,
    mileage_tr_total: trailers.length > 0 ? distance : "",
    mileage_veh_loaded: distance,
    mileage_tr_loaded: trailers.length > 0 ? distance : "",
    tons_total: "",
    tons_trailers: "",
    tkm_total: "",
    tkm_trailers: "",
    salary_code: "",
    salary_amount: "",
    veh_brand_code: "",
    tr_brand_code: "",
    veh_work_code: "",
    taxer_name: taxerShortName,
  };

  for (let i = 1; i <= 4; i++) {
    const t = tanks[i - 1] || null;
    replacements[`tank${i}_name`] = t ? t.name : "";
    replacements[`tank${i}_fuel_name`] = t ? t.fuelName : "";
    replacements[`tank${i}_fuel_given`] = t ? t.fuelGiven : "";
    replacements[`tank${i}_fuel_start`] = t ? t.fuelStart : "";
    replacements[`tank${i}_fuel_end`] = t ? t.fuelEnd : "";
    replacements[`tank${i}_fuel_norm`] = t ? t.fuelNorm : "";
    replacements[`tank${i}_fuel_fact`] = t ? t.fuelFact : "";
  }

  for (let i = 1; i <= 4; i++) {
    for (const suffix of [
      "point",
      "arr_day",
      "arr_h",
      "arr_m",
      "dep_h",
      "dep_m",
      "tr_in",
      "tr_out",
      "empty_km",
      "ttd_1",
      "ttd_2",
      "ttd_3",
      "shipper",
    ]) {
      replacements[`seq_${i}_${suffix}`] = "";
    }
  }

  return { replacements, tanks };
}

function replaceTagsInXml(xmlText, replacements) {
  return xmlText.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, key) => {
    const val = replacements[key];
    return val !== undefined && val !== null ? escapeXml(val) : "";
  });
}

function configureTwoPageLayoutBeforeSequenceRow(sheetXml) {
  let updated = sheetXml;

  if (!/<pageSetUpPr\b[^>]*fitToPage="1"/.test(updated)) {
    updated = updated.replace(
      /<sheetPr([^>]*)>/,
      "<sheetPr$1><pageSetUpPr fitToPage=\"1\"/>",
    );
  }

  updated = updated.replace(/<pageSetup\b([^>]*?)\/>/, (_, attrs) => {
    let nextAttrs = attrs
      .replace(/\s+fitToWidth="[^"]*"/g, "")
      .replace(/\s+fitToHeight="[^"]*"/g, "")
      .replace(/\s+orientation="[^"]*"/g, "");
    return `<pageSetup${nextAttrs} fitToWidth="1" fitToHeight="0" orientation="landscape"/>`;
  });

  return updated;
}

function ensureCompactTrailerStyles(stylesXml) {
  const fontsMatch = stylesXml.match(/<fonts\b([^>]*)>([\s\S]*?)<\/fonts>/);
  const bordersMatch = stylesXml.match(
    /<borders\b([^>]*)>([\s\S]*?)<\/borders>/,
  );
  const xfsMatch = stylesXml.match(/<cellXfs\b([^>]*)>([\s\S]*?)<\/cellXfs>/);
  if (!fontsMatch || !bordersMatch || !xfsMatch) {
    return {
      stylesXml,
      styleBrandCompact: "9",
      stylePlateCompact: "9",
      styleGarageCompact: "30",
      rotatedStyleMap: new Map(),
    };
  }

  const fontCountMatch = fontsMatch[1].match(/\bcount="(\d+)"/);
  const existingFontsXml = fontsMatch[2];
  const fontMatches = [
    ...existingFontsXml.matchAll(/<font\b[\s\S]*?<\/font>/g),
  ];
  const baseFontIndex = Math.min(8, Math.max(0, fontMatches.length - 1));
  const baseFontXml = fontMatches[baseFontIndex]?.[0] || "";

  let compactFontXml = baseFontXml;
  if (/<sz\b[^>]*\/?>/.test(compactFontXml)) {
    compactFontXml = compactFontXml.replace(
      /<sz\b([^>]*?)\/?>/,
      (_, attrs) => `<sz${attrs.replace(/\s+val="[^"]*"/g, "")} val="7"/>`,
    );
  } else {
    compactFontXml = compactFontXml.replace(
      /<\/font>$/,
      `<sz val="7"/></font>`,
    );
  }

  const nextFontId = fontCountMatch
    ? Number(fontCountMatch[1])
    : fontMatches.length;

  let updatedStylesXml = stylesXml.replace(
    /<fonts\b([^>]*)>[\s\S]*?<\/fonts>/,
    `<fonts${fontsMatch[1].replace(/\bcount="\d+"/, `count="${nextFontId + 1}"`)}>${existingFontsXml}${compactFontXml}</fonts>`,
  );

  const borderCountMatch = bordersMatch[1].match(/\bcount="(\d+)"/);
  const existingBordersXml = bordersMatch[2];
  const borderMatches = [
    ...existingBordersXml.matchAll(/<border\b[\s\S]*?<\/border>/g),
  ];
  const nextBorderId = borderCountMatch
    ? Number(borderCountMatch[1])
    : borderMatches.length;

  const boxBorderXml = [
    "<border>",
    '<left style="thin"><color rgb="FF000000"/></left>',
    '<right style="thin"><color rgb="FF000000"/></right>',
    '<top style="thin"><color rgb="FF000000"/></top>',
    '<bottom style="thin"><color rgb="FF000000"/></bottom>',
    "<diagonal/>",
    "</border>",
  ].join("");

  updatedStylesXml = updatedStylesXml.replace(
    /<borders\b([^>]*)>[\s\S]*?<\/borders>/,
    `<borders${bordersMatch[1].replace(/\bcount="\d+"/, `count="${nextBorderId + 1}"`)}>${existingBordersXml}${boxBorderXml}</borders>`,
  );

  const xfsSectionMatch = updatedStylesXml.match(
    /<cellXfs\b([^>]*)>([\s\S]*?)<\/cellXfs>/,
  );
  const xfCountMatch = xfsSectionMatch[1].match(/\bcount="(\d+)"/);
  const existingXfsXml = xfsSectionMatch[2];
  const xfMatches = [
    ...existingXfsXml.matchAll(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g),
  ];
  const nextXfIndex = xfMatches.length;

  function makeBoxedCompactXf(srcIndex) {
    const srcXf = xfMatches[srcIndex]?.[0];
    if (!srcXf) return "";
    let nextXf = srcXf
      .replace(/\bfontId="\d+"/, `fontId="${nextFontId}"`)
      .replace(/\bborderId="\d+"/, `borderId="${nextBorderId}"`);

    if (!/\bapplyFont="1"/.test(nextXf)) {
      nextXf = nextXf.replace(/<xf\b/, `<xf applyFont="1"`);
    }
    if (!/\bapplyBorder="1"/.test(nextXf)) {
      nextXf = nextXf.replace(/<xf\b/, `<xf applyBorder="1"`);
    }
    if (!/\bapplyAlignment="1"/.test(nextXf)) {
      nextXf = nextXf.replace(/<xf\b/, `<xf applyAlignment="1"`);
    }

    if (/<alignment\b([^>]*?)\/?>/.test(nextXf)) {
      nextXf = nextXf.replace(/<alignment\b([^>]*?)\/?>/, (_, aAttrs) => {
        const clean = aAttrs
          .replace(/\s+wrapText="[^"]*"/g, "")
          .replace(/\s+vertical="[^"]*"/g, "");
        return `<alignment${clean} wrapText="1" vertical="center"/>`;
      });
    } else if (/\/>$/.test(nextXf)) {
      nextXf = nextXf.replace(
        /\/>$/,
        `><alignment wrapText="1" vertical="center"/></xf>`,
      );
    } else {
      nextXf = nextXf.replace(
        /<\/xf>$/,
        `<alignment wrapText="1" vertical="center"/></xf>`,
      );
    }
    return nextXf;
  }

  const xfBrand = makeBoxedCompactXf(9);
  const xfPlate = makeBoxedCompactXf(9);
  const xfGarage = makeBoxedCompactXf(30);

  const compactXfs = [xfBrand, xfPlate, xfGarage].filter(Boolean);
  const allCurrentXfs = [...xfMatches.map((m) => m[0]), ...compactXfs];

  const rotatedStyleMap = new Map();
  const rotatedXfs = [];
  let currentNewXfIdx = nextXfIndex + compactXfs.length;

  for (let i = 0; i < allCurrentXfs.length; i++) {
    let rotXf = allCurrentXfs[i];
    if (!/\bapplyAlignment="1"/.test(rotXf)) {
      rotXf = rotXf.replace(/<xf\b/, `<xf applyAlignment="1"`);
    }
    if (/<alignment\b([^>]*?)\/?>/.test(rotXf)) {
      rotXf = rotXf.replace(/<alignment\b([^>]*?)\/?>/, (_, aAttrs) => {
        const clean = aAttrs.replace(/\s+textRotation="[^"]*"/g, "");
        return `<alignment${clean} textRotation="180"/>`;
      });
    } else if (/\/>$/.test(rotXf)) {
      rotXf = rotXf.replace(/\/>$/, `><alignment textRotation="180"/></xf>`);
    } else {
      rotXf = rotXf.replace(/<\/xf>$/, `<alignment textRotation="180"/></xf>`);
    }
    rotatedStyleMap.set(String(i), String(currentNewXfIdx));
    rotatedXfs.push(rotXf);
    currentNewXfIdx += 1;
  }

  const addedXfsXml = [...compactXfs, ...rotatedXfs].join("");
  const totalAddedCount = compactXfs.length + rotatedXfs.length;

  if (totalAddedCount > 0) {
    updatedStylesXml = updatedStylesXml.replace(
      /<cellXfs\b([^>]*)>[\s\S]*?<\/cellXfs>/,
      `<cellXfs${xfsSectionMatch[1].replace(/\bcount="\d+"/, `count="${nextXfIndex + totalAddedCount}"`)}>${existingXfsXml}${addedXfsXml}</cellXfs>`,
    );
  }

  return {
    stylesXml: updatedStylesXml,
    styleBrandCompact: xfBrand ? String(nextXfIndex) : "9",
    stylePlateCompact: xfPlate ? String(nextXfIndex + 1) : "9",
    styleGarageCompact: xfGarage ? String(nextXfIndex + 2) : "30",
    rotatedStyleMap,
  };
}

function applyCompactTrailerStylesToSheetXml(
  sheetXml,
  styleBrandCompact,
  stylePlateCompact,
  styleGarageCompact,
) {
  const cellStyles = new Map();
  for (const row of [20, 21, 22, 23]) {
    for (const col of ["C", "D", "E"]) {
      cellStyles.set(`${col}${row}`, styleBrandCompact);
    }
    for (const col of ["J", "K", "L", "M", "N"]) {
      cellStyles.set(`${col}${row}`, stylePlateCompact);
    }
    for (const col of ["Q", "R"]) {
      cellStyles.set(`${col}${row}`, styleGarageCompact);
    }
  }

  let nextXml = sheetXml;
  for (const [ref, styleId] of cellStyles.entries()) {
    nextXml = nextXml.replace(
      new RegExp(`(<c\\b[^>]*\\br="${ref}"[^>]*?)(\\s+s="[^"]*")?([^>]*>)`),
      (_, prefix, _oldS, suffix) => {
        const cleanPrefix = prefix.replace(/\s+s="[^"]*"/g, "");
        const cleanSuffix = suffix.replace(/\s+s="[^"]*"/g, "");
        return `${cleanPrefix} s="${styleId}"${cleanSuffix}`;
      },
    );
  }
  return nextXml;
}

function flipSecondPageUpsideDownInSheetXml(sheetXml, rotatedStyleMap) {
  if (!rotatedStyleMap || rotatedStyleMap.size === 0) return sheetXml;

  let secondPageStartRow = null;
  const manBreakMatch = sheetXml.match(/<brk\b[^>]*\bman="1"[^>]*\bid="(\d+)"/);
  if (manBreakMatch) {
    secondPageStartRow = Number(manBreakMatch[1]) + 1;
  } else {
    for (const match of sheetXml.matchAll(
      /<row\b[^>]*\br="(\d+)"[^>]*>[\s\S]*?<\/row>/g,
    )) {
      if (match[0].includes("ПОСЛЕДОВАТЕЛЬНОСТЬ ВЫПОЛНЕНИЯ ЗАДАНИЯ")) {
        secondPageStartRow = Number(match[1]);
        break;
      }
    }
  }

  if (!secondPageStartRow) return sheetXml;

  return sheetXml.replace(
    /<row\b([^>]*\br="(\d+)"[^>]*)>([\s\S]*?)<\/row>/g,
    (fullRow, rowAttrs, rowNumStr, innerXml) => {
      if (Number(rowNumStr) < secondPageStartRow) {
        return fullRow;
      }

      const rotatedInner = innerXml.replace(
        /<c\b([^>]*?)(\/>|>[\s\S]*?<\/c>)/g,
        (cellMatch, cAttrs, rest) => {
          const sMatch = cAttrs.match(/\bs="(\d+)"/);
          const currentStyle = sMatch ? sMatch[1] : "0";
          const nextStyle = rotatedStyleMap.get(currentStyle) || currentStyle;
          const cleanAttrs = cAttrs.replace(/\s+s="[^"]*"/g, "");
          return `<c${cleanAttrs} s="${nextStyle}"${rest}`;
        },
      );

      return `<row${rowAttrs}>${rotatedInner}</row>`;
    },
  );
}

async function generateWaybillExcelBuffer(waybill) {
  const templateFileName = waybill?.isDangerousCargo
    ? "waybill_4s_split_2_pages_danger.xlsx"
    : "waybill_4s_split_2_pages.xlsx";
  const templatePath = path.join(__dirname, "../templates", templateFileName);
  const fileBuffer = await fs.readFile(templatePath);
  const zip = await JSZip.loadAsync(fileBuffer);
  const { replacements, tanks } = buildReplacements(waybill);

  let styleBrandCompact = "9";
  let stylePlateCompact = "9";
  let styleGarageCompact = "30";
  let rotatedStyleMap = new Map();

  if (zip.files["xl/styles.xml"] && !zip.files["xl/styles.xml"].dir) {
    const rawStyles = await zip.file("xl/styles.xml").async("string");
    const compactStyles = ensureCompactTrailerStyles(rawStyles);
    styleBrandCompact = compactStyles.styleBrandCompact;
    stylePlateCompact = compactStyles.stylePlateCompact;
    styleGarageCompact = compactStyles.styleGarageCompact;
    rotatedStyleMap = compactStyles.rotatedStyleMap;
    zip.file("xl/styles.xml", compactStyles.stylesXml);
  }

  const targetFiles = Object.keys(zip.files).filter(
    (name) =>
      !zip.files[name].dir &&
      (name === "xl/sharedStrings.xml" ||
        /^xl\/worksheets\/sheet\d+\.xml$/.test(name)),
  );

  for (const fileName of targetFiles) {
    let content = await zip.file(fileName).async("string");
    if (/^xl\/worksheets\/sheet\d+\.xml$/.test(fileName)) {
      content = applyCompactTrailerStylesToSheetXml(
        content,
        styleBrandCompact,
        stylePlateCompact,
        styleGarageCompact,
      );
      content = populateSecondTankRowInSheetXml(content, tanks);
      if (fileName === "xl/worksheets/sheet1.xml") {
        content = configureTwoPageLayoutBeforeSequenceRow(content);
      }
      content = flipSecondPageUpsideDownInSheetXml(content, rotatedStyleMap);
    }
    if (content.includes("{{")) {
      content = replaceTagsInXml(content, replacements);
    }
    zip.file(fileName, content);
  }

  return zip.generateAsync({ type: "nodebuffer" });
}

module.exports = { generateWaybillExcelBuffer };
