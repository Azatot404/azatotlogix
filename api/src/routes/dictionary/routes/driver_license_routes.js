const express = require("express");
const router = express.Router();
const DriverLicenseModel = require("../../../models/dictionary/driver_license_model");

// GET /api/dictionary/licenses — получить все удостоверения
router.get("/", async (req, res) => {
  try {
    const licenses = await DriverLicenseModel.getAll();
    res.json(licenses);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dictionary/licenses/:id — получить по ID
router.get("/:id", async (req, res) => {
  try {
    const license = await DriverLicenseModel.getById(req.params.id);
    if (!license) {
      return res.status(404).json({ error: "License not found" });
    }
    res.json(license);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/dictionary/licenses — создать удостоверение для сотрудника
router.post("/", async (req, res) => {
  try {
    const { employeeId, licenseNumber, issueDate, expiryDate, categoryIds } =
      req.body;

    if (!employeeId || !licenseNumber) {
      return res
        .status(400)
        .json({ error: "employeeId and licenseNumber are required" });
    }

    const newLicense = await DriverLicenseModel.create({
      employeeId,
      licenseNumber,
      issueDate,
      expiryDate,
      categoryIds,
    });

    res.status(201).json(newLicense);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /api/dictionary/licenses/:id — удалить удостоверение
router.delete("/:id", async (req, res) => {
  try {
    const success = await DriverLicenseModel.delete(req.params.id);
    if (!success) {
      return res.status(404).json({ error: "License not found" });
    }
    res.json({ message: "License deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/dictionary/licenses/:id — обновить удостоверение и категории
router.put("/:id", async (req, res) => {
  try {
    const { licenseNumber, issueDate, expiryDate, categoryIds } = req.body;
    if (!licenseNumber) {
      return res.status(400).json({ error: "licenseNumber is required" });
    }

    const updated = await DriverLicenseModel.update(req.params.id, {
      licenseNumber,
      issueDate,
      expiryDate,
      categoryIds,
    });

    if (!updated) {
      return res.status(404).json({ error: "License not found" });
    }

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
