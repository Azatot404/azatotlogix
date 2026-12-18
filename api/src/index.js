const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
require("dotenv").config();
const {
  requireAuth,
  isAuthBypassEnabled,
} = require("./middleware/authMiddleware");

const db = require("./config/db");
const { buildErrorResponse } = require("./utils/dbErrorHandler");
const { ensureAdminFromEnv } = require("./services/seedAdminService");
const healthRouter = require("./routes/health_routes");
const authRouter = require("./routes/auth_routes");
const userRouter = require("./routes/user_routes");
const dictionaryRouter = require("./routes/dictionary/dictionary_router");
const waybillRouter = require("./routes/waybill/waybill_router");
const realtimeRouter = require("./routes/realtime_routes");

const app = express();

function resolveCorsOrigin() {
  const raw = String(process.env.CORS_ORIGIN || "").trim();
  if (raw) {
    const origins = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return origins.length === 1 ? origins[0] : origins;
  }
  return process.env.NODE_ENV === "production" ? false : true;
}

if (process.env.NODE_ENV === "production") {
  const accessSecret = String(process.env.JWT_ACCESS_SECRET || "").trim();
  const refreshSecret = String(process.env.JWT_REFRESH_SECRET || "").trim();
  const allowDefaultSecrets = process.env.ALLOW_DEFAULT_JWT_SECRETS === "true";
  const isDevDefault =
    !accessSecret ||
    accessSecret === "dev_access_secret_change_me" ||
    !refreshSecret ||
    refreshSecret === "dev_refresh_secret_change_me";
  const isPlaceholderOrWeak =
    accessSecret.startsWith("change_me_") ||
    refreshSecret.startsWith("change_me_") ||
    accessSecret.length < 32 ||
    refreshSecret.length < 32;

  if (isDevDefault || (isPlaceholderOrWeak && !allowDefaultSecrets)) {
    console.error(
      "FATAL: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set to strong secrets (>= 32 chars, non-placeholder) in production.",
    );
    process.exit(1);
  }
  if (isPlaceholderOrWeak && allowDefaultSecrets) {
    console.warn(
      "⚠️  WARNING: Using default/placeholder JWT secrets because ALLOW_DEFAULT_JWT_SECRETS=true. Do NOT use this in real production.",
    );
  }
}

app.use(
  cors({
    origin: resolveCorsOrigin(),
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());
app.use(morgan("dev"));

const PORT = process.env.PORT || 5000;

app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/users", requireAuth, userRouter);
app.use("/api/dictionary", requireAuth, dictionaryRouter);
app.use("/api/waybills", requireAuth, waybillRouter);
app.use("/api/realtime", requireAuth, realtimeRouter);

app.get("/", (req, res) => {
  res.json({ message: "AzatotLogix API is running successfully!" });
});

// Единый обработчик неперехваченных ошибок (всегда возвращает JSON на русском с диагностикой)
app.use((err, req, res, _next) => {
  console.error(`Unhandled error on ${req.method} ${req.originalUrl}:`, err);
  const { status, body } = buildErrorResponse(err, {
    where: `index.js -> ${req.method} ${req.originalUrl}`,
    endpoint: `${req.method} ${req.originalUrl}`,
    defaultStatus: 500,
  });
  res.status(status).json(body);
});

db.query("SELECT 1")
  .then(async () => {
    console.log("Database connection test passed successfully.");
    await ensureAdminFromEnv();
    if (isAuthBypassEnabled()) {
      console.warn(
        "⚠️  WARNING: AUTH_BYPASS is enabled! Authentication is disabled.",
      );
    }
    app.listen(PORT, () => {
      console.log(`Server is successfully running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to connect to the database:", err.message);
    process.exit(1);
  });
