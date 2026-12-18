const express = require("express");
const router = express.Router();
const CommunicationTypeModel = require("../../../models/dictionary/communication_type_model");

// GET /api/dictionary/communication-types
router.get("/", async (req, res) => {
  try {
    const items = await CommunicationTypeModel.getAll();
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dictionary/communication-types/:id
router.get("/:id", async (req, res) => {
  try {
    const item = await CommunicationTypeModel.getById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: "Communication type not found" });
    }
    res.json(item);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/dictionary/communication-types
router.post("/", async (req, res) => {
  try {
    const { id, text } = req.body;
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Text is required" });
    }

    const created = await CommunicationTypeModel.create({ id, text });
    res.status(201).json(created);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /api/dictionary/communication-types/:id
router.put("/:id", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Text is required" });
    }

    const updated = await CommunicationTypeModel.update(req.params.id, {
      text,
    });
    if (!updated) {
      return res.status(404).json({ error: "Communication type not found" });
    }

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /api/dictionary/communication-types/:id
router.delete("/:id", async (req, res) => {
  try {
    const success = await CommunicationTypeModel.delete(req.params.id);
    if (!success) {
      return res.status(404).json({ error: "Communication type not found" });
    }
    res.json({ message: "Communication type deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
