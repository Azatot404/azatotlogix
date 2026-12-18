const db = require("../../config/db");
const { randomUUID } = require("crypto");

class CompanyDetailsModel {
  // Обычно в системе реквизиты компании едины (или преобладает одна основная запись)
  static async get() {
    const [rows] = await db.query(`SELECT * FROM company_details LIMIT 1`);
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      id: r.id,
      companyName: r.company_name,
      ownerInfo: r.owner_info,
      address: r.address,
      phone: r.phone,
      ogrn: r.ogrn,
      okud: r.okud,
      okpo: r.okpo,
      createdAt: r.created_at,
    };
  }

  static async upsert(data) {
    const existing = await this.get();

    if (existing) {
      await db.query(
        `UPDATE company_details 
         SET company_name = ?, owner_info = ?, address = ?, phone = ?, ogrn = ?, okud = ?, okpo = ?
         WHERE id = ?`,
        [
          data.companyName,
          data.ownerInfo || null,
          data.address || null,
          data.phone || null,
          data.ogrn || null,
          data.okud || null,
          data.okpo || null,
          existing.id,
        ],
      );
      return this.get();
    } else {
      const id = randomUUID();
      await db.query(
        `INSERT INTO company_details (id, company_name, owner_info, address, phone, ogrn, okud, okpo) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          data.companyName,
          data.ownerInfo || null,
          data.address || null,
          data.phone || null,
          data.ogrn || null,
          data.okud || null,
          data.okpo || null,
        ],
      );
      return this.get();
    }
  }

  // Частичное обновление компании (PATCH)
  static async updateFields(data) {
    const existing = await this.get();

    if (!existing) {
      // Если записей еще не было, а вызвали PATCH — создаем новую
      return this.upsert(data);
    }

    const fields = [];
    const params = [];

    if (data.companyName !== undefined) {
      fields.push("company_name = ?");
      params.push(data.companyName);
    }
    if (data.ownerInfo !== undefined) {
      fields.push("owner_info = ?");
      params.push(data.ownerInfo);
    }
    if (data.address !== undefined) {
      fields.push("address = ?");
      params.push(data.address);
    }
    if (data.phone !== undefined) {
      fields.push("phone = ?");
      params.push(data.phone);
    }
    if (data.ogrn !== undefined) {
      fields.push("ogrn = ?");
      params.push(data.ogrn);
    }
    if (data.okud !== undefined) {
      fields.push("okud = ?");
      params.push(data.okud);
    }
    if (data.okpo !== undefined) {
      fields.push("okpo = ?");
      params.push(data.okpo);
    }

    if (fields.length === 0) {
      return existing; // Нечего обновлять
    }

    params.push(existing.id);

    await db.query(
      `UPDATE company_details SET ${fields.join(", ")} WHERE id = ?`,
      params,
    );

    return this.get();
  }
}

module.exports = CompanyDetailsModel;
