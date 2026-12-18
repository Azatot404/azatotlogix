import {
  WaybillStatus,
  Waybill,
  WaybillTrailer,
  WaybillRoutePoint,
} from "../waybillsApi";

export const MSK_TIME_ZONE = "Europe/Moscow";

export const STATUS_CONFIG: Record<
  WaybillStatus,
  {
    label: string;
    color: "default" | "primary" | "warning" | "success" | "error";
  }
> = {
  DRAFT: { label: "Черновик", color: "default" },
  CREATED: { label: "Оформлен", color: "primary" },
  IN_PROGRESS: { label: "В рейсе", color: "warning" },
  CLOSED: { label: "Закрыт", color: "success" },
  CANCELLED: { label: "Отменён", color: "error" },
};

const mskPartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: MSK_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const mskRuDateFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: MSK_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const mskRuDateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: MSK_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function getMskParts(date: Date = new Date()) {
  const parts = mskPartsFormatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const rawHour = get("hour");
  const hour = (rawHour === "24" ? "00" : rawHour).padStart(2, "0");
  return {
    year: get("year"),
    month: get("month").padStart(2, "0"),
    day: get("day").padStart(2, "0"),
    hour,
    minute: get("minute").padStart(2, "0"),
  };
}

function getMskOffsetString(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): string {
  const utcProbe = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  const parts = mskPartsFormatter.formatToParts(utcProbe);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const rawHour = get("hour");
  const normHour = rawHour === "24" ? 0 : Number(rawHour);
  const mskAsUtcMs = Date.UTC(
    Number(get("year")),
    Number(get("month")) - 1,
    Number(get("day")),
    normHour,
    Number(get("minute")),
    0,
  );
  const offsetMinutes = Math.round((mskAsUtcMs - utcProbe.getTime()) / 60000);
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absMin = Math.abs(offsetMinutes);
  const offH = String(Math.floor(absMin / 60)).padStart(2, "0");
  const offM = String(absMin % 60).padStart(2, "0");
  return `${sign}${offH}:${offM}`;
}

function buildValidatedMskDate(
  y: number,
  m: number,
  d: number,
  hh = 0,
  mm = 0,
): Date | null {
  if (
    !Number.isInteger(y) ||
    !Number.isInteger(m) ||
    !Number.isInteger(d) ||
    !Number.isInteger(hh) ||
    !Number.isInteger(mm) ||
    m < 1 ||
    m > 12 ||
    d < 1 ||
    d > 31 ||
    hh < 0 ||
    hh > 23 ||
    mm < 0 ||
    mm > 59
  ) {
    return null;
  }
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const offset = getMskOffsetString(y, m, d, hh, mm);
  const dt = new Date(
    `${String(y).padStart(4, "0")}-${pad2(m)}-${pad2(d)}T${pad2(hh)}:${pad2(mm)}:00${offset}`,
  );
  if (Number.isNaN(dt.getTime())) return null;
  const actual = getMskParts(dt);
  if (
    Number(actual.year) !== y ||
    Number(actual.month) !== m ||
    Number(actual.day) !== d
  ) {
    return null;
  }
  return dt;
}

export function parseAsMskDate(dateStr: string): Date | null {
  const str = dateStr.trim();
  if (!str) return null;

  // Строка без явного часового пояса ("YYYY-MM-DD HH:mm[:ss]" или "YYYY-MM-DDTHH:mm[:ss]") трактуется как МСК
  const naiveDateTimeMatch = str.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/,
  );
  if (naiveDateTimeMatch) {
    const [, y, m, d, hh, mm] = naiveDateTimeMatch;
    return buildValidatedMskDate(
      Number(y),
      Number(m),
      Number(d),
      Number(hh),
      Number(mm),
    );
  }

  // Только дата ("YYYY-MM-DD") — полночь по МСК
  const dateOnlyMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return buildValidatedMskDate(Number(y), Number(m), Number(d), 0, 0);
  }

  const dt = new Date(str);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function getMskTodayISO(): string {
  const p = getMskParts(new Date());
  return `${p.year}-${p.month}-${p.day}`;
}

export function formatDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const str = String(dateStr).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return `${match[3]}.${match[2]}.${match[1]}`;
  }
  const d = parseAsMskDate(str);
  if (!d) return str.slice(0, 10);
  return mskRuDateFormatter.format(d);
}

