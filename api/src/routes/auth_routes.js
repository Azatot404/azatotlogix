const express = require("express");
const jwt = require("jsonwebtoken");
const {
  requireAuth,
  isAuthBypassEnabled,
} = require("../middleware/authMiddleware");
const {
  findUserByEmail,
  findUserById,
  setRefreshTokenHash,
  verifyPassword,
  isRefreshTokenValid,
} = require("../models/userModel");
const {
  extractClientIp,
  recordAuthEvent,
} = require("../models/userAuthLogModel");

const router = express.Router();

const ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || "dev_access_secret_change_me";
const REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || "dev_refresh_secret_change_me";
const ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN || "15m";
const REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || "7d";

function getCookieBaseOptions() {
  const domain = process.env.COOKIE_DOMAIN?.trim();
  const isSecure =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === "true"
      : process.env.NODE_ENV === "production";

  const opts = {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? "none" : "lax",
    path: "/",
  };

  if (domain) {
    opts.domain = domain;
  }
  return opts;
}

function setAuthCookies(res, accessToken, refreshToken) {
  const base = getCookieBaseOptions();
  res.cookie("accessToken", accessToken, {
    ...base,
    maxAge: 15 * 60 * 1000,
  });
  res.cookie("refreshToken", refreshToken, {
    ...base,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res) {
  const base = getCookieBaseOptions();
  res.clearCookie("accessToken", base);
  res.clearCookie("refreshToken", base);
}

function signTokens(user) {
  const payload = {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };

  const accessToken = jwt.sign(payload, ACCESS_SECRET, {
    expiresIn: ACCESS_EXPIRES_IN,
  });
  const refreshToken = jwt.sign(payload, REFRESH_SECRET, {
    expiresIn: REFRESH_EXPIRES_IN,
  });

  return { accessToken, refreshToken };
}

// POST /api/auth/login — вход по email и паролю
router.post("/login", async (req, res) => {
  try {
    const email = String(req.body?.email || "")
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || "");

    if (!email || !password) {
      return res.status(400).json({ error: "Введите email и пароль" });
    }

    const row = await findUserByEmail(email);
    if (!row) {
      return res.status(401).json({ error: "Неверный email или пароль" });
    }

    const isValid = await verifyPassword(password, row.password_hash);
    if (!isValid) {
      return res.status(401).json({ error: "Неверный email или пароль" });
    }

    const user = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
    };
    const { accessToken, refreshToken } = signTokens(user);

    await setRefreshTokenHash(user.id, refreshToken);
    setAuthCookies(res, accessToken, refreshToken);
    await recordAuthEvent({
      userId: user.id,
      email: user.email,
      name: user.name,
      eventType: "LOGIN",
      ipAddress: extractClientIp(req),
      userAgent: req.headers?.["user-agent"] || null,
    });

    return res.json({ user, accessToken });
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/refresh — обновление access и refresh токенов по refreshToken cookie
router.post("/refresh", async (req, res) => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!token) {
      return res.status(401).json({ error: "Токен обновления отсутствует — войдите заново" });
    }

    const payload = jwt.verify(token, REFRESH_SECRET);
    const row = await findUserById(payload.userId);

    if (!row || !isRefreshTokenValid(row.refresh_token_hash, token)) {
      clearAuthCookies(res);
      return res.status(401).json({ error: "Сессия недействительна — войдите в систему заново" });
    }

    const user = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
    };
    const tokens = signTokens(user);

    await setRefreshTokenHash(user.id, tokens.refreshToken);
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return res.json({ user, accessToken: tokens.accessToken });
  } catch (err) {
    clearAuthCookies(res);
    return res.status(401).json({ error: "Срок действия сессии истёк — войдите заново" });
  }
});

function resolveUserFromLogoutRequest(req) {
  const refreshToken = req.cookies?.refreshToken;
  if (refreshToken) {
    try {
      return jwt.verify(refreshToken, REFRESH_SECRET);
    } catch {
      // Игнорируем протухший refresh token
    }
  }
  const authHeader = req.headers?.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : null;
  const accessToken = bearerToken || req.cookies?.accessToken;
  if (accessToken) {
    try {
      return jwt.verify(accessToken, ACCESS_SECRET);
    } catch {
      // Игнорируем протухший access token
    }
  }
  return null;
}

// POST /api/auth/logout — выход и очистка cookie
router.post("/logout", async (req, res) => {
  try {
    const actor = resolveUserFromLogoutRequest(req);
    if (actor?.userId) {
      await setRefreshTokenHash(actor.userId, null);
      await recordAuthEvent({
        userId: actor.userId,
        email: actor.email,
        name: actor.name,
        eventType: "LOGOUT",
        ipAddress: extractClientIp(req),
        userAgent: req.headers?.["user-agent"] || null,
      });
    }
    clearAuthCookies(res);
    return res.json({ message: "Logged out successfully" });
  } catch (err) {
    console.error("POST /api/auth/logout error:", err);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/me — текущий пользователь
router.get("/me", requireAuth, async (req, res) => {
  try {
    const row = await findUserById(req.user.userId);
    if (!row) {
      if (isAuthBypassEnabled()) {
        return res.json({
          user: {
            id: req.user.userId,
            email: req.user.email,
            name: req.user.name,
            role: req.user.role,
          },
        });
      }
      clearAuthCookies(res);
      return res.status(401).json({ error: "Сессия недействительна — войдите в систему заново" });
    }
    return res.json({
      user: {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
      },
    });
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    return res.status(500).json({ error: err.message });
  }
});
module.exports = router;
