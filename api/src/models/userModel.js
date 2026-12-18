const { randomUUID, createHash } = require("crypto");
const bcrypt = require("bcryptjs");
const db = require("../config/db");

function hashToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

async function getRoleByName(roleName) {
  const normalized = String(roleName || "")
    .trim()
    .toLowerCase();
  const [rows] = await db.query(
    "SELECT id, name, description, created_at FROM roles WHERE name = ? LIMIT 1",
    [normalized],
  );
  return rows[0] || null;
}

async function listRoles() {
  const [rows] = await db.query(
    "SELECT id, name, description, created_at FROM roles ORDER BY name ASC",
  );
  return rows;
}

async function findUserByEmail(email) {
  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();
  const [rows] = await db.query(
    `SELECT u.id, u.email, u.name, u.password_hash, u.role_id,
            u.refresh_token_hash, u.created_at, u.updated_at,
            r.name AS role
     FROM users u
     JOIN roles r ON u.role_id = r.id
     WHERE u.email = ? LIMIT 1`,
    [normalizedEmail],
  );
  return rows[0] || null;
}

async function findUserById(id) {
  const [rows] = await db.query(
    `SELECT u.id, u.email, u.name, u.password_hash, u.role_id,
            u.refresh_token_hash, u.created_at, u.updated_at,
            r.name AS role
     FROM users u
     JOIN roles r ON u.role_id = r.id
     WHERE u.id = ? LIMIT 1`,
    [id],
  );
  return rows[0] || null;
}

async function listUsers() {
  const [rows] = await db.query(
    `SELECT u.id, u.email, u.name, u.role_id,
            r.name AS role, u.created_at, u.updated_at
     FROM users u
     JOIN roles r ON u.role_id = r.id
     ORDER BY u.created_at DESC`,
  );
  return rows;
}

async function createUser({ email, name, password, roleName = "user" }) {
  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();
  const cleanName = String(name || "").trim();
  const role = await getRoleByName(roleName);

  if (!role) {
    const err = new Error(`Role '${roleName}' not found`);
    err.statusCode = 400;
    throw err;
  }

  const existing = await findUserByEmail(normalizedEmail);
  if (existing) {
    const err = new Error("User with this email already exists");
    err.statusCode = 409;
    throw err;
  }

  const id = randomUUID();
  const passwordHash = await bcrypt.hash(String(password), 10);

  await db.query(
    `INSERT INTO users (id, email, name, password_hash, role_id)
     VALUES (?, ?, ?, ?, ?)`,
    [id, normalizedEmail, cleanName, passwordHash, role.id],
  );

  return {
    id,
    email: normalizedEmail,
    name: cleanName,
    role_id: role.id,
    role: role.name,
  };
}

async function upsertAdminFromEnv({ email, name, password }) {
  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();
  const cleanName = String(name || "Administrator").trim();
  const adminRole = await getRoleByName("admin");

  if (!adminRole) {
    throw new Error("Role 'admin' not found. Run migrations first.");
  }

  const passwordHash = await bcrypt.hash(String(password), 10);
  const existing = await findUserByEmail(normalizedEmail);

  if (!existing) {
    const id = randomUUID();
    await db.query(
      `INSERT INTO users (id, email, name, password_hash, role_id)
       VALUES (?, ?, ?, ?, ?)`,
      [id, normalizedEmail, cleanName, passwordHash, adminRole.id],
    );
    return { action: "created", id, email: normalizedEmail };
  }

  await db.query(
    `UPDATE users
     SET name = ?, password_hash = ?, role_id = ?
     WHERE id = ?`,
    [cleanName, passwordHash, adminRole.id, existing.id],
  );
  return { action: "synced", id: existing.id, email: normalizedEmail };
}

async function updateUser(id, { name, email, password, roleName }) {
  const current = await findUserById(id);
  if (!current) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  let nextEmail = current.email;
  if (email !== undefined) {
    nextEmail = String(email).trim().toLowerCase();
    if (!nextEmail) {
      const err = new Error("Email cannot be empty");
      err.statusCode = 400;
      throw err;
    }
    const duplicate = await findUserByEmail(nextEmail);
    if (duplicate && duplicate.id !== id) {
      const err = new Error("User with this email already exists");
      err.statusCode = 409;
      throw err;
    }
  }

  let nextName = current.name;
  if (name !== undefined) {
    nextName = String(name).trim();
    if (!nextName) {
      const err = new Error("Name cannot be empty");
      err.statusCode = 400;
      throw err;
    }
  }

  let nextRoleId = current.role_id;
  let nextRoleName = current.role;
  if (roleName !== undefined) {
    const role = await getRoleByName(roleName);
    if (!role) {
      const err = new Error(`Role '${roleName}' not found`);
      err.statusCode = 400;
      throw err;
    }
    nextRoleId = role.id;
    nextRoleName = role.name;
  }

  let nextPasswordHash = current.password_hash;
  if (password !== undefined && String(password).length > 0) {
    nextPasswordHash = await bcrypt.hash(String(password), 10);
  }

  await db.query(
    `UPDATE users
     SET email = ?, name = ?, password_hash = ?, role_id = ?
     WHERE id = ?`,
    [nextEmail, nextName, nextPasswordHash, nextRoleId, id],
  );

  return {
    id,
    email: nextEmail,
    name: nextName,
    role_id: nextRoleId,
    role: nextRoleName,
  };
}

async function deleteUser(id) {
  const [result] = await db.query("DELETE FROM users WHERE id = ?", [id]);
  return result.affectedRows > 0;
}

async function setRefreshTokenHash(userId, refreshToken) {
  const tokenHash = refreshToken ? hashToken(refreshToken) : null;
  await db.query("UPDATE users SET refresh_token_hash = ? WHERE id = ?", [
    tokenHash,
    userId,
  ]);
}

async function verifyPassword(plainPassword, passwordHash) {
  return bcrypt.compare(String(plainPassword), String(passwordHash));
}

function isRefreshTokenValid(storedHash, refreshToken) {
  if (!storedHash || !refreshToken) return false;
  return storedHash === hashToken(refreshToken);
}

module.exports = {
  hashToken,
  getRoleByName,
  listRoles,
  findUserByEmail,
  findUserById,
  listUsers,
  createUser,
  upsertAdminFromEnv,
  updateUser,
  deleteUser,
  setRefreshTokenHash,
  verifyPassword,
  isRefreshTokenValid,
};
