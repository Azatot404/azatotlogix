const jwt = require("jsonwebtoken");
const userModel = require("../models/userModel");

const ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || "dev_access_secret_change_me";

function isAuthBypassEnabled() {
  return (
    process.env.NODE_ENV !== "production" &&
    String(process.env.AUTH_BYPASS).toLowerCase() === "true"
  );
}

let cachedDevUser = null;

async function resolveDevUser() {
  if (cachedDevUser) {
    return cachedDevUser;
  }

  const email = (process.env.DEV_USER_EMAIL || process.env.ADMIN_EMAIL || "")
    .trim()
    .toLowerCase();

  if (email) {
    const row = await userModel.findUserByEmail(email);
    if (row) {
      cachedDevUser = {
        userId: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
      };
      return cachedDevUser;
    }
  }

  // Fallback, если пользователя ещё нет в БД
  return {
    userId: "00000000-0000-0000-0000-000000000001",
    email: email || "dev@local",
    name: "Dev User",
    role: process.env.DEV_USER_ROLE || "admin",
  };
}

async function requireAuth(req, res, next) {
  if (isAuthBypassEnabled()) {
    try {
      req.user = await resolveDevUser();
      return next();
    } catch (err) {
      return next(err);
    }
  }

  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : null;
  const cookieToken = req.cookies?.accessToken || null;
  const candidateTokens = [bearerToken, cookieToken].filter(
    (token, idx, arr) => Boolean(token) && arr.indexOf(token) === idx,
  );

  if (candidateTokens.length === 0) {
    return res.status(401).json({
      error: "Требуется вход в систему (отсутствует токен авторизации)",
      code: "UNAUTHORIZED",
      details: {
        where: "authMiddleware.js -> requireAuth",
        endpoint: `${req.method} ${req.originalUrl}`,
        status: 401,
      },
    });
  }

  let lastErr = null;
  for (const token of candidateTokens) {
    try {
      const payload = jwt.verify(token, ACCESS_SECRET);
      if (!payload?.userId) {
        lastErr = new Error("Token payload missing userId");
        continue;
      }
      const userRow = await userModel.findUserById(payload.userId);
      if (!userRow) {
        lastErr = new Error("User not found in current database");
        continue;
      }
      req.user = {
        userId: userRow.id,
        email: userRow.email,
        name: userRow.name,
        role: userRow.role,
      };
      return next();
    } catch (err) {
      lastErr = err;
    }
  }

  return res.status(401).json({
    error: "Сессия истекла или недействительна — войдите в систему заново",
    code: "INVALID_TOKEN",
    details: {
      where: "authMiddleware.js -> requireAuth (jwt.verify)",
      endpoint: `${req.method} ${req.originalUrl}`,
      status: 401,
      technicalMessage: lastErr?.message,
    },
  });
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: "Требуется вход в систему",
        code: "UNAUTHORIZED",
        details: {
          where: "authMiddleware.js -> requireRole",
          endpoint: `${req.method} ${req.originalUrl}`,
          status: 401,
        },
      });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: "Недостаточно прав для выполнения этого действия",
        code: "FORBIDDEN",
        details: {
          where: "authMiddleware.js -> requireRole",
          endpoint: `${req.method} ${req.originalUrl}`,
          status: 403,
        },
      });
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole, isAuthBypassEnabled };
