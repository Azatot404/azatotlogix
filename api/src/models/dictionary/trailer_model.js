const db = require("../../config/db");
const { randomUUID } = require("crypto");

class TrailerModel {
  static async getAll() {
    const [rows] = await db.query(`
      SELECT 
        id, brand_model AS brandModel, license_plate AS licensePlate,
        garage_number AS garageNumber,
        payload_capacity AS payloadCapacity, created_at AS createdAt
      FROM trailers
      ORDER BY brand_model ASC
    `);

    return rows.map((row) => ({
      id: row.id,
      brandModel: row.brandModel,
      licensePlate: row.licensePlate,
      garageNumber: row.garageNumber,
      payloadCapacity: row.payloadCapacity,
      createdAt: row.createdAt,
    }));
  }

  static async getById(id) {
    const [rows] = await db.query(
      `
      SELECT 
        id, brand_model AS brandModel, license_plate AS licensePlate,
        garage_number AS garageNumber,
        payload_capacity AS payloadCapacity, created_at AS createdAt
      FROM trailers
      WHERE id = ?
    `,
      [id],
    );

    if (!rows[0]) return null;
    const row = rows[0];
    return {
      id: row.id,
      brandModel: row.brandModel,
      licensePlate: row.licensePlate,
      garageNumber: row.garageNumber,
      payloadCapacity: row.payloadCapacity,
      createdAt: row.createdAt,
    };
  }

  static async create(data) {
    const id = randomUUID();
    await db.query(
      `INSERT INTO trailers (id, brand_model, license_plate, garage_number, payload_capacity) 
       VALUES (?, ?, ?, ?, ?)`,
      [
        id,
        data.brandModel,
        data.licensePlate,
        data.garageNumber || null,
        data.payloadCapacity || null,
      ],
    );
    return this.getById(id);
  }

  static async update(id, data) {
    const [result] = await db.query(
      `UPDATE trailers 
       SET brand_model = ?, license_plate = ?, garage_number = ?, payload_capacity = ? 
       WHERE id = ?`,
      [
        data.brandModel,
        data.licensePlate,
        data.garageNumber || null,
        data.payloadCapacity || null,
        id,
      ],
    );

    if (result.affectedRows === 0) return null;
    return this.getById(id);
  }

  static async delete(id) {
    const [result] = await db.query("DELETE FROM trailers WHERE id = ?", [id]);
    return result.affectedRows > 0;
  }
}

module.exports = TrailerModel;
