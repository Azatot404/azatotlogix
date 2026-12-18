const express = require("express");
const router = express.Router();
const TrailerModel = require("../../../models/dictionary/trailer_model");

// GET /api/dictionary/trailers — получить все прицепы
router.get("/", async (req, res) => {
  try {
    const trailers = await TrailerModel.getAll();
    res.json(trailers);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dictionary/trailers/:id — получить прицеп по ID
router.get("/:id", async (req, res) => {
  try {
    const trailer = await TrailerModel.getById(req.params.id);
    if (!trailer) {
      return res.status(404).json({ error: "Trailer not found" });
    }
    res.json(trailer);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/dictionary/trailers — создать прицеп
router.post("/", async (req, res) => {
  try {
    const { brandModel, licensePlate, garageNumber, payloadCapacity } =
      req.body;

    if (!brandModel || !licensePlate) {
      return res
        .status(400)
        .json({ error: "brandModel and licensePlate are required" });
    }

    const newTrailer = await TrailerModel.create({
      brandModel,
      licensePlate,
      garageNumber,
      payloadCapacity,
    });

    res.status(201).json(newTrailer);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /api/dictionary/trailers/:id — обновить прицеп
router.put("/:id", async (req, res) => {
  try {
    const { brandModel, licensePlate, garageNumber, payloadCapacity } =
      req.body;
    if (!brandModel || !licensePlate) {
      return res
        .status(400)
        .json({ error: "brandModel and licensePlate are required" });
    }

    const updated = await TrailerModel.update(req.params.id, {
      brandModel,
      licensePlate,
      garageNumber,
      payloadCapacity,
    });

    if (!updated) {
      return res.status(404).json({ error: "Trailer not found" });
    }

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /api/dictionary/trailers/:id — удалить прицеп
router.delete("/:id", async (req, res) => {
  try {
    const success = await TrailerModel.delete(req.params.id);
    if (!success) {
      return res.status(404).json({ error: "Trailer not found" });
    }
    res.json({ message: "Trailer deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
