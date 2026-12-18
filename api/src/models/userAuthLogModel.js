const { randomUUID } = require("crypto");
const db = require("../config/db");

const ALLOWED_EVENTS = new Set(["LOGIN", "LOGOUT"]);

function extractClientIp(req) {
  if (!req) return null;
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim().slice(0, 64);
  }
  const realIp = req.headers?.["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim().slice(0, 64);
  }
  const rawIp = req.ip || req.socket?.remoteAddress || null;
  return rawIp ? String(rawIp).replace(/^::ffff:/, "").slice(0, 64) : null;
}

async function recordAuthEvent({
  userId = null,
  email,
  name = null,
  eventType,
  ipAddress = null,
  userAgent = null,
}) {
  if (!ALLOWED_EVENTS.has(eventType)) return;
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail) return;

  try {
    await db.query(
      `INSERT INTO user_auth_logs (
        id, user_id, user_email, user_name, event_type, ip_address, user_agent, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        userId || null,
        cleanEmail.slice(0, 255),
        name ? String(name).trim().slice(0, 255) : null,
        eventType,
        ipAddress ? String(ipAddress).slice(0, 64) : null,
        userAgent ? String(userAgent).slice(0, 512) : null,
        new Date(),
      ],
    );
  } catch (err) {
    // Ошибка записи аудита не должна блокировать вход или выход
    console.error("Failed to record user_auth_logs event:", err?.message || err);
  }
}

async function listAuthLogs({ limit = 100, userId = null, eventType = null } = {}) {
  const numericLimit = Number(limit);
  const safeLimit =
    Number.isFinite(numericLimit) && numericLimit > 0
      ? Math.min(Math.floor(numericLimit), 500)
      : 100;

  const where = [];
  const params = [];

  if (userId) {
    where.push("l.user_id = ?");
    params.push(String(userId).trim());
  }
  if (eventType && ALLOWED_EVENTS.has(String(eventType).toUpperCase())) {
    where.push("l.event_type = ?");
    params.push(String(eventType).toUpperCase());
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const [rows] = await db.query(
    `SELECT
       l.id,
       l.user_id AS userId,
       COALESCE(u.email, l.user_email) AS userEmail,
       COALESCE(u.name, l.user_name) AS userName,
       r.name AS userRole,
       l.event_type AS eventType,
       l.ip_address AS ipAddress,
       l.user_agent AS userAgent,
       l.created_at AS createdAt
     FROM user_auth_logs l
     LEFT JOIN users u ON u.id = l.user_id
     LEFT JOIN roles r ON r.id = u.role_id
     ${whereSql}
     ORDER BY l.created_at DESC
     LIMIT ?`,
    [...params, safeLimit],
  );

  return rows;
}

module.exports = {
  extractClientIp,
  recordAuthEvent,
  listAuthLogs,
};
