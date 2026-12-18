import { API_BASE_URL, apiFetch, getAccessToken } from "@/services/authApi";
import { parseApiErrorResponse, toDiagnosticError } from "@/app/waybills/components/waybillErrorUtils";

export interface MedicalRegisterRow {
  lineNumber: number;
  waybillId: string;
  issueDate: string;
  issueDateDisplay: string;
  plannedStartAt?: string | null;
  actualStartAt?: string | null;
  actualEndAt?: string | null;
  waybillNumber: string;
  accountingNumber: string | null;
  vehicleId: string | null;
  vehicleLabel: string;
  driverId: string | null;
  driverFullName: string;
  driverShortName: string;
  driverTabNumber: string;
  preTripMedicalAt: string | null;
  preTripMedicalDisplay: string;
  postTripMedicalAt: string | null;
  postTripMedicalDisplay: string;
}

export interface MedicalRegisterReport {
  month: string;
  year: number;
  monthName: string;
  company: {
    id: string | null;
    name: string;
  };
  filters: {
    vehicleId: string | null;
    driverId: string | null;
  };
  rows: MedicalRegisterRow[];
  totals: {
    waybillsCount: number;
    withPreTripCount: number;
    withPostTripCount: number;
  };
}

export async function fetchMedicalRegister(params: {
  month: string;
  vehicleId?: string | null;
  driverId?: string | null;
}): Promise<MedicalRegisterReport> {
  const qs = new URLSearchParams();
  qs.set("month", params.month);
  if (params.vehicleId) qs.set("vehicleId", params.vehicleId);
  if (params.driverId) qs.set("driverId", params.driverId);

  const endpoint = `/waybills/medical-register?${qs.toString()}`;
  let res: Response;
  try {
    res = await apiFetch(endpoint, { method: "GET" });
  } catch (err) {
    throw toDiagnosticError(
      err,
      "Не удалось загрузить реестр медицинских осмотров",
      "medicalRegisterApi.ts -> fetchMedicalRegister",
    );
  }

  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Не удалось загрузить реестр медицинских осмотров",
      "medicalRegisterApi.ts -> fetchMedicalRegister",
      `GET ${endpoint}`,
    );
  }

  return res.json();
}

export async function downloadMedicalRegisterExcel(params: {
  month: string;
  vehicleId?: string | null;
  driverId?: string | null;
  blankRows?: number;
}): Promise<void> {
  const qs = new URLSearchParams();
  qs.set("month", params.month);
  if (params.vehicleId) qs.set("vehicleId", params.vehicleId);
  if (params.driverId) qs.set("driverId", params.driverId);
  if (typeof params.blankRows === "number") {
    qs.set("blankRows", String(params.blankRows));
  }

  const endpoint = `/waybills/medical-register/export?${qs.toString()}`;
  const url = `${API_BASE_URL}${endpoint}`;
  const token = getAccessToken();

  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      credentials: "include",
      headers,
    });
  } catch (err) {
    throw toDiagnosticError(
      err,
      "Не удалось скачать Excel реестра медосмотров",
      "medicalRegisterApi.ts -> downloadMedicalRegisterExcel",
    );
  }

  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Не удалось скачать Excel реестра медосмотров",
      "medicalRegisterApi.ts -> downloadMedicalRegisterExcel",
      `GET ${endpoint}`,
    );
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `medical_register_${params.month}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function saveMedicalRegisterChanges(
  items: Array<{
    waybillId: string;
    preTripMedicalAt: string | null;
    postTripMedicalAt: string | null;
  }>,
): Promise<{ ok: boolean; updatedCount: number }> {
  const endpoint = "/waybills/medical-register/bulk";
  let res: Response;
  try {
    res = await apiFetch(endpoint, {
      method: "PATCH",
      body: JSON.stringify({ items }),
    });
  } catch (err) {
    throw toDiagnosticError(
      err,
      "Не удалось сохранить изменения в реестре медосмотров",
      "medicalRegisterApi.ts -> saveMedicalRegisterChanges",
    );
  }

  if (!res.ok) {
    throw await parseApiErrorResponse(
      res,
      "Не удалось сохранить изменения в реестре медосмотров",
      "medicalRegisterApi.ts -> saveMedicalRegisterChanges",
      `PATCH ${endpoint}`,
    );
  }

  return res.json();
}
