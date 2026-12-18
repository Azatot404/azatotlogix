import { API_BASE_URL, apiFetch } from "@/services/authApi";
import {
  parseApiErrorResponse,
  toDiagnosticError,
} from "./components/waybillErrorUtils";

export type WaybillStatus =
  | "DRAFT"
  | "CREATED"
  | "IN_PROGRESS"
  | "CLOSED"
  | "CANCELLED";

export type RefuelUnit = "LITERS" | "KG";

export interface DictionaryOption {
  id: string;
  name: string;
}

export interface WaybillEmployeeRef {
  id: string;
  tabNumber?: string | null;
  fullName: string;
}

export interface VehicleTankRef {
  id: string;
  tankNumber?: number;
  name?: string;
  capacityLiters?: number;
  fuelConsumption?: number | null;
  fuelTypeId?: string | null;
  fuelType?: { id: string; name: string } | null;
}

export interface WaybillTankTelemetry {
  id?: string;
  tankId: string;
  tankNumber?: number;
  name?: string;
  capacityLiters?: number | null;
  fuelConsumption?: number | null;
  customFuelConsumption?: number | null;
  defaultFuelConsumption?: number | null;
  fuelTypeId?: string | null;
  fuelType?: { id: string; name: string; description?: string | null } | null;
  fuelStart?: number | null;
  fuelEnd?: number | null;
}

export interface TankTelemetryInput {
  tankId: string;
  fuelStart?: number | null;
  fuelEnd?: number | null;
  fuelConsumption?: number | null;
}

export interface WaybillRefueling {
  id?: string;
  refuelDate: string;
  fuelTypeId?: string | null;
  fuelType?: {
    id: string;
    name: string;
    description?: string | null;
  } | null;
  tankId?: string | null;
  tank?: VehicleTankRef | null;
  unit: RefuelUnit;
  quantity: number;
  equivalentLiters?: number;
  adblueLiters: number;
  notes?: string | null;
}

export interface WaybillTrailer {
  id: string;
  brandModel: string;
  licensePlate: string;
  garageNumber?: string | null;
  payloadCapacity?: number | null;
}

export interface WaybillTelemetry {
  startOdometer?: number | null;
  endOdometer?: number | null;
  fuelStart?: number | null;
  fuelGiven?: number | null;
  fuelEnd?: number | null;
  adblueEnd?: number | null;
  tanks?: WaybillTankTelemetry[];
}

export interface WaybillRoutePoint {
  clientId?: string | null;
  clientName?: string | null;
  addressId?: string | null;
  city?: string | null;
  address?: string | null;
  locationText?: string | null;
  displayText?: string | null;
}

export interface Waybill {
  id: string;
  waybillNumber: string;
  accountingNumber?: string | null;
  series?: string | null;
  issueDate: string;
  plannedStartAt?: string | null;
  plannedEndAt?: string | null;
  actualStartAt?: string | null;
  actualEndAt?: string | null;
  preTripMedicalAt?: string | null;
  postTripMedicalAt?: string | null;
  status: WaybillStatus;
  isDraft?: boolean;
  createdAt?: string;
  isDangerousCargo?: boolean;
  cargoDescription?: string | null;
  departureLocationText?: string | null;
  destinationLocationText?: string | null;
  company: {
    id: string;
    name: string;
    address?: string | null;
    phone?: string | null;
    ogrn?: string | null;
    okud?: string | null;
    okpo?: string | null;
  } | null;
  vehicle: {
    id: string;
    brandModel: string;
    licensePlate: string;
    tanks?: VehicleTankRef[];
  } | null;
  trailer: WaybillTrailer | null;
  trailers?: WaybillTrailer[];
  trailerIds?: string[];
  driver: WaybillEmployeeRef | null;
  dispatcherId?: string | null;
  dispatcher?: WaybillEmployeeRef | null;
  mechanicId?: string | null;
  mechanic?: WaybillEmployeeRef | null;
  route: {
    from: WaybillRoutePoint;
    to: WaybillRoutePoint;
  };
  communicationTypeId?: string | null;
  communicationType?: DictionaryOption | null;
  transportTypeId?: string | null;
  transportType?: DictionaryOption | null;
  ownerMarkId?: string | null;
  ownerMark?: DictionaryOption | null;
  telemetry: WaybillTelemetry;
  refuelings?: WaybillRefueling[];
  refuelingSummary?: {
    totalFuelLiters: number;
    totalGasKg: number;
    totalLiquidLiters: number;
    totalAdblueLiters: number;
  };
}

