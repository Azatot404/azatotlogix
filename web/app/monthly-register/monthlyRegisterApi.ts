import { apiFetch } from "@/services/authApi";

export interface TankOption {
  id: string;
  tankNumber: number;
  name?: string | null;
  capacityLiters?: number | null;
  fuelConsumption?: number | null;
  fuelTypeId?: string | null;
  fuelTypeName?: string | null;
}

export interface VehicleOption {
  id: string;
  brandModel?: string | null;
  licensePlate?: string | null;
  garageNumber?: string | null;
  tanks?: TankOption[];
}

export interface PositionOption {
  id: string;
  title: string;
  description?: string | null;
}

export interface EmployeePositionItem {
  id: string;
  title: string;
  description?: string | null;
  isPrimary?: boolean;
}

export interface EmployeeOption {
  id: string;
  tabNumber?: string | null;
  firstName: string;
  lastName: string;
  middleName?: string | null;
  positions?: EmployeePositionItem[];
  position?: {
    id: string;
    title: string;
    description?: string | null;
  } | null;
}

export interface MonthlyRegisterTankRate {
  tankId: string;
  tankNumber: number;
  tankName: string;
  fuelTypeName?: string | null;
  fuelConsumption: number | null;
  customFuelConsumption: number | null;
  defaultFuelConsumption: number | null;
  isCustom: boolean;
}

export interface MonthlyRegisterRow {
  lineNumber: number;
  waybillId: string;
  dayOfMonth: number | string;
  waybillNumber: string;
  accountingNumber?: string | null;
  series?: string | null;
  driverId?: string | null;
  driverFullName: string;
  driverShortName: string;
  driverTabNumber: string;
  startOdometer: number | null;
  endOdometer: number | null;
  distanceKm: number | null;
  fuelStart: number | null;
  fuelReceived: number;
  fuelEnd: number | null;
  fuelConsumptionRate?: number | null;
  defaultFuelConsumptionRate?: number | null;
  isCustomFuelConsumption?: boolean;
  editableTankId?: string | null;
  tankRates?: MonthlyRegisterTankRate[];
  fuelNormLiters: number | null;
  fuelFactLiters: number | null;
  economyLiters: number | null;
  overrunLiters: number | null;
  totalGasKg: number;
  totalAdblueLiters: number;
  issueDate?: string | null;
  actualEndAt?: string | null;
  refuelDatesInMonth?: string[];
  refuelingsCountInMonth?: number;
}

export interface MonthlyRegisterTotals {
  waybillsCount: number;
  distanceKm: number;
  fuelReceived: number;
  fuelNormLiters: number;
  fuelFactLiters: number;
  economyLiters: number;
  overrunLiters: number;
  totalGasKg: number;
  totalAdblueLiters: number;
}

export interface MonthlyRegisterReport {
  month: string;
  year: number;
  monthNumber: number;
  monthName: string;
  period: {
    dateFrom: string;
    dateTo: string;
    dayFrom: string;
    dayTo: string;
  };
  tankId?: string | null;
  tank?: TankOption | null;
  availableTanks?: TankOption[];
  company: {
    id?: string;
    name?: string | null;
    ownerInfo?: string | null;
    address?: string | null;
    phone?: string | null;
    ogrn?: string | null;
    okud?: string | null;
    okpo?: string | null;
    inn?: string | null;
    kpp?: string | null;
  } | null;
  vehicle: {
    id: string;
    brandModel?: string | null;
    licensePlate?: string | null;
    fuelConsumption?: number | null;
    tanks?: TankOption[];
  } | null;
  rows: MonthlyRegisterRow[];
  totals: MonthlyRegisterTotals;
}

export interface ExportMonthlyRegisterParams {
  vehicleId: string;
  month: string;
  tankId?: string | null;
  extraBlankRows?: number;
  reportDate?: string;
  preparedRole?: string;
  preparedName?: string;
  checkedRole?: string;
  checkedName?: string;
  acceptedRole?: string;
  acceptedName?: string;
}

async function parseResponse<T>(
  res: Response,
  fallbackError: string,
): Promise<T> {
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || errData.message || fallbackError);
  }
  return res.json();
}

function extractFileName(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      // ignore decode error
    }
  }
  const asciiMatch = disposition.match(/filename="?([^";]+)"?/i);
  return asciiMatch?.[1]?.trim() || fallback;
}

export const fetchVehicles = async (): Promise<VehicleOption[]> => {
  const res = await apiFetch("/dictionary/vehicles", { method: "GET" });
  return parseResponse<VehicleOption[]>(
    res,
    "Не удалось загрузить список машин",
  );
};

export const fetchEmployees = async (): Promise<EmployeeOption[]> => {
  const res = await apiFetch("/dictionary/employee", { method: "GET" });
  return parseResponse<EmployeeOption[]>(
    res,
    "Не удалось загрузить список персонала",
  );
};

export const fetchPositions = async (): Promise<PositionOption[]> => {
  const res = await apiFetch("/dictionary/positions", { method: "GET" });
  return parseResponse<PositionOption[]>(
    res,
    "Не удалось загрузить список должностей",
  );
};

export const fetchMonthlyRegisterReport = async (params: {
  vehicleId: string;
  month: string;
  tankId?: string | null;
}): Promise<MonthlyRegisterReport> => {
  const query = new URLSearchParams({
    vehicleId: params.vehicleId,
    month: params.month,
  });
  if (params.tankId) {
    query.set("tankId", params.tankId);
  }
  const res = await apiFetch(`/waybills/monthly-register?${query.toString()}`, {
    method: "GET",
  });
  return parseResponse<MonthlyRegisterReport>(
    res,
    "Не удалось сформировать отчёт за месяц",
  );
};

export const downloadMonthlyRegisterExcel = async (
  params: ExportMonthlyRegisterParams,
): Promise<string> => {
  const query = new URLSearchParams({
    vehicleId: params.vehicleId,
    month: params.month,
    extraBlankRows: String(params.extraBlankRows ?? 0),
  });

  if (params.tankId) query.set("tankId", params.tankId);
  if (params.reportDate) query.set("reportDate", params.reportDate);
  if (params.preparedRole) query.set("preparedRole", params.preparedRole);
  if (params.preparedName) query.set("preparedName", params.preparedName);
  if (params.checkedRole) query.set("checkedRole", params.checkedRole);
  if (params.checkedName) query.set("checkedName", params.checkedName);
  if (params.acceptedRole) query.set("acceptedRole", params.acceptedRole);
  if (params.acceptedName) query.set("acceptedName", params.acceptedName);

  const res = await apiFetch(
    `/waybills/monthly-register/export?${query.toString()}`,
    { method: "GET" },
  );

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(
      errData.error || errData.message || "Не удалось скачать Excel",
    );
  }

  const blob = await res.blob();
  const fallbackName = `reestr_${params.month}.xlsx`;
  const fileName = extractFileName(
    res.headers.get("Content-Disposition"),
    fallbackName,
  );

  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);

  return fileName;
};

export const updateWaybillTankConsumption = async (params: {
  waybillId: string;
  tankId: string;
  fuelConsumption: number | null;
}): Promise<unknown> => {
  const res = await apiFetch(
    `/waybills/${encodeURIComponent(params.waybillId)}/tank-consumption`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tankId: params.tankId,
        fuelConsumption: params.fuelConsumption,
      }),
    },
  );
  return parseResponse<unknown>(
    res,
    "Не удалось обновить норму расхода топлива для путевого листа",
  );
};