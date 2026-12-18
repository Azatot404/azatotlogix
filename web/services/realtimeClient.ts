"use client";

import { useEffect } from "react";
import {
  API_BASE_URL,
  getAccessToken,
  isFrontendDevBypassEnabled,
  refreshAccessToken,
} from "./authApi";

export interface RealtimePresenceEditor {
  entityType: string;
  entityId: string;
  userId: string;
  userName: string;
  userEmail: string;
  clientId: string;
  target: string;
  targetLabel: string;
  updatedAt: number;
}

export interface RealtimeDataChangedEvent {
  entity: string;
  action: string;
  id?: string | null;
  waybillNumber?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  timestamp?: string;
}

export interface RealtimePresenceUpdateEvent {
  entityType: string;
  entityId: string;
  editors: RealtimePresenceEditor[];
}

let cachedClientId: string | null = null;

export function getRealtimeClientId(): string {
  if (cachedClientId) return cachedClientId;
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    cachedClientId = crypto.randomUUID();
  } else {
    cachedClientId = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
  return cachedClientId;
}

export function buildPresenceMapFromSnapshot(
  snapshot: Record<string, RealtimePresenceEditor[]> | undefined,
  entityType = "waybill",
): Record<string, RealtimePresenceEditor[]> {
  const result: Record<string, RealtimePresenceEditor[]> = {};
  if (!snapshot || typeof snapshot !== "object") return result;
  const prefix = `${entityType}:`;
  for (const [key, editors] of Object.entries(snapshot)) {
    if (key.startsWith(prefix) && Array.isArray(editors) && editors.length > 0) {
      result[key.slice(prefix.length)] = editors;
    }
  }
  return result;
}

export function filterOtherEditors(
  editors: RealtimePresenceEditor[] | undefined,
  selfClientId = getRealtimeClientId(),
): RealtimePresenceEditor[] {
  if (!Array.isArray(editors)) return [];
  return editors.filter((e) => e.clientId !== selfClientId);
}

export function formatEditorsLabel(editors: RealtimePresenceEditor[]): string {
  return editors
    .map((e) => `${e.userName} (${e.targetLabel})`)
    .join(", ");
}

interface SubscribeRealtimeHandlers {
  onDataChanged?: (event: RealtimeDataChangedEvent) => void;
  onPresenceSnapshot?: (
    snapshot: Record<string, RealtimePresenceEditor[]>,
  ) => void;
  onPresenceUpdate?: (event: RealtimePresenceUpdateEvent) => void;
}

export function subscribeRealtime(
  handlers: SubscribeRealtimeHandlers,
): () => void {
  if (typeof window === "undefined" || isFrontendDevBypassEnabled()) {
    return () => {};
  }

  let closed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let controller: AbortController | null = null;
  let attempt = 0;

  const dispatchEvent = (eventName: string, rawData: string) => {
    if (!rawData) return;
    try {
      const parsed = JSON.parse(rawData);
      if (eventName === "connected" && parsed?.presence) {
        handlers.onPresenceSnapshot?.(parsed.presence);
      } else if (eventName === "presence:update") {
        handlers.onPresenceUpdate?.(parsed as RealtimePresenceUpdateEvent);
      } else if (eventName === "data:changed") {
        handlers.onDataChanged?.(parsed as RealtimeDataChangedEvent);
      }
    } catch {
      // Игнорируем некорректные SSE-сообщения
    }
  };

  const scheduleReconnect = () => {
    if (closed) return;
    const delayMs = Math.min(10000, 1500 * Math.pow(1.5, attempt));
    attempt += 1;
    reconnectTimer = setTimeout(() => {
      void connect();
    }, delayMs);
  };

  const connect = async () => {
    if (closed) return;
    controller = new AbortController();

    try {
      const token = getAccessToken();
      const headers: Record<string, string> = {
        Accept: "text/event-stream",
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch(`${API_BASE_URL}/realtime/events`, {
        method: "GET",
        credentials: "include",
        headers,
        signal: controller.signal,
      });

      if (res.status === 401 || res.status === 403) {
        const refreshed = await refreshAccessToken(token);
        if (!refreshed) {
          scheduleReconnect();
          return;
        }
        if (!closed) {
          void connect();
        }
        return;
      }

      if (!res.ok || !res.body) {
        scheduleReconnect();
        return;
      }

      attempt = 0;
      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let currentEvent = "message";
      let currentDataLines: string[] = [];

      while (!closed) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newlineIdx = buffer.indexOf("\n");
        while (newlineIdx !== -1) {
          const line = buffer.slice(0, newlineIdx).replace(/\r$/, "");
          buffer = buffer.slice(newlineIdx + 1);

          if (line === "") {
            if (currentDataLines.length > 0) {
              dispatchEvent(currentEvent, currentDataLines.join("\n"));
            }
            currentEvent = "message";
            currentDataLines = [];
          } else if (line.startsWith("event:")) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            currentDataLines.push(line.slice(5).trimStart());
          }
          newlineIdx = buffer.indexOf("\n");
        }
      }
    } catch {
      // Игнорируем AbortError / сетевой разрыв и переподключаемся
    }

    if (!closed) {
      scheduleReconnect();
    }
  };

  void connect();

  return () => {
    closed = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (controller) {
      controller.abort();
      controller = null;
    }
  };
}

export async function sendEditingPresence(params: {
  entityType?: string;
  entityId: string;
  target: string;
  targetLabel: string;
}): Promise<void> {
  if (typeof window === "undefined" || isFrontendDevBypassEnabled()) return;
  const token = getAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  await fetch(`${API_BASE_URL}/realtime/presence`, {
    method: "POST",
    credentials: "include",
    headers,
    body: JSON.stringify({
      entityType: params.entityType || "waybill",
      entityId: params.entityId,
      clientId: getRealtimeClientId(),
      target: params.target,
      targetLabel: params.targetLabel,
    }),
  }).catch(() => undefined);
}

export async function clearEditingPresence(
  params: { entityType?: string; entityId: string },
  keepalive = false,
): Promise<void> {
  if (typeof window === "undefined" || isFrontendDevBypassEnabled()) return;
  const token = getAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  await fetch(`${API_BASE_URL}/realtime/presence/leave`, {
    method: "POST",
    credentials: "include",
    headers,
    keepalive,
    body: JSON.stringify({
      entityType: params.entityType || "waybill",
      entityId: params.entityId,
      clientId: getRealtimeClientId(),
    }),
  }).catch(() => undefined);
}

export function useRealtimePresence(params: {
  entityType?: string;
  entityId?: string | null;
  enabled: boolean;
  target: string;
  targetLabel: string;
}): void {
  const {
    entityType = "waybill",
    entityId,
    enabled,
    target,
    targetLabel,
  } = params;

  useEffect(() => {
    if (!enabled || !entityId) return;

    void sendEditingPresence({
      entityType,
      entityId,
      target,
      targetLabel,
    });

    const heartbeat = setInterval(() => {
      void sendEditingPresence({
        entityType,
        entityId,
        target,
        targetLabel,
      });
    }, 15000);

    const handlePageHide = () => {
      void clearEditingPresence({ entityType, entityId }, true);
    };

    window.addEventListener("pagehide", handlePageHide);

    return () => {
      clearInterval(heartbeat);
      window.removeEventListener("pagehide", handlePageHide);
      void clearEditingPresence({ entityType, entityId }, true);
    };
  }, [entityType, entityId, enabled, target, targetLabel]);
}
