const express = require("express");
const router = express.Router();
const PositionModel = require("../../../models/dictionary/position_model");

// GET /api/dictionary/positions — получить все должности
router.get("/", async (req, res) => {
  try {
    const positions = await PositionModel.getAll();
    res.json(positions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dictionary/positions/:id — получить должность по ID
router.get("/:id", async (req, res) => {
  try {
    const position = await PositionModel.getById(req.params.id);
    if (!position) {
      return res.status(404).json({ error: "Position not found" });
    }
    res.json(position);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/dictionary/positions — создать новую должность
router.post("/", async (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title) {
      return res.status(400).json({ error: "Position title is required" });
    }

    const newPosition = await PositionModel.create({ title, description });
    res.status(201).json(newPosition);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /api/dictionary/positions/:id — удалить должность
router.delete("/:id", async (req, res) => {
  try {
    const success = await PositionModel.delete(req.params.id);
    if (!success) {
      return res.status(404).json({ error: "Position not found" });
    }
    res.json({ message: "Position deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
