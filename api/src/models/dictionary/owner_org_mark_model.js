const db = require("../../config/db");
const { randomUUID } = require("crypto");

class OwnerOrgMarkModel {
  static async getAll() {
    const [rows] = await db.query(`
      SELECT id, text, created_at AS createdAt, updated_at AS updatedAt
      FROM owner_org_marks
      ORDER BY created_at ASC, text ASC
    `);
    return rows;
  }

  static async getById(id) {
    const [rows] = await db.query(
      `SELECT id, text, created_at AS createdAt, updated_at AS updatedAt
       FROM owner_org_marks
       WHERE id = ?`,
      [id],
    );
    return rows[0] || null;
  }

  static async create(data) {
    const id = data.id ? String(data.id).trim() : randomUUID();
    const text = String(data.text).trim();

    await db.query(`INSERT INTO owner_org_marks (id, text) VALUES (?, ?)`, [
      id,
      text,
    ]);

    return this.getById(id);
  }

  static async update(id, data) {
    const text = String(data.text).trim();

    const [result] = await db.query(
      `UPDATE owner_org_marks SET text = ? WHERE id = ?`,
      [text, id],
    );

    if (result.affectedRows === 0) return null;
    return this.getById(id);
  }

  static async delete(id) {
    const [result] = await db.query(
      `DELETE FROM owner_org_marks WHERE id = ?`,
      [id],
    );
    return result.affectedRows > 0;
  }
}

module.exports = OwnerOrgMarkModel;
