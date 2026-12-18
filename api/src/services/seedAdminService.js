const { upsertAdminFromEnv } = require("../models/userModel");

async function ensureAdminFromEnv() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Administrator";

  if (!email || !password) {
    console.warn(
      "ADMIN_EMAIL or ADMIN_PASSWORD is not set in .env; skipping admin seed.",
    );
    return;
  }

  const result = await upsertAdminFromEnv({ email, name, password });
  console.log(`Admin user ${result.action} from .env: ${result.email}`);
}

module.exports = { ensureAdminFromEnv };