export interface CreateWaybillPayload {
  waybillNumber?: string;
  accountingNumber?: string | null;
  series?: string;
  issueDate: string;
  plannedStartAt?: string | null;
  plannedEndAt?: string | null;
  actualStartAt?: string | null;
  actualEndAt?: string | null;
  preTripMedicalAt?: string | null;
  postTripMedicalAt?: string | null;
  companyDetailsId?: string;
  vehicleId?: string;
  trailerId?: string;
  trailerIds?: string[];
  employeeId?: string;
  dispatcherId?: string | null;
  mechanicId?: string | null;
  isDangerousCargo?: boolean;
  cargoDescription?: string | null;
  departureClientId?: string;
  departureAddressId?: string;
  departureLocationText?: string | null;
  destinationClientId?: string;
  destinationAddressId?: string;
  destinationLocationText?: string | null;
  communicationTypeId?: string | null;
  transportTypeId?: string | null;
  ownerMarkId?: string | null;
  startOdometer?: number;
  fuelStart?: number;
  tankTelemetries?: TankTelemetryInput[];
  status?: WaybillStatus;
  refuelings?: WaybillRefueling[];
}

export interface UpdateWaybillPayload extends Partial<CreateWaybillPayload> {
  endOdometer?: number | null;
  fuelGiven?: number | null;
  fuelEnd?: number | null;
  adblueEnd?: number | null;
  tankTelemetries?: TankTelemetryInput[];
  refuelings?: WaybillRefueling[];
}

export interface FetchWaybillsParams {
  vehicleId?: string;
  closed?: boolean;
  status?: WaybillStatus | string;
  month?: string; // 'YYYY-MM'
  includeDrafts?: boolean;
  page?: number;
  limit?: number;
  search?: string;
  sortDir?: "asc" | "desc";
}

export interface PaginatedWaybillsResponse {
  items: Waybill[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats: {
    total: number;
    active: number;
    closed: number;
  };
}

export interface FleetVehicleStat {
  vehicleId: string;
  brandModel: string;
  licensePlate: string;
  waybillsCount: number;
  closedCount: number;
  activeCount: number;
  distanceKm: number;
  fuelGiven: number;
  fuelConsumed: number;
  avgConsumptionPer100: number | null;
}

export interface FleetDriverStat {
  driverId: string;
  fullName: string;
  tabNumber: string;
  waybillsCount: number;
  closedCount: number;
  activeCount: number;
  distanceKm: number;
  fuelGiven: number;
  fuelConsumed: number;
  avgConsumptionPer100: number | null;
}

export interface FleetMonthStat {
  month: string;
  waybillsCount: number;
  closedCount: number;
  distanceKm: number;
  fuelGiven: number;
  fuelConsumed: number;
}

export interface FleetStatsResponse {
  month: string | null;
  summary: {
    totalWaybills: number;
    closedWaybills: number;
    activeWaybills: number;
    draftWaybills: number;
    totalDistanceKm: number;
    totalFuelGiven: number;
    totalFuelConsumed: number;
    vehiclesCount: number;
    activeVehiclesCount: number;
  };
  byVehicle: FleetVehicleStat[];
  byDriver: FleetDriverStat[];
  byMonth: FleetMonthStat[];
}

export function getWaybillDownloadUrl(id: string) {
  return `${API_BASE_URL}/waybills/${id}/export-xlsx`;
}

async function safeApiFetch(
  path: string,
  init: RequestInit,
  fallbackRu: string,
  frontendWhere: string,
): Promise<Response> {
  try {
    return await apiFetch(path, init);
  } catch (err) {
    throw toDiagnosticError(err, fallbackRu, frontendWhere);
  }
}

export const fetchNextWaybillNumber = async (): Promise<string> => {
  const endpoint = "/waybills/next-number";
  const res = await safeApiFetch(
    endpoint,
    { method: "GET" },
    "Не удалось получить номер путевого листа",
    "waybillsApi.ts -> fetchNextWaybillNumber",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Не удалось получить номер путевого листа",
      "waybillsApi.ts -> fetchNextWaybillNumber",
      `GET ${endpoint}`,
    );
  }
  const data = await res.json();
  return String(data?.nextNumber ?? data?.waybillNumber ?? "0001");
};