export function formatDateTime(dateStr?: string | null) {
  if (!dateStr) return "—";
  const str = String(dateStr).trim();
  const d = parseAsMskDate(str);
  if (!d) return str;
  const formatted = mskRuDateTimeFormatter.format(d);
  return formatted.replace(/,?\s+/, ", ");
}

export function toInputDate(dateStr?: string | null) {
  if (!dateStr) return getMskTodayISO();
  const str = String(dateStr).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (match) {
    return match[1];
  }
  const d = parseAsMskDate(str);
  if (!d) return getMskTodayISO();
  const p = getMskParts(d);
  return `${p.year}-${p.month}-${p.day}`;
}

export function toDateTimeLocalInput(dateStr?: string | null): string {
  if (!dateStr) return "";
  const str = String(dateStr).trim();
  const d = parseAsMskDate(str);
  if (!d) return "";
  const p = getMskParts(d);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function getNowDateTimeLocal(): string {
  const p = getMskParts(new Date());
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function addMinutesToDateTimeLocal(
  dateStr: string | null | undefined,
  minutes: number,
): string {
  if (!dateStr || !String(dateStr).trim()) return "";
  const d = parseAsMskDate(String(dateStr).trim());
  if (!d) return "";
  const shifted = new Date(d.getTime() + minutes * 60 * 1000);
  const p = getMskParts(shifted);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function toIssueDateTimeLocalValue(
  rawIssueDate: string | null | undefined,
  fallbackDateTime: string,
): string {
  if (!rawIssueDate) return fallbackDateTime;
  const trimmed = String(rawIssueDate).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const dt = toDateTimeLocalInput(trimmed);
  if (dt) return dt;
  const dateOnly = toInputDate(trimmed);
  if (dateOnly) return `${dateOnly}T00:00`;
  return fallbackDateTime;
}

export function resolveReferenceDateForPreviousTelemetry(params: {
  plannedStartAt?: string | null;
  issueDate?: string | null;
}): string {
  const planned = params.plannedStartAt?.trim();
  if (planned) {
    return planned.includes("T") ? planned : `${planned}T08:00:00`;
  }
  const issue = params.issueDate?.trim();
  if (issue) {
    return issue.includes("T") ? issue : `${issue}T08:00:00`;
  }
  return "";
}

export function getWaybillTrailers(wb?: Waybill | null): WaybillTrailer[] {
  if (!wb) return [];
  if (Array.isArray(wb.trailers) && wb.trailers.length > 0) {
    return wb.trailers;
  }
  return wb.trailer ? [wb.trailer] : [];
}

export function formatRoutePointLabel(point?: WaybillRoutePoint | null): string {
  return (
    point?.displayText?.trim() ||
    point?.clientName?.trim() ||
    point?.locationText?.trim() ||
    point?.address?.trim() ||
    "—"
  );
}

export function shouldIgnoreDialogEscapeClose(
  event: object,
  reason: "backdropClick" | "escapeKeyDown",
): boolean {
  if (reason !== "escapeKeyDown") return false;
  const target = (event as { target?: unknown })?.target;
  if (
    typeof HTMLElement !== "undefined" &&
    target instanceof HTMLElement &&
    target.closest('[role="combobox"][aria-expanded="true"]')
  ) {
    return true;
  }
  if (
    typeof document !== "undefined" &&
    document.querySelector(
      '[role="combobox"][aria-expanded="true"], .MuiAutocomplete-popper',
    )
  ) {
    return true;
  }
  return false;
}

export function validateRequiredTanks(
  vehicleTanks: Array<{ id: string | number; name?: string | null; tankNumber?: number | null }>,
  valuesByTankId: Record<string, string>,
  stageLabel: "при выезде" | "при возвращении",
): string | null {
  if (!Array.isArray(vehicleTanks) || vehicleTanks.length === 0) {
    return null;
  }

  const missingNames: string[] = [];
  for (let i = 0; i < vehicleTanks.length; i++) {
    const tank = vehicleTanks[i];
    const tid = String(tank.id);
    const raw = valuesByTankId[tid];
    const label = tank.name || `Бак ${tank.tankNumber ?? i + 1}`;
    if (raw === undefined || raw.trim() === "") {
      missingNames.push(label);
      continue;
    }
    const parsed = Number(raw.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < 0) {
      return `Некорректный остаток топлива ${stageLabel} для «${label}» (укажите число ≥ 0)`;
    }
  }

  if (missingNames.length > 0) {
    return `Укажите остаток топлива ${stageLabel} для каждого бака машины (можно указать 0): не заполнено — ${missingNames.join(", ")}`;
  }

  return null;
}