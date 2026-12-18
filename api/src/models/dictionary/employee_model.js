const db = require("../../config/db");
const { randomUUID } = require("crypto");

function normalizePositionIds(data) {
  if (Array.isArray(data.positionIds)) {
    return [...new Set(data.positionIds.filter(Boolean))];
  }
  if (data.positionId) {
    return [data.positionId];
  }
  return [];
}

function createPositionNotFoundError() {
  const err = new Error(
    "Одна или несколько выбранных должностей не найдены в справочнике",
  );
  err.statusCode = 400;
  return err;
}

class EmployeeModel {
  // Получить всех сотрудников с их должностями, СНИЛС и водительскими правами
  static async getAll() {
    const query = `
      SELECT 
        e.id, e.tab_number AS tabNumber, e.first_name AS firstName, 
        e.last_name AS lastName, e.middle_name AS middleName, e.snils,
        e.phone, e.email, e.created_at AS createdAt,
        dl.id AS license_id, dl.license_number AS license_number,
        dl.issue_date AS license_issue_date, dl.expiry_date AS license_expiry_date
      FROM employees e
      LEFT JOIN driver_licenses dl ON dl.employee_id = e.id
      ORDER BY e.last_name ASC, e.first_name ASC
    `;
    const [rows] = await db.query(query);

    const employees = [];
    for (const row of rows) {
      const [posRows] = await db.query(
        `
        SELECT p.id, p.title, p.description, ep.is_primary AS isPrimary
        FROM employee_positions ep
        JOIN positions p ON ep.position_id = p.id
        WHERE ep.employee_id = ?
        ORDER BY ep.is_primary DESC, p.title ASC
      `,
        [row.id],
      );

      let categories = [];
      if (row.license_id) {
        const [catRows] = await db.query(
          `
          SELECT lc.id, lc.code, lc.description 
          FROM driver_license_categories dlc
          JOIN license_categories lc ON dlc.category_id = lc.id
          WHERE dlc.driver_license_id = ?
        `,
          [row.license_id],
        );
        categories = catRows;
      }

      employees.push({
        id: row.id,
        tabNumber: row.tabNumber,
        firstName: row.firstName,
        lastName: row.lastName,
        middleName: row.middleName,
        snils: row.snils,
        phone: row.phone,
        email: row.email,
        createdAt: row.createdAt,
        positions: posRows.map((p) => ({
          id: p.id,
          title: p.title,
          description: p.description,
          isPrimary: Boolean(p.isPrimary),
        })),
        // Для обратной совместимости, если где-то ожидается одиночный объект position
        position: posRows[0]
          ? {
              id: posRows[0].id,
              title: posRows[0].title,
              description: posRows[0].description,
            }
          : null,
        license: row.license_id
          ? {
              id: row.license_id,
              number: row.license_number,
              issueDate: row.license_issue_date,
              expiryDate: row.license_expiry_date,
              categories,
            }
          : null,
      });
    }

    return employees;
  }

