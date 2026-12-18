const express = require("express");
const router = express.Router();
const DLCModel = require("../../../models/dictionary/driver_license_category_model");
// GET /api/driver-license-categories — получить все связи
router.get("/", async (req, res) => {
  try {
    const items = await DLCModel.getAll();
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/driver-license-categories/:id — получить связь по ID
router.get("/:id", async (req, res) => {
  try {
    const item = await DLCModel.getById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: "Record not found" });
    }
    res.json(item);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/driver-license-categories — создать связь (привязать категорию к правам)
router.post("/", async (req, res) => {
  try {
    const { driverLicenseId, categoryId } = req.body;
    if (!driverLicenseId || !categoryId) {
      return res
        .status(400)
        .json({ error: "driverLicenseId and categoryId are required" });
    }
    const newItem = await DLCModel.create({ driverLicenseId, categoryId });
    res.status(201).json(newItem);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /api/driver-license-categories/:id — удалить связь
router.delete("/:id", async (req, res) => {
  try {
    const success = await DLCModel.delete(req.params.id);
    if (!success) {
      return res.status(404).json({ error: "Record not found" });
    }
    res.json({ message: "Deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
