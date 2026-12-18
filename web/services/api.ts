import { apiFetch } from "@/services/authApi";

// --- Сотрудники / Водители ---
export const fetchDrivers = async () => {
  const res = await apiFetch("/dictionary/employee", { method: "GET" });
  if (!res.ok) throw new Error("Failed to fetch employees");
  return res.json();
};

export const createEmployee = async (data: {
  firstName: string;
  lastName: string;
  middleName?: string;
  tabNumber?: string;
  positionId?: string;
  phone?: string;
  email?: string;
}) => {
  const res = await apiFetch("/dictionary/employee", {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to create employee");
  }
  return res.json();
};

export const deleteEmployee = async (id: string) => {
  const res = await apiFetch(`/dictionary/employee/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete employee");
  return res.json();
};

// --- Должности ---
export const fetchPositions = async () => {
  const res = await apiFetch("/dictionary/positions", { method: "GET" });
  if (!res.ok) throw new Error("Failed to fetch positions");
  return res.json();
};

export const createPosition = async (data: {
  title: string;
  description?: string;
}) => {
  const res = await apiFetch("/dictionary/positions", {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to create position");
  return res.json();
};

export const deletePosition = async (id: string) => {
  const res = await apiFetch(`/dictionary/positions/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete position");
  return res.json();
};

// --- Категории прав ---
export const fetchCategories = async () => {
  const res = await apiFetch("/dictionary/categories", { method: "GET" });
  if (!res.ok) throw new Error("Failed to fetch categories");
  return res.json();
};

export const createCategory = async (data: {
  code: string;
  description?: string;
}) => {
  const res = await apiFetch("/dictionary/categories", {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to create category");
  return res.json();
};

export const deleteCategory = async (id: string) => {
  const res = await apiFetch(`/dictionary/categories/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete category");
  return res.json();
};

// --- Водительские удостоверения ---
export const createDriverLicense = async (data: {
  employeeId: string;
  licenseNumber: string;
  issueDate?: string;
  expiryDate?: string;
  categoryIds: string[];
}) => {
  const res = await apiFetch("/dictionary/licenses", {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to create driver license");
  }
  return res.json();
};

export const updateDriverLicense = async (
  id: string,
  data: {
    licenseNumber: string;
    issueDate?: string;
    expiryDate?: string;
    categoryIds: string[];
  },
) => {
  const res = await apiFetch(`/dictionary/licenses/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to update driver license");
  }
  return res.json();
};

export const deleteDriverLicense = async (id: string) => {
  const res = await apiFetch(`/dictionary/licenses/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete driver license");
  return res.json();
};

// --- Типы топлива ---
export const fetchFuelTypes = async () => {
  const res = await apiFetch("/dictionary/fuel-types", { method: "GET" });
  if (!res.ok) throw new Error("Failed to fetch fuel types");
  return res.json();
};

export const createFuelType = async (data: {
  name: string;
  description?: string;
}) => {
  const res = await apiFetch("/dictionary/fuel-types", {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to create fuel type");
  }
  return res.json();
};

export const deleteFuelType = async (id: string) => {
  const res = await apiFetch(`/dictionary/fuel-types/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete fuel type");
  return res.json();
};

// --- Транспортные средства (Машины / Тягачи) ---
export const fetchVehicles = async () => {
  const res = await apiFetch("/dictionary/vehicles", { method: "GET" });
  if (!res.ok) throw new Error("Failed to fetch vehicles");
  return res.json();
};

export const createVehicle = async (data: {
  brandModel: string;
  licensePlate: string;
  fuelTypeId?: string;
  tanks?: Array<{
    name: string;
    capacityLiters: number;
    fuelConsumption?: number | null;
    fuelTypeId?: string;
  }>;
  isDraft?: boolean;
}) => {
  const res = await apiFetch("/dictionary/vehicles", {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to create vehicle");
  }
  return res.json();
};

export const deleteVehicle = async (id: string) => {
  const res = await apiFetch(`/dictionary/vehicles/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete vehicle");
  return res.json();
};
