const express = require("express");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");
const {
  listUsers,
  listRoles,
  findUserById,
  createUser,
  updateUser,
  deleteUser,
} = require("../models/userModel");
const { listAuthLogs } = require("../models/userAuthLogModel");

const router = express.Router();

// Все операции с пользователями требуют авторизации и роли admin
router.use(requireAuth, requireRole("admin"));

// GET /api/users/roles — список доступных ролей (admin, user)
router.get("/roles", async (req, res) => {
  try {
    const roles = await listRoles();
    return res.json({ roles });
  } catch (err) {
    console.error("GET /api/users/roles error:", err);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/users/auth-logs — журнал входов и выходов пользователей (только admin)
router.get("/auth-logs", async (req, res) => {
  try {
    const { limit, userId, eventType } = req.query;
    const logs = await listAuthLogs({ limit, userId, eventType });
    return res.json({ logs });
  } catch (err) {
    console.error("GET /api/users/auth-logs error:", err);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/users — список всех пользователей
router.get("/", async (req, res) => {
  try {
    const users = await listUsers();
    return res.json({ users });
  } catch (err) {
    console.error("GET /api/users error:", err);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/users/:id — получить пользователя по id
router.get("/:id", async (req, res) => {
  try {
    const row = await findUserById(req.params.id);
    if (!row) {
      return res.status(404).json({ error: "User not found" });
    }
    return res.json({
      user: {
        id: row.id,
        email: row.email,
        name: row.name,
        role_id: row.role_id,
        role: row.role,
        created_at: row.created_at,
        updated_at: row.updated_at,
      },
    });
  } catch (err) {
    console.error("GET /api/users/:id error:", err);
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/users — создать нового пользователя (только admin)
router.post("/", async (req, res) => {
  try {
    const email = String(req.body?.email || "")
      .trim()
      .toLowerCase();
    const name = String(req.body?.name || "").trim();
    const password = String(req.body?.password || "");
    const roleName = req.body?.role ? String(req.body.role).trim() : "user";

    if (!email || !name || !password) {
      return res
        .status(400)
        .json({ error: "email, name and password are required" });
    }

    const user = await createUser({ email, name, password, roleName });
    return res.status(201).json({ user });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error("POST /api/users error:", err);
    return res.status(500).json({ error: err.message });
  }
});

// PATCH /api/users/:id — обновить данные или роль пользователя (только admin)
router.patch("/:id", async (req, res) => {
  try {
    const updated = await updateUser(req.params.id, {
      name: req.body?.name,
      email: req.body?.email,
      password: req.body?.password,
      roleName: req.body?.role,
    });
    return res.json({ user: updated });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error("PATCH /api/users/:id error:", err);
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/users/:id — удалить пользователя (только admin)
router.delete("/:id", async (req, res) => {
  try {
    if (req.user?.userId === req.params.id) {
      return res
        .status(400)
        .json({ error: "Admin cannot delete their own account" });
    }

    const deleted = await deleteUser(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "User not found" });
    }
    return res.json({ message: "User deleted successfully" });
  } catch (err) {
    console.error("DELETE /api/users/:id error:", err);
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
