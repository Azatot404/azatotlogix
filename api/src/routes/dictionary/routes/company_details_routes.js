const express = require("express");
const router = express.Router();
const CompanyDetailsModel = require("../../../models/dictionary/company_details_model");

// GET /api/dictionary/company-details — получить реквизиты компании для путевого листа
router.get("/", async (req, res) => {
  try {
    const details = await CompanyDetailsModel.get();
    res.json(details || {});
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/dictionary/company-details — сохранить или обновить реквизиты
router.put("/", async (req, res) => {
  try {
    const { companyName, ownerInfo, address, phone, ogrn, okud, okpo } =
      req.body;

    if (!companyName) {
      return res.status(400).json({ error: "companyName is required" });
    }

    const updated = await CompanyDetailsModel.upsert({
      companyName,
      ownerInfo,
      address,
      phone,
      ogrn,
      okud,
      okpo,
    });

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PATCH /api/dictionary/company-details — частичное обновление реквизитов (можно передать только одно поле)
router.patch("/", async (req, res) => {
  try {
    const updated = await CompanyDetailsModel.updateFields(req.body);
    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
