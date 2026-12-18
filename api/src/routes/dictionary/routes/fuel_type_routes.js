const express = require("express");
const router = express.Router();
const FuelTypeModel = require("../../../models/dictionary/fuel_type_model");

router.get("/", async (req, res) => {
  try {
    const items = await FuelTypeModel.getAll();
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/", async (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name)
      return res.status(400).json({ error: "Fuel type name is required" });
    const newItem = await FuelTypeModel.create({ name, description });
    res.status(201).json(newItem);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const success = await FuelTypeModel.delete(req.params.id);
    if (!success) return res.status(404).json({ error: "Fuel type not found" });
    res.json({ message: "Deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const { name, description } = req.body;
    if (name !== undefined && !String(name).trim()) {
      return res.status(400).json({ error: "Fuel type name is required" });
    }

    const updated = await FuelTypeModel.update(req.params.id, {
      name: name !== undefined ? String(name).trim() : undefined,
      description: description !== undefined ? description : undefined,
    });

    if (!updated) {
      return res.status(404).json({ error: "Fuel type not found" });
    }

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
