const db = require("../../config/db");
const { randomUUID } = require("crypto");

class CommunicationTypeModel {
  static async getAll() {
    const [rows] = await db.query(`
      SELECT id, text, created_at AS createdAt, updated_at AS updatedAt
      FROM communication_types
      ORDER BY created_at ASC, text ASC
    `);
    return rows;
  }

  static async getById(id) {
    const [rows] = await db.query(
      `SELECT id, text, created_at AS createdAt, updated_at AS updatedAt
       FROM communication_types
       WHERE id = ?`,
      [id],
    );
    return rows[0] || null;
  }

  static async create(data) {
    const id = data.id ? String(data.id).trim() : randomUUID();
    const text = String(data.text).trim();

    await db.query(`INSERT INTO communication_types (id, text) VALUES (?, ?)`, [
      id,
      text,
    ]);

    return this.getById(id);
  }

  static async update(id, data) {
    const text = String(data.text).trim();

    const [result] = await db.query(
      `UPDATE communication_types SET text = ? WHERE id = ?`,
      [text, id],
    );

    if (result.affectedRows === 0) return null;
    return this.getById(id);
  }

  static async delete(id) {
    const [result] = await db.query(
      `DELETE FROM communication_types WHERE id = ?`,
      [id],
    );
    return result.affectedRows > 0;
  }
}

module.exports = CommunicationTypeModel;
