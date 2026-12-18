const db = require("../../config/db");
const { randomUUID } = require("crypto");

class ClientModel {
  static async getAll() {
    // Получаем клиентов
    const [clients] = await db.query(`
      SELECT id, name, phone, email, created_at AS createdAt
      FROM clients
      ORDER BY name ASC
    `);

    if (clients.length === 0) return [];

    const clientIds = clients.map((c) => c.id);

    // Получаем все адреса для этих клиентов одним запросом
    const [addresses] = await db.query(
      `SELECT id, client_id AS clientId, address, city, comment, created_at AS createdAt
       FROM client_addresses
       WHERE client_id IN (?)`,
      [clientIds],
    );

    // Группируем адреса по клиентам
    const addressMap = addresses.reduce((acc, addr) => {
      if (!acc[addr.clientId]) acc[addr.clientId] = [];
      acc[addr.clientId].push(addr);
      return acc;
    }, {});

    return clients.map((client) => ({
      ...client,
      addresses: addressMap[client.id] || [],
    }));
  }

  static async getById(id) {
    const [rows] = await db.query(
      `SELECT id, name, phone, email, created_at AS createdAt
       FROM clients WHERE id = ?`,
      [id],
    );

    if (!rows[0]) return null;
    const client = rows[0];

    const [addresses] = await db.query(
      `SELECT id, client_id AS clientId, address, city, comment, created_at AS createdAt
       FROM client_addresses WHERE client_id = ?`,
      [id],
    );

    return {
      ...client,
      addresses,
    };
  }

  static async create(data) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      const clientId = randomUUID();
      await connection.query(
        `INSERT INTO clients (id, name, phone, email) VALUES (?, ?, ?, ?)`,
        [clientId, data.name, data.phone || null, data.email || null],
      );

      // Если переданы адреса (массив), сохраняем их
      if (Array.isArray(data.addresses) && data.addresses.length > 0) {
        for (const addr of data.addresses) {
          const addressId = randomUUID();
          await connection.query(
            `INSERT INTO client_addresses (id, client_id, address, city, comment) VALUES (?, ?, ?, ?, ?)`,
            [
              addressId,
              clientId,
              addr.address,
              addr.city || null,
              addr.comment || null,
            ],
          );
        }
      }

      await connection.commit();
      return this.getById(clientId);
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  static async update(id, data) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      await connection.query(
        `UPDATE clients SET name = ?, phone = ?, email = ? WHERE id = ?`,
        [data.name, data.phone || null, data.email || null, id],
      );

      // Если передан новый список адресов, перезапишем их (или можно делать точечное обновление)
      if (Array.isArray(data.addresses)) {
        await connection.query(
          `DELETE FROM client_addresses WHERE client_id = ?`,
          [id],
        );

        for (const addr of data.addresses) {
          const addressId = randomUUID();
          await connection.query(
            `INSERT INTO client_addresses (id, client_id, address, city, comment) VALUES (?, ?, ?, ?, ?)`,
            [
              addressId,
              id,
              addr.address,
              addr.city || null,
              addr.comment || null,
            ],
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

  static async delete(id) {
    const [result] = await db.query("DELETE FROM clients WHERE id = ?", [id]);
    return result.affectedRows > 0;
  }

  // Добавить адрес конкретному клиенту
  static async addAddress(clientId, data) {
    const addressId = randomUUID();
    await db.query(
      `INSERT INTO client_addresses (id, client_id, address, city, comment) VALUES (?, ?, ?, ?, ?)`,
      [
        addressId,
        clientId,
        data.address,
        data.city || null,
        data.comment || null,
      ],
    );
    const [rows] = await db.query(
      `SELECT id, client_id AS clientId, address, city, comment, created_at AS createdAt 
       FROM client_addresses WHERE id = ?`,
      [addressId],
    );
    return rows[0];
  }

  // Удалить конкретный адрес по его ID
  static async removeAddress(addressId) {
    const [result] = await db.query(
      `DELETE FROM client_addresses WHERE id = ?`,
      [addressId],
    );
    return result.affectedRows > 0;
  }
}

module.exports = ClientModel;
