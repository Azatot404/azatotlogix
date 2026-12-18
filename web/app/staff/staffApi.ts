import { apiFetch } from "@/services/authApi";

export interface Position {
  id: string;
  title: string;
  description?: string | null;
  isPrimary?: boolean;
}

export interface LicenseCategory {
  id: string;
  code: string;
  description?: string | null;
}

export interface DriverLicense {
  id: string;
  number: string;
  issueDate?: string | null;
  expiryDate?: string | null;
  categories: LicenseCategory[];
}

export interface Employee {
  id: string;
  tabNumber?: string | null;
  firstName: string;
  lastName: string;
  middleName?: string | null;
  snils?: string | null;
  phone?: string | null;
  email?: string | null;
  createdAt?: string;
  positions: Position[];
  position?: Position | null;
  license?: DriverLicense | null;
}

export interface CreateEmployeePayload {
  firstName: string;
  lastName: string;
  middleName?: string;
  snils?: string;
  tabNumber?: string;
  positionIds?: string[];
  phone?: string;
  email?: string;
}

export interface UpdateEmployeePayload {
  firstName?: string;
  lastName?: string;
  middleName?: string;
  snils?: string;
  tabNumber?: string;
  positionIds?: string[];
  phone?: string;
  email?: string;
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

// --- Сотрудники / Водители ---
export const fetchEmployees = async (): Promise<Employee[]> => {
  const res = await apiFetch("/dictionary/employee", { method: "GET" });
  return parseResponse<Employee[]>(
    res,
    "Не удалось загрузить список сотрудников",
  );
};

export const createEmployee = async (
  data: CreateEmployeePayload,
): Promise<Employee> => {
  const res = await apiFetch("/dictionary/employee", {
    method: "POST",
    body: JSON.stringify(data),
  });
  return parseResponse<Employee>(res, "Не удалось создать сотрудника");
};

export const updateEmployee = async (
  id: string,
  data: UpdateEmployeePayload,
): Promise<Employee> => {
  const res = await apiFetch(`/dictionary/employee/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
  return parseResponse<Employee>(res, "Не удалось обновить данные сотрудника");
};

export const deleteEmployee = async (id: string) => {
  const res = await apiFetch(`/dictionary/employee/${id}`, {
    method: "DELETE",
  });
  return parseResponse<{ message: string }>(
    res,
    "Не удалось удалить сотрудника",
  );
};

// --- Должности ---
export const fetchPositions = async (): Promise<Position[]> => {
  const res = await apiFetch("/dictionary/positions", { method: "GET" });
  return parseResponse<Position[]>(res, "Не удалось загрузить должности");
};

export const createPosition = async (data: {
  title: string;
  description?: string;
}): Promise<Position> => {
  const res = await apiFetch("/dictionary/positions", {
    method: "POST",
    body: JSON.stringify(data),
  });
  return parseResponse<Position>(res, "Не удалось создать должность");
};

export const deletePosition = async (id: string) => {
  const res = await apiFetch(`/dictionary/positions/${id}`, {
    method: "DELETE",
  });
  return parseResponse<{ message: string }>(
    res,
    "Не удалось удалить должность",
  );
};

// --- Категории прав ---
export const fetchCategories = async (): Promise<LicenseCategory[]> => {
  const res = await apiFetch("/dictionary/categories", { method: "GET" });
  return parseResponse<LicenseCategory[]>(
    res,
    "Не удалось загрузить категории прав",
  );
};

export const createCategory = async (data: {
  code: string;
  description?: string;
}): Promise<LicenseCategory> => {
  const res = await apiFetch("/dictionary/categories", {
    method: "POST",
    body: JSON.stringify(data),
  });
  return parseResponse<LicenseCategory>(res, "Не удалось создать категорию");
};

export const deleteCategory = async (id: string) => {
  const res = await apiFetch(`/dictionary/categories/${id}`, {
    method: "DELETE",
  });
  return parseResponse<{ message: string }>(
    res,
    "Не удалось удалить категорию",
  );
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
  return parseResponse(res, "Не удалось добавить водительское удостоверение");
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
  return parseResponse(res, "Не удалось обновить водительское удостоверение");
};

export const deleteDriverLicense = async (id: string) => {
  const res = await apiFetch(`/dictionary/licenses/${id}`, {
    method: "DELETE",
  });
  return parseResponse(res, "Не удалось удалить водительское удостоверение");
};
