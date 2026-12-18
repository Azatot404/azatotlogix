const express = require("express");
const db = require("../config/db");

const router = express.Router();

router.get("/", async (_req, res) => {
  try {
    await db.query("SELECT 1");
    res.status(200).json({ status: "ok", db: "ok" });
  } catch (err) {
    console.error("Healthcheck failed:", err?.message || err);
    res.status(503).json({ status: "error", db: "unavailable" });
  }
});

module.exports = router;
