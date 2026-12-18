import { apiFetch } from "@/services/authApi";

export interface CompanyDetails {
  id?: string;
  companyName: string;
  ownerInfo?: string;
  address?: string;
  phone?: string;
  ogrn?: string;
  okud?: string;
  okpo?: string;
  createdAt?: string;
}

export interface TextDictionaryItem {
  id: string;
  text: string;
  createdAt?: string;
  updatedAt?: string;
}

export type DictionaryEndpoint =
  | "communication-types"
  | "transport-types"
  | "owner-org-marks";

export const fetchCompanyDetails = async (): Promise<CompanyDetails | null> => {
  const res = await apiFetch("/dictionary/company-details", { method: "GET" });
  if (!res.ok) throw new Error("Не удалось загрузить реквизиты компании");
  const data = await res.json();
  return data && data.companyName ? data : null;
};

export const saveCompanyDetails = async (
  data: CompanyDetails,
): Promise<CompanyDetails> => {
  const res = await apiFetch("/dictionary/company-details", {
    method: "PUT",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Ошибка при сохранении реквизитов");
  }
  return res.json();
};

export const fetchDictionaryItems = async (
  endpoint: DictionaryEndpoint,
): Promise<TextDictionaryItem[]> => {
  const res = await apiFetch(`/dictionary/${endpoint}`, { method: "GET" });
  if (!res.ok) throw new Error("Не удалось загрузить записи справочника");
  return res.json();
};

export const createDictionaryItem = async (
  endpoint: DictionaryEndpoint,
  text: string,
): Promise<TextDictionaryItem> => {
  const res = await apiFetch(`/dictionary/${endpoint}`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Ошибка при добавлении записи");
  }
  return res.json();
};

export const updateDictionaryItem = async (
  endpoint: DictionaryEndpoint,
  id: string,
  text: string,
): Promise<TextDictionaryItem> => {
  const res = await apiFetch(`/dictionary/${endpoint}/${id}`, {
    method: "PUT",
    body: JSON.stringify({ text }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Ошибка при обновлении записи");
  }
  return res.json();
};

export const deleteDictionaryItem = async (
  endpoint: DictionaryEndpoint,
  id: string,
): Promise<void> => {
  const res = await apiFetch(`/dictionary/${endpoint}/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Ошибка при удалении записи");
  }
};
