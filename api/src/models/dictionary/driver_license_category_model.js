const db = require("../../config/db");
const { randomUUID } = require("crypto");

class DriverLicenseCategoryModel {
  // Получить все связи
  static async getAll() {
    const [rows] = await db.query(`
      SELECT dlc.id, dlc.driver_license_id, dlc.category_id, dlc.created_at,
             dl.license_number, lc.code as category_code
      FROM driver_license_categories dlc
      JOIN driver_licenses dl ON dlc.driver_license_id = dl.id
      JOIN license_categories lc ON dlc.category_id = lc.id
    `);
    return rows;
  }

  // Получить связь по ID
  static async getById(id) {
    const [rows] = await db.query(
      `
      SELECT dlc.id, dlc.driver_license_id, dlc.category_id, dlc.created_at,
             dl.license_number, lc.code as category_code
      FROM driver_license_categories dlc
      JOIN driver_licenses dl ON dlc.driver_license_id = dl.id
      JOIN license_categories lc ON dlc.category_id = lc.id
      WHERE dlc.id = ?
    `,
      [id],
    );
    return rows[0] || null;
  }

  // Создать связь (привязать категорию к удостоверению)
  static async create(data) {
    const id = randomUUID();
    await db.query(
      `INSERT INTO driver_license_categories (id, driver_license_id, category_id) VALUES (?, ?, ?)`,
      [id, data.driverLicenseId, data.categoryId],
    );
    return { id, ...data };
  }

  // Удалить связь по ID
  static async delete(id) {
    const [result] = await db.query(
      "DELETE FROM driver_license_categories WHERE id = ?",
      [id],
    );
    return result.affectedRows > 0;
  }
}

module.exports = DriverLicenseCategoryModel;
