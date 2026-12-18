const db = require("../../config/db");
const { randomUUID } = require("crypto");

class DriverLicenseModel {
  // Получить все удостоверения со связями (сотрудник и категории)
  static async getAll() {
    const [rows] = await db.query(`
      SELECT dl.*, 
             e.first_name, e.last_name, e.tab_number
      FROM driver_licenses dl
      JOIN employees e ON dl.employee_id = e.id
    `);

    const licenses = [];
    for (const row of rows) {
      const [categories] = await db.query(
        `
        SELECT lc.id, lc.code, lc.description
        FROM driver_license_categories dlc
        JOIN license_categories lc ON dlc.category_id = lc.id
        WHERE dlc.driver_license_id = ?
      `,
        [row.id],
      );

      licenses.push({
        id: row.id,
        employeeId: row.employee_id,
        employee: {
          tabNumber: row.tab_number,
          fullName: `${row.last_name} ${row.first_name}`,
        },
        licenseNumber: row.license_number,
        issueDate: row.issue_date,
        expiryDate: row.expiry_date,
        createdAt: row.created_at,
        categories: categories,
      });
    }

    return licenses;
  }

  // Получить удостоверение по ID
  static async getById(id) {
    const [rows] = await db.query(
      `
      SELECT dl.*, e.first_name, e.last_name, e.tab_number
      FROM driver_licenses dl
      JOIN employees e ON dl.employee_id = e.id
      WHERE dl.id = ?
    `,
      [id],
    );

    if (rows.length === 0) return null;
    const row = rows[0];

    const [categories] = await db.query(
      `
      SELECT lc.id, lc.code, lc.description
      FROM driver_license_categories dlc
      JOIN license_categories lc ON dlc.category_id = lc.id
      WHERE dlc.driver_license_id = ?
    `,
      [id],
    );

    return {
      id: row.id,
      employeeId: row.employee_id,
      employee: {
        tabNumber: row.tab_number,
        fullName: `${row.last_name} ${row.first_name}`,
      },
      licenseNumber: row.license_number,
      issueDate: row.issue_date,
      expiryDate: row.expiry_date,
      createdAt: row.created_at,
      categories: categories,
    };
  }

  // Создать удостоверение для сотрудника + сразу привязать категории
  static async create(data) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      const licenseId = randomUUID();
      // Создаем запись удостоверения, принимая employeeId
      await connection.query(
        `INSERT INTO driver_licenses (id, employee_id, license_number, issue_date, expiry_date) 
         VALUES (?, ?, ?, ?, ?)`,
        [
          licenseId,
          data.employeeId, // Передаем ID сотрудника
          data.licenseNumber,
          data.issueDate || null,
          data.expiryDate || null,
        ],
      );

      // Если переданы айдишники категорий — привязываем их
      if (data.categoryIds && Array.isArray(data.categoryIds)) {
        for (const categoryId of data.categoryIds) {
          const dlcId = randomUUID();
          await connection.query(
            `INSERT INTO driver_license_categories (id, driver_license_id, category_id) VALUES (?, ?, ?)`,
            [dlcId, licenseId, categoryId],
          );
        }
      }

      await connection.commit();
      return { id: licenseId, ...data };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // Удалить удостоверение
  static async delete(id) {
    const [result] = await db.query(
      "DELETE FROM driver_licenses WHERE id = ?",
      [id],
    );
    return result.affectedRows > 0;
  }

  // Обновить удостоверение и перезаписать категории ddd
  static async update(id, data) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      await connection.query(
        `UPDATE driver_licenses 
         SET license_number = ?, issue_date = ?, expiry_date = ? 
         WHERE id = ?`,
        [
          data.licenseNumber,
          data.issueDate || null,
          data.expiryDate || null,
          id,
        ],
      );

      // Перезаписываем категории: удаляем старые и вставляем актуальные
      if (data.categoryIds && Array.isArray(data.categoryIds)) {
        await connection.query(
          "DELETE FROM driver_license_categories WHERE driver_license_id = ?",
          [id],
        );

        for (const categoryId of data.categoryIds) {
          const dlcId = randomUUID();
          await connection.query(
            `INSERT INTO driver_license_categories (id, driver_license_id, category_id) VALUES (?, ?, ?)`,
            [dlcId, id, categoryId],
          );
        }
      }

      await connection.commit();
      return this.getById(id);
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}

module.exports = DriverLicenseModel;
