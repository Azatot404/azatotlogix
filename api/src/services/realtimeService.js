const { EventEmitter } = require("events");

const PRESENCE_TTL_MS = 45 * 1000;
const HEARTBEAT_INTERVAL_MS = 25 * 1000;
const CLEANUP_INTERVAL_MS = 10 * 1000;

class RealtimeService extends EventEmitter {
  constructor() {
    super();
    this.clients = new Set();
    // Map<entityKey, Map<sessionKey, PresenceEntry>>
    this.presence = new Map();
    this.heartbeatTimer = null;
    this.cleanupTimer = null;
  }

  startTimers() {
    if (!this.heartbeatTimer) {
      this.heartbeatTimer = setInterval(() => {
        for (const res of this.clients) {
          try {
            res.write(": ping\n\n");
          } catch {
            this.clients.delete(res);
          }
        }
      }, HEARTBEAT_INTERVAL_MS);
      if (typeof this.heartbeatTimer.unref === "function") {
        this.heartbeatTimer.unref();
      }
    }

    if (!this.cleanupTimer) {
      this.cleanupTimer = setInterval(() => {
        this.pruneExpiredPresence();
      }, CLEANUP_INTERVAL_MS);
      if (typeof this.cleanupTimer.unref === "function") {
        this.cleanupTimer.unref();
      }
    }
  }

  _entityKey(entityType, entityId) {
    return `${String(entityType || "waybill")}:${String(entityId)}`;
  }

  _sessionKey(userId, clientId) {
    return `${String(userId)}:${String(clientId || "default")}`;
  }

  addClient(res) {
    this.startTimers();
    this.clients.add(res);

    this._writeEvent(res, "connected", {
      ok: true,
      serverTime: new Date().toISOString(),
      presence: this.getPresenceSnapshot(),
    });

    res.on("close", () => {
      this.clients.delete(res);
    });
  }

  _writeEvent(res, eventName, payload) {
    try {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch {
      this.clients.delete(res);
    }
  }

  broadcast(eventName, payload) {
    for (const res of this.clients) {
      this._writeEvent(res, eventName, payload);
    }
  }

  setEditing({ entityType = "waybill", entityId, user, clientId, target = "form", targetLabel = "форма" }) {
    if (!entityId || !user?.userId) return [];
    this.startTimers();

    const eKey = this._entityKey(entityType, entityId);
    const sKey = this._sessionKey(user.userId, clientId);
    if (!this.presence.has(eKey)) {
      this.presence.set(eKey, new Map());
    }

    const entry = {
      entityType: String(entityType),
      entityId: String(entityId),
      userId: String(user.userId),
      userName: String(user.name || user.email || "Пользователь"),
      userEmail: String(user.email || ""),
      clientId: String(clientId || "default"),
      target: String(target || "form"),
      targetLabel: String(targetLabel || "форма"),
      updatedAt: Date.now(),
    };

    this.presence.get(eKey).set(sKey, entry);
    const editors = this.getEditors(entityType, entityId);
    this.broadcast("presence:update", {
      entityType: String(entityType),
      entityId: String(entityId),
      editors,
    });
    return editors;
  }

  clearEditing({ entityType = "waybill", entityId, userId, clientId }) {
    if (!entityId || !userId) return [];
    const eKey = this._entityKey(entityType, entityId);
    const map = this.presence.get(eKey);
    if (!map) return [];

    const sKey = this._sessionKey(userId, clientId);
    const deleted = map.delete(sKey);
    if (map.size === 0) {
      this.presence.delete(eKey);
    }

    const editors = this.getEditors(entityType, entityId);
    if (deleted) {
      this.broadcast("presence:update", {
        entityType: String(entityType),
        entityId: String(entityId),
        editors,
      });
    }
    return editors;
  }

  getEditors(entityType, entityId) {
    const eKey = this._entityKey(entityType, entityId);
    const map = this.presence.get(eKey);
    if (!map) return [];
    const now = Date.now();
    const list = [];
    for (const entry of map.values()) {
      if (now - entry.updatedAt <= PRESENCE_TTL_MS) {
        list.push(entry);
      }
    }
    return list;
  }

  getPresenceSnapshot() {
    const now = Date.now();
    const snapshot = {};
    for (const [eKey, map] of this.presence.entries()) {
      const list = [];
      for (const entry of map.values()) {
        if (now - entry.updatedAt <= PRESENCE_TTL_MS) {
          list.push(entry);
        }
      }
      if (list.length > 0) {
        snapshot[eKey] = list;
      }
    }
    return snapshot;
  }

  pruneExpiredPresence(now = Date.now()) {
    for (const [eKey, map] of this.presence.entries()) {
      let changed = false;
      let sampleEntity = null;
      for (const [sKey, entry] of map.entries()) {
        sampleEntity = entry;
        if (now - entry.updatedAt > PRESENCE_TTL_MS) {
          map.delete(sKey);
          changed = true;
        }
      }
      if (map.size === 0) {
        this.presence.delete(eKey);
      }
      if (changed && sampleEntity) {
        this.broadcast("presence:update", {
          entityType: sampleEntity.entityType,
          entityId: sampleEntity.entityId,
          editors: this.getEditors(sampleEntity.entityType, sampleEntity.entityId),
        });
      }
    }
  }
}

const realtimeService = new RealtimeService();

module.exports = {
  RealtimeService,
  realtimeService,
  PRESENCE_TTL_MS,
};
