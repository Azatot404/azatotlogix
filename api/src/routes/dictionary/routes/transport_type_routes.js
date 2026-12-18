const express = require("express");
const router = express.Router();
const TransportTypeModel = require("../../../models/dictionary/transport_type_model");

// GET /api/dictionary/transport-types
router.get("/", async (req, res) => {
  try {
    const items = await TransportTypeModel.getAll();
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dictionary/transport-types/:id
router.get("/:id", async (req, res) => {
  try {
    const item = await TransportTypeModel.getById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: "Transport type not found" });
    }
    res.json(item);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/dictionary/transport-types
router.post("/", async (req, res) => {
  try {
    const { id, text } = req.body;
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Text is required" });
    }

    const created = await TransportTypeModel.create({ id, text });
    res.status(201).json(created);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /api/dictionary/transport-types/:id
router.put("/:id", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Text is required" });
    }

    const updated = await TransportTypeModel.update(req.params.id, { text });
    if (!updated) {
      return res.status(404).json({ error: "Transport type not found" });
    }

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /api/dictionary/transport-types/:id
router.delete("/:id", async (req, res) => {
  try {
    const success = await TransportTypeModel.delete(req.params.id);
    if (!success) {
      return res.status(404).json({ error: "Transport type not found" });
    }
    res.json({ message: "Transport type deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
