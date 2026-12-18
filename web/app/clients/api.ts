import { apiFetch } from "@/services/authApi";

// --- Клиенты и адреса доставки ---
export interface ClientAddressPayload {
  address: string;
  city?: string;
  comment?: string;
}

export const fetchClients = async () => {
  const res = await apiFetch("/dictionary/clients", { method: "GET" });
  if (!res.ok) throw new Error("Failed to fetch clients");
  return res.json();
};

export const createClient = async (data: {
  name: string;
  phone?: string;
  email?: string;
  addresses?: ClientAddressPayload[];
}) => {
  const res = await apiFetch("/dictionary/clients", {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to create client");
  }
  return res.json();
};

export const updateClient = async (
  id: string,
  data: {
    name: string;
    phone?: string;
    email?: string;
    addresses?: ClientAddressPayload[];
  },
) => {
  const res = await apiFetch(`/dictionary/clients/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to update client");
  }
  return res.json();
};

export const deleteClient = async (id: string) => {
  const res = await apiFetch(`/dictionary/clients/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete client");
  return res.json();
};

export const addClientAddress = async (
  clientId: string,
  data: ClientAddressPayload,
) => {
  const res = await apiFetch(`/dictionary/clients/${clientId}/addresses`, {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to add client address");
  }
  return res.json();
};

export const deleteClientAddress = async (addressId: string) => {
  const res = await apiFetch(`/dictionary/clients/addresses/${addressId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete client address");
  return res.json();
};
