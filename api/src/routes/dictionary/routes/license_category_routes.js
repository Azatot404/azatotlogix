const express = require("express");
const router = express.Router();
const CategoryModel = require("../../../models/dictionary/license_category_model");

// GET /api/dictionary/categories — получить все категории
router.get("/", async (req, res) => {
  try {
    const categories = await CategoryModel.getAll();
    res.json(categories);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dictionary/categories/:id — получить категорию по ID
router.get("/:id", async (req, res) => {
  try {
    const category = await CategoryModel.getById(req.params.id);
    if (!category) {
      return res.status(404).json({ error: "Category not found" });
    }
    res.json(category);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/dictionary/categories — создать новую категорию
router.post("/", async (req, res) => {
  try {
    const { code, description } = req.body;
    if (!code) {
      return res.status(400).json({ error: "Category code is required" });
    }

    const newCategory = await CategoryModel.create({ code, description });
    res.status(201).json(newCategory);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /api/dictionary/categories/:id — удалить категорию
router.delete("/:id", async (req, res) => {
  try {
    const success = await CategoryModel.delete(req.params.id);
    if (!success) {
      return res.status(404).json({ error: "Category not found" });
    }
    res.json({ message: "Category deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
