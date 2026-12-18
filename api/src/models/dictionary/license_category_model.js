const db = require("../../config/db");
const { randomUUID } = require("crypto");

class LicenseCategoryModel {
  // Получить все категории
  static async getAll() {
    const [rows] = await db.query(
      "SELECT * FROM license_categories ORDER BY code ASC",
    );
    return rows;
  }

  // Получить категорию по ID
  static async getById(id) {
    const [rows] = await db.query(
      "SELECT * FROM license_categories WHERE id = ?",
      [id],
    );
    return rows[0] || null;
  }

  // Создать новую категорию (например, code: "B", description: "Легковые автомобили")
  static async create(data) {
    const id = randomUUID();
    await db.query(
      "INSERT INTO license_categories (id, code, description) VALUES (?, ?, ?)",
      [id, data.code, data.description || null],
    );
    return { id, ...data };
  }

  // Удалить категорию по ID
  static async delete(id) {
    const [result] = await db.query(
      "DELETE FROM license_categories WHERE id = ?",
      [id],
    );
    return result.affectedRows > 0;
  }
}

module.exports = LicenseCategoryModel;
