const express = require("express");
const router = express.Router();
const OwnerOrgMarkModel = require("../../../models/dictionary/owner_org_mark_model");

// GET /api/dictionary/owner-org-marks
router.get("/", async (req, res) => {
  try {
    const items = await OwnerOrgMarkModel.getAll();
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dictionary/owner-org-marks/:id
router.get("/:id", async (req, res) => {
  try {
    const item = await OwnerOrgMarkModel.getById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: "Owner org mark not found" });
    }
    res.json(item);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/dictionary/owner-org-marks
router.post("/", async (req, res) => {
  try {
    const { id, text } = req.body;
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Text is required" });
    }

    const created = await OwnerOrgMarkModel.create({ id, text });
    res.status(201).json(created);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /api/dictionary/owner-org-marks/:id
router.put("/:id", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Text is required" });
    }

    const updated = await OwnerOrgMarkModel.update(req.params.id, { text });
    if (!updated) {
      return res.status(404).json({ error: "Owner org mark not found" });
    }

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /api/dictionary/owner-org-marks/:id
router.delete("/:id", async (req, res) => {
  try {
    const success = await OwnerOrgMarkModel.delete(req.params.id);
    if (!success) {
      return res.status(404).json({ error: "Owner org mark not found" });
    }
    res.json({ message: "Owner org mark deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