export const fetchWaybills = async (
  params: FetchWaybillsParams = {},
): Promise<Waybill[]> => {
  const qs = new URLSearchParams();
  if (params.vehicleId) qs.set("vehicleId", params.vehicleId);
  if (typeof params.closed === "boolean")
    qs.set("closed", String(params.closed));
  if (params.status) qs.set("status", String(params.status));
  if (params.month) qs.set("month", params.month);
  if (typeof params.includeDrafts === "boolean")
    qs.set("includeDrafts", String(params.includeDrafts));

  const query = qs.toString();
  const endpoint = `/waybills${query ? `?${query}` : ""}`;
  const res = await safeApiFetch(
    endpoint,
    { method: "GET" },
    "Не удалось загрузить список путевых листов",
    "waybillsApi.ts -> fetchWaybills",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Не удалось загрузить список путевых листов",
      "waybillsApi.ts -> fetchWaybills",
      `GET ${endpoint}`,
    );
  }
  const data = await res.json();
  return Array.isArray(data) ? data : (data?.items ?? []);
};

export const fetchWaybillsPage = async (
  params: FetchWaybillsParams = {},
): Promise<PaginatedWaybillsResponse> => {
  const qs = new URLSearchParams();
  qs.set("paginated", "true");
  if (params.page) qs.set("page", String(params.page));
  if (params.limit === -1) qs.set("limit", "all");
  else if (params.limit) qs.set("limit", String(params.limit));
  if (params.vehicleId) qs.set("vehicleId", params.vehicleId);
  if (typeof params.closed === "boolean")
    qs.set("closed", String(params.closed));
  if (params.status) qs.set("status", String(params.status));
  if (params.month) qs.set("month", params.month);
  if (typeof params.includeDrafts === "boolean")
    qs.set("includeDrafts", String(params.includeDrafts));
  if (params.search && params.search.trim())
    qs.set("search", params.search.trim());
  if (params.sortDir) qs.set("sortDir", params.sortDir);

  const endpoint = `/waybills?${qs.toString()}`;
  const res = await safeApiFetch(
    endpoint,
    { method: "GET" },
    "Не удалось загрузить список путевых листов",
    "waybillsApi.ts -> fetchWaybillsPage",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Не удалось загрузить список путевых листов",
      "waybillsApi.ts -> fetchWaybillsPage",
      `GET ${endpoint}`,
    );
  }
  const data = await res.json();
  if (Array.isArray(data)) {
    return {
      items: data,
      total: data.length,
      page: 1,
      limit: data.length || 25,
      totalPages: 1,
      stats: {
        total: data.length,
        active: data.filter(
          (w) =>
            w.status === "DRAFT" ||
            w.status === "CREATED" ||
            w.status === "IN_PROGRESS",
        ).length,
        closed: data.filter((w) => w.status === "CLOSED").length,
      },
    };
  }
  return data as PaginatedWaybillsResponse;
};

export const fetchFleetStats = async (
  month?: string,
): Promise<FleetStatsResponse> => {
  const qs = new URLSearchParams();
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    qs.set("month", month);
  }
  const query = qs.toString();
  const endpoint = `/waybills/fleet-stats${query ? `?${query}` : ""}`;
  const res = await safeApiFetch(
    endpoint,
    { method: "GET" },
    "Не удалось загрузить статистику по автопарку",
    "waybillsApi.ts -> fetchFleetStats",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Не удалось загрузить статистику по автопарку",
      "waybillsApi.ts -> fetchFleetStats",
      `GET ${endpoint}`,
    );
  }
  return res.json();
};