  // Получить сотрудника по ID (включая должности и права)
  static async getById(id) {
    const [rows] = await db.query(
      `
      SELECT 
        e.id, e.tab_number AS tabNumber, e.first_name AS firstName, 
        e.last_name AS lastName, e.middle_name AS middleName, e.snils,
        e.phone, e.email, e.created_at AS createdAt,
        dl.id AS license_id, dl.license_number AS license_number,
        dl.issue_date AS license_issue_date, dl.expiry_date AS license_expiry_date
      FROM employees e
      LEFT JOIN driver_licenses dl ON dl.employee_id = e.id
      WHERE e.id = ?
    `,
      [id],
    );

    const row = rows[0];
    if (!row) return null;

    const [posRows] = await db.query(
      `
      SELECT p.id, p.title, p.description, ep.is_primary AS isPrimary
      FROM employee_positions ep
      JOIN positions p ON ep.position_id = p.id
      WHERE ep.employee_id = ?
      ORDER BY ep.is_primary DESC, p.title ASC
    `,
      [row.id],
    );

    let categories = [];
    if (row.license_id) {
      const [catRows] = await db.query(
        `
        SELECT lc.id, lc.code, lc.description 
        FROM driver_license_categories dlc
        JOIN license_categories lc ON dlc.category_id = lc.id
        WHERE dlc.driver_license_id = ?
      `,
        [row.license_id],
      );
      categories = catRows;
    }

    return {
      id: row.id,
      tabNumber: row.tabNumber,
      firstName: row.firstName,
      lastName: row.lastName,
      middleName: row.middleName,
      snils: row.snils,
      phone: row.phone,
      email: row.email,
      createdAt: row.createdAt,
      positions: posRows.map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        isPrimary: Boolean(p.isPrimary),
      })),
      position: posRows[0]
        ? {
            id: posRows[0].id,
            title: posRows[0].title,
            description: posRows[0].description,
          }
        : null,
      license: row.license_id
        ? {
            id: row.license_id,
            number: row.license_number,
            issueDate: row.license_issue_date,
            expiryDate: row.license_expiry_date,
            categories,
          }
        : null,
    };
  }

  // Создать нового сотрудника с одной или несколькими должностями
  static async create(data) {
    const id = randomUUID();
    const positionIds = normalizePositionIds(data);
    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();

      await conn.query(
        `INSERT INTO employees (id, tab_number, first_name, last_name, middle_name, snils, phone, email) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          data.tabNumber || null,
          data.firstName,
          data.lastName,
          data.middleName || null,
          data.snils || null,
          data.phone || null,
          data.email || null,
        ],
      );

      for (let i = 0; i < positionIds.length; i++) {
        await conn.query(
          `INSERT INTO employee_positions (id, employee_id, position_id, is_primary) 
           VALUES (?, ?, ?, ?)`,
          [randomUUID(), id, positionIds[i], i === 0 ? 1 : 0],
        );
      }

      await conn.commit();
      return this.getById(id);
    } catch (err) {
      await conn.rollback();
      if (err.code === "ER_NO_REFERENCED_ROW_2") {
        throw createPositionNotFoundError();
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  // Обновить данные сотрудника и его должности
  static async update(id, data) {
    const existing = await this.getById(id);
    if (!existing) return null;

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query(
        `UPDATE employees
         SET tab_number = ?,
             first_name = ?,
             last_name = ?,
             middle_name = ?,
             snils = ?,
             phone = ?,
             email = ?
         WHERE id = ?`,
        [
          data.tabNumber !== undefined
            ? data.tabNumber || null
            : existing.tabNumber,
          data.firstName !== undefined ? data.firstName : existing.firstName,
          data.lastName !== undefined ? data.lastName : existing.lastName,
          data.middleName !== undefined
            ? data.middleName || null
            : existing.middleName,
          data.snils !== undefined ? data.snils || null : existing.snils,
          data.phone !== undefined ? data.phone || null : existing.phone,
          data.email !== undefined ? data.email || null : existing.email,
          id,
        ],
      );

      if (Array.isArray(data.positionIds) || data.positionId !== undefined) {
        const positionIds = normalizePositionIds(data);
        await conn.query(
          "DELETE FROM employee_positions WHERE employee_id = ?",
          [id],
        );

        for (let i = 0; i < positionIds.length; i++) {
          await conn.query(
            `INSERT INTO employee_positions (id, employee_id, position_id, is_primary) 
             VALUES (?, ?, ?, ?)`,
            [randomUUID(), id, positionIds[i], i === 0 ? 1 : 0],
          );
        }
      }

      await conn.commit();
      return this.getById(id);
    } catch (err) {
      await conn.rollback();
      if (err.code === "ER_NO_REFERENCED_ROW_2") {
        throw createPositionNotFoundError();
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  // Удалить сотрудника
  static async delete(id) {
    const [result] = await db.query("DELETE FROM employees WHERE id = ?", [id]);
    return result.affectedRows > 0;
  }
}

module.exports = EmployeeModel;
