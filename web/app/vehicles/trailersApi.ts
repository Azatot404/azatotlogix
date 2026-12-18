import { apiFetch } from "@/services/authApi";

export interface TrailerPayload {
  brandModel: string;
  licensePlate: string;
  garageNumber?: string;
  payloadCapacity?: number;
}

export const fetchTrailers = async () => {
  const res = await apiFetch("/dictionary/trailers", { method: "GET" });
  if (!res.ok) throw new Error("Failed to fetch trailers");
  return res.json();
};

export const createTrailer = async (data: TrailerPayload) => {
  const res = await apiFetch("/dictionary/trailers", {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to create trailer");
  }
  return res.json();
};

export const updateTrailer = async (id: string, data: TrailerPayload) => {
  const res = await apiFetch(`/dictionary/trailers/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to update trailer");
  }
  return res.json();
};

export const deleteTrailer = async (id: string) => {
  const res = await apiFetch(`/dictionary/trailers/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete trailer");
  return res.json();
};