export const fetchWaybillById = async (id: string): Promise<Waybill> => {
  const endpoint = `/waybills/${id}`;
  const res = await safeApiFetch(
    endpoint,
    { method: "GET" },
    "Не удалось загрузить путевой лист",
    "waybillsApi.ts -> fetchWaybillById",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Путевой лист не найден",
      "waybillsApi.ts -> fetchWaybillById",
      `GET ${endpoint}`,
    );
  }
  return res.json();
};

export const createWaybill = async (
  data: CreateWaybillPayload,
): Promise<Waybill> => {
  const endpoint = "/waybills";
  const res = await safeApiFetch(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    "Ошибка при создании путевого листа",
    "waybillsApi.ts -> createWaybill",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Ошибка при создании путевого листа",
      "waybillsApi.ts -> createWaybill",
      `POST ${endpoint}`,
    );
  }
  return res.json();
};

export const updateWaybill = async (
  id: string,
  data: UpdateWaybillPayload,
): Promise<Waybill> => {
  const endpoint = `/waybills/${id}`;
  const res = await safeApiFetch(
    endpoint,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
    "Ошибка при обновлении путевого листа",
    "waybillsApi.ts -> updateWaybill",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Ошибка при обновлении путевого листа",
      "waybillsApi.ts -> updateWaybill",
      `PUT ${endpoint}`,
    );
  }
  return res.json();
};

export const deleteWaybill = async (id: string): Promise<void> => {
  const endpoint = `/waybills/${id}`;
  const res = await safeApiFetch(
    endpoint,
    { method: "DELETE" },
    "Ошибка при удалении путевого листа",
    "waybillsApi.ts -> deleteWaybill",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Ошибка при удалении путевого листа",
      "waybillsApi.ts -> deleteWaybill",
      `DELETE ${endpoint}`,
    );
  }
};

export type WaybillExportFormat = "xlsx" | "pdf";

