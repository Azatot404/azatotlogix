const db = require("../../config/db");
const { randomUUID } = require("crypto");

class FuelTypeModel {
  static async getAll() {
    const [rows] = await db.query("SELECT * FROM fuel_types ORDER BY name ASC");
    return rows;
  }

  static async create(data) {
    const id = randomUUID();
    await db.query(
      "INSERT INTO fuel_types (id, name, description) VALUES (?, ?, ?)",
      [id, data.name, data.description || null],
    );
    return { id, ...data };
  }

  static async update(id, data) {
    const [existingRows] = await db.query(
      "SELECT * FROM fuel_types WHERE id = ?",
      [id],
    );
    if (existingRows.length === 0) {
      return null;
    }

    const current = existingRows[0];
    const nextName = data.name !== undefined ? data.name : current.name;
    const nextDescription =
      data.description !== undefined ? data.description : current.description;

    await db.query(
      "UPDATE fuel_types SET name = ?, description = ? WHERE id = ?",
      [nextName, nextDescription || null, id],
    );

    return {
      id,
      name: nextName,
      description: nextDescription || null,
    };
  }

  static async delete(id) {
    const [result] = await db.query("DELETE FROM fuel_types WHERE id = ?", [
      id,
    ]);
    return result.affectedRows > 0;
  }
}

module.exports = FuelTypeModel;
