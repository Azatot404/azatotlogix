const express = require("express");
const { realtimeService } = require("../services/realtimeService");

const router = express.Router();

// GET /api/realtime/events — SSE-поток обновлений в реальном времени
router.get("/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }
  realtimeService.addClient(res);
});

// POST /api/realtime/presence — отметить, что пользователь сейчас редактирует запись
router.post("/presence", (req, res) => {
  const {
    entityType = "waybill",
    entityId,
    clientId,
    target = "form",
    targetLabel = "форма путевого листа",
  } = req.body || {};

  if (!entityId) {
    return res.status(400).json({ error: "Не указан идентификатор записи (entityId)" });
  }

  const editors = realtimeService.setEditing({
    entityType,
    entityId,
    user: req.user,
    clientId,
    target,
    targetLabel,
  });

  return res.json({ ok: true, editors });
});

// DELETE /api/realtime/presence — снять отметку о редактировании
router.delete("/presence", (req, res) => {
  const entityType = req.body?.entityType || req.query?.entityType || "waybill";
  const entityId = req.body?.entityId || req.query?.entityId;
  const clientId = req.body?.clientId || req.query?.clientId;

  if (!entityId) {
    return res.status(400).json({ error: "Не указан идентификатор записи (entityId)" });
  }

  const editors = realtimeService.clearEditing({
    entityType,
    entityId,
    userId: req.user?.userId,
    clientId,
  });

  return res.json({ ok: true, editors });
});

// POST /api/realtime/presence/leave — удобный endpoint для navigator.sendBeacon / keepalive при закрытии вкладки
router.post("/presence/leave", (req, res) => {
  const { entityType = "waybill", entityId, clientId } = req.body || {};
  if (entityId && req.user?.userId) {
    realtimeService.clearEditing({
      entityType,
      entityId,
      userId: req.user.userId,
      clientId,
    });
  }
  return res.json({ ok: true });
});

module.exports = router;