export async function downloadWaybillFile(
  id: string,
  format: WaybillExportFormat = "xlsx",
  waybillNumber?: string,
): Promise<void> {
  const normalizedFormat: WaybillExportFormat =
    format === "pdf" ? "pdf" : "xlsx";
  const endpoint = `/waybills/${encodeURIComponent(id)}/export?format=${normalizedFormat}`;
  const res = await safeApiFetch(
    endpoint,
    { method: "GET" },
    `Не удалось скачать файл ${normalizedFormat.toUpperCase()}`,
    "waybillsApi.ts -> downloadWaybillFile",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      `Не удалось скачать файл ${normalizedFormat.toUpperCase()}`,
      "waybillsApi.ts -> downloadWaybillFile",
      `GET ${endpoint}`,
    );
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `waybill_${waybillNumber || id}.${normalizedFormat}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export async function downloadWaybillExcel(
  id: string,
  waybillNumber?: string,
): Promise<void> {
  return downloadWaybillFile(id, "xlsx", waybillNumber);
}


export interface PreviousTelemetryTank {
  tankId: string;
  fuelStart: number | null;
  fuelEnd: number | null;
}

export interface PreviousWaybillTelemetry {
  sourceWaybillId: string;
  sourceWaybillNumber: string;
  sourceIssueDate?: string | null;
  sourcePlannedStartAt?: string | null;
  sourceActualStartAt?: string | null;
  sourceActualEndAt?: string | null;
  sourcePlannedEndAt?: string | null;
  startOdometer: number | null;
  fuelStart: number | null;
  fuelEnd: number | null;
  tanks: PreviousTelemetryTank[];
}

export const fetchPreviousWaybillTelemetry = async (params: {
  vehicleId: string;
  referenceDate?: string;
  excludeWaybillId?: string;
}): Promise<PreviousWaybillTelemetry | null> => {
  const qs = new URLSearchParams({ vehicleId: params.vehicleId });
  if (params.referenceDate) qs.set("referenceDate", params.referenceDate);
  if (params.excludeWaybillId)
    qs.set("excludeWaybillId", params.excludeWaybillId);

  const endpoint = `/waybills/previous-telemetry?${qs.toString()}`;
  const res = await safeApiFetch(
    endpoint,
    { method: "GET" },
    "Не удалось получить телеметрию предыдущего путевого листа",
    "waybillsApi.ts -> fetchPreviousWaybillTelemetry",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Не удалось получить телеметрию предыдущего путевого листа",
      "waybillsApi.ts -> fetchPreviousWaybillTelemetry",
      `GET ${endpoint}`,
    );
  }
  const data = await res.json();
  return data?.telemetry ?? null;
};

export type WaybillAuditAction =
  | "CREATE"
  | "UPDATE"
  | "DELETE"
  | "ADD_REFUELING"
  | "DELETE_REFUELING"
  | "RESTORE";

export interface WaybillAuditFieldChange {
  field: string;
  label: string;
  before: string | null;
  after: string | null;
}

export interface WaybillAuditLogItem {
  id: string;
  waybillId: string | null;
  waybillNumber: string | null;
  actorUserId: string | null;
  actorEmail: string | null;
  actorName: string | null;
  action: WaybillAuditAction;
  summary: string | null;
  changes: WaybillAuditFieldChange[];
  canRestore?: boolean;
  ipAddress: string | null;
  createdAt: string;
}

export const fetchWaybillHistory = async (
  waybillId: string,
): Promise<WaybillAuditLogItem[]> => {
  const endpoint = `/waybills/${encodeURIComponent(waybillId)}/history`;
  const res = await safeApiFetch(
    endpoint,
    { method: "GET" },
    "Не удалось загрузить историю изменений путевого листа",
    "waybillsApi.ts -> fetchWaybillHistory",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Не удалось загрузить историю изменений путевого листа",
      "waybillsApi.ts -> fetchWaybillHistory",
      `GET ${endpoint}`,
    );
  }
  const data = (await res.json()) as { logs?: WaybillAuditLogItem[] };
  return data.logs ?? [];
};

export const fetchWaybillAuditLogs = async (params?: {
  waybillId?: string;
  actorUserId?: string;
  action?: WaybillAuditAction | "";
  search?: string;
  limit?: number;
}): Promise<WaybillAuditLogItem[]> => {
  const qs = new URLSearchParams();
  if (params?.waybillId) qs.set("waybillId", params.waybillId);
  if (params?.actorUserId) qs.set("actorUserId", params.actorUserId);
  if (params?.action) qs.set("action", params.action);
  if (params?.search) qs.set("search", params.search);
  if (params?.limit) qs.set("limit", String(params.limit));

  const query = qs.toString();
  const endpoint = query ? `/waybills/audit-logs?${query}` : "/waybills/audit-logs";
  const res = await safeApiFetch(
    endpoint,
    { method: "GET" },
    "Не удалось загрузить журнал изменений путевых листов",
    "waybillsApi.ts -> fetchWaybillAuditLogs",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Не удалось загрузить журнал изменений путевых листов",
      "waybillsApi.ts -> fetchWaybillAuditLogs",
      `GET ${endpoint}`,
    );
  }
  const data = (await res.json()) as { logs?: WaybillAuditLogItem[] };
  return data.logs ?? [];
};

export const restoreWaybillFromAuditLog = async (
  logId: string,
): Promise<Waybill> => {
  const endpoint = `/waybills/audit-logs/${encodeURIComponent(logId)}/restore`;
  const res = await safeApiFetch(
    endpoint,
    { method: "POST" },
    "Не удалось восстановить путевой лист",
    "waybillsApi.ts -> restoreWaybillFromAuditLog",
  );
  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Не удалось восстановить путевой лист",
      "waybillsApi.ts -> restoreWaybillFromAuditLog",
      `POST ${endpoint}`,
    );
  }
  const data = (await res.json()) as { waybill: Waybill };
  return data.waybill;
};


