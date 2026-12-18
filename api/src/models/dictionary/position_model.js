const db = require("../../config/db");
const { randomUUID } = require("crypto");

class PositionModel {
  // Получить все должности
  static async getAll() {
    const [rows] = await db.query("SELECT * FROM positions ORDER BY title ASC");
    return rows;
  }

  // Получить должность по ID
  static async getById(id) {
    const [rows] = await db.query("SELECT * FROM positions WHERE id = ?", [id]);
    return rows[0] || null;
  }

  // Создать новую должность
  static async create(data) {
    const id = randomUUID();
    await db.query(
      "INSERT INTO positions (id, title, description) VALUES (?, ?, ?)",
      [id, data.title, data.description || null],
    );
    return { id, ...data };
  }

  // Удалить должность по ID
  static async delete(id) {
    const [result] = await db.query("DELETE FROM positions WHERE id = ?", [id]);
    return result.affectedRows > 0;
  }
}

module.exports = PositionModel;
