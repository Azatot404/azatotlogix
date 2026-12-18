const db = require("../../config/db");
const { randomUUID } = require("crypto");

function parseConsumption(val) {
  if (val === "" || val === undefined || val === null) return null;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function parseDraftFlag(data) {
  const raw = data?.isDraft !== undefined ? data.isDraft : data?.is_draft;
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "number") return raw === 1;
  if (typeof raw === "string") {
    const norm = raw.trim().toLowerCase();
    return norm === "true" || norm === "1" || norm === "yes";
  }
  return false;
}

function isNonEmpty(val) {
  return val !== undefined && val !== null && String(val).trim() !== "";
}

function normalizeTanks(data) {
  if (Array.isArray(data.tanks)) {
    return data.tanks
      .filter(
        (t) =>
          t &&
          (t.capacityLiters !== undefined ||
            t.fuelTypeId ||
            t.fuelConsumption !== undefined ||
            t.fuel_consumption !== undefined ||
            t.name !== undefined),
      )
      .map((t, index) => ({
        id: t.id ? String(t.id).trim() : null,
        tankNumber: Number(t.tankNumber) || index + 1,
        name: t.name ? String(t.name).trim() : `Бак ${index + 1}`,
        capacityLiters:
          t.capacityLiters !== "" && t.capacityLiters != null
            ? Number(t.capacityLiters)
            : 0,
        fuelTypeId: t.fuelTypeId || data.fuelTypeId || null,
        fuelConsumption: parseConsumption(
          t.fuelConsumption !== undefined
            ? t.fuelConsumption
            : t.fuel_consumption,
        ),
      }));
  }

  if (data.fuelTypeId) {
    return [
      {
        tankNumber: 1,
        name: "Бак 1",
        capacityLiters: Number(data.tankCapacityLiters) || 0,
        fuelTypeId: data.fuelTypeId,
        fuelConsumption: null,
      },
    ];
  }

  return [];
}

function mapTankRow(tr) {
  return {
    id: tr.id,
    tankNumber: Number(tr.tankNumber),
    name: tr.name,
    capacityLiters: Number(tr.capacityLiters ?? 0),
    fuelConsumption:
      tr.fuelConsumption !== null && tr.fuelConsumption !== undefined
        ? Number(tr.fuelConsumption)
        : null,
    fuelTypeId: tr.fuelTypeId,
    fuelType: tr.fuelTypeId
      ? {
          id: tr.fuelTypeId,
          name: tr.ft_name,
          description: tr.ft_desc,
        }
      : null,
  };
}

async function syncVehicleTanks(conn, vehicleId, existingTanks, incomingTanks) {
  const existingTankIds = new Set(
    (existingTanks || []).map((t) => String(t.id)),
  );
  const keptTankIds = new Set();

  const resolvedTanks = (incomingTanks || []).map((tank) => {
    const candidateId = tank.id ? String(tank.id) : null;
    const isExisting =
      candidateId &&
      existingTankIds.has(candidateId) &&
      !keptTankIds.has(candidateId);
    if (isExisting) {
      keptTankIds.add(candidateId);
      return { ...tank, resolvedId: candidateId };
    }
    return { ...tank, resolvedId: null };
  });

  const removedTankIds = [...existingTankIds].filter(
    (tankId) => !keptTankIds.has(tankId),
  );

  if (removedTankIds.length > 0) {
    const placeholders = removedTankIds.map(() => "?").join(", ");
    const [affectedWaybills] = await conn.query(
      `SELECT DISTINCT waybill_id AS waybillId
       FROM waybill_refuelings
       WHERE tank_id IN (${placeholders})`,
      removedTankIds,
    );

    await conn.query(
      `DELETE FROM waybill_refuelings WHERE tank_id IN (${placeholders})`,
      removedTankIds,
    );

    await conn.query(
      `DELETE FROM vehicle_tanks WHERE vehicle_id = ? AND id IN (${placeholders})`,
      [vehicleId, ...removedTankIds],
    );

    for (const row of affectedWaybills || []) {
      if (!row?.waybillId) continue;
      await conn.query(
        `UPDATE waybills
         SET fuel_given = COALESCE(
           (SELECT SUM(equivalent_liters) FROM waybill_refuelings WHERE waybill_id = ?),
           0
         )
         WHERE id = ?`,
        [row.waybillId, row.waybillId],
      );
    }
  }

  if (keptTankIds.size > 0) {
    await conn.query(
      "UPDATE vehicle_tanks SET tank_number = tank_number + 10000 WHERE vehicle_id = ?",
      [vehicleId],
    );
  }

  for (let i = 0; i < resolvedTanks.length; i++) {
    const tank = resolvedTanks[i];
    const tankNumber = i + 1;
    const tankName = tank.name || `Бак ${tankNumber}`;
    const fuelConsumption =
      tank.fuelConsumption !== undefined ? tank.fuelConsumption : null;

    if (tank.resolvedId) {
      await conn.query(
        `UPDATE vehicle_tanks
         SET fuel_type_id = ?, tank_number = ?, name = ?, capacity_liters = ?, fuel_consumption = ?
         WHERE id = ? AND vehicle_id = ?`,
        [
          tank.fuelTypeId || null,
          tankNumber,
          tankName,
          tank.capacityLiters,
          fuelConsumption,
          tank.resolvedId,
          vehicleId,
        ],
      );
    } else {
      await conn.query(
        `INSERT INTO vehicle_tanks (id, vehicle_id, fuel_type_id, tank_number, name, capacity_liters, fuel_consumption)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          randomUUID(),
          vehicleId,
          tank.fuelTypeId || null,
          tankNumber,
          tankName,
          tank.capacityLiters,
          fuelConsumption,
        ],
      );
    }
  }
}

class VehicleModel {
  static async getAll(options = {}) {
    const { includeDrafts = false, draftsOnly = false } = options;
    const whereClauses = [];

    if (draftsOnly === true || draftsOnly === "true" || draftsOnly === "1") {
      whereClauses.push("COALESCE(v.is_draft, 0) = 1");
    } else if (
      includeDrafts !== true &&
      includeDrafts !== "true" &&
      includeDrafts !== "1"
    ) {
      whereClauses.push("COALESCE(v.is_draft, 0) = 0");
    }

    const whereSql =
      whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const [rows] = await db.query(`
      SELECT 
        v.id, v.brand_model AS brandModel, v.license_plate AS licensePlate, 
        COALESCE(v.is_draft, 0) AS isDraftRaw,
        v.fuel_type_id AS legacyFuelTypeId, v.created_at AS createdAt,
        ft.id AS ft_id, ft.name AS ft_name, ft.description AS ft_desc
      FROM vehicles v
      LEFT JOIN fuel_types ft ON v.fuel_type_id = ft.id
      ${whereSql}
      ORDER BY v.brand_model ASC
    `);

    const [tankRows] = await db.query(`
      SELECT 
        vt.id, vt.vehicle_id AS vehicleId, vt.fuel_type_id AS fuelTypeId,
        vt.tank_number AS tankNumber, vt.name,
        vt.capacity_liters AS capacityLiters,
        vt.fuel_consumption AS fuelConsumption,
        ft.name AS ft_name, ft.description AS ft_desc
      FROM vehicle_tanks vt
      LEFT JOIN fuel_types ft ON vt.fuel_type_id = ft.id
      ORDER BY vt.tank_number ASC, vt.created_at ASC
    `);

    const tanksByVehicle = new Map();
    for (const tr of tankRows) {
      if (!tanksByVehicle.has(tr.vehicleId)) {
        tanksByVehicle.set(tr.vehicleId, []);
      }
      tanksByVehicle.get(tr.vehicleId).push(mapTankRow(tr));
    }

    return rows.map((row) => {
      const tanks = tanksByVehicle.get(row.id) || [];
      const totalCapacityLiters = tanks.reduce(
        (sum, t) => sum + Number(t.capacityLiters || 0),
        0,
      );
      const primaryTankFuel = tanks[0]?.fuelType || null;
      const legacyFuel = row.ft_id
        ? { id: row.ft_id, name: row.ft_name, description: row.ft_desc }
        : null;

      return {
        id: row.id,
        brandModel: row.brandModel,
        licensePlate: row.licensePlate,
        isDraft: Boolean(row.isDraftRaw),
        createdAt: row.createdAt,
        tanks,
        totalCapacityLiters,
        fuelType: primaryTankFuel || legacyFuel,
      };
    });
  }

  static async getById(id) {
    const [rows] = await db.query(
      `
      SELECT 
        v.id, v.brand_model AS brandModel, v.license_plate AS licensePlate, 
        COALESCE(v.is_draft, 0) AS isDraftRaw,
        v.fuel_type_id AS legacyFuelTypeId, v.created_at AS createdAt,
        ft.id AS ft_id, ft.name AS ft_name, ft.description AS ft_desc
      FROM vehicles v
      LEFT JOIN fuel_types ft ON v.fuel_type_id = ft.id
      WHERE v.id = ?
    `,
      [id],
    );

    if (!rows[0]) return null;
    const row = rows[0];

    const [tankRows] = await db.query(
      `
      SELECT 
        vt.id, vt.vehicle_id AS vehicleId, vt.fuel_type_id AS fuelTypeId,
        vt.tank_number AS tankNumber, vt.name,
        vt.capacity_liters AS capacityLiters,
        vt.fuel_consumption AS fuelConsumption,
        ft.name AS ft_name, ft.description AS ft_desc
      FROM vehicle_tanks vt
      LEFT JOIN fuel_types ft ON vt.fuel_type_id = ft.id
      WHERE vt.vehicle_id = ?
      ORDER BY vt.tank_number ASC, vt.created_at ASC
    `,
      [id],
    );

    const tanks = tankRows.map(mapTankRow);
    const totalCapacityLiters = tanks.reduce(
      (sum, t) => sum + Number(t.capacityLiters || 0),
      0,
    );
    const primaryTankFuel = tanks[0]?.fuelType || null;
    const legacyFuel = row.ft_id
      ? { id: row.ft_id, name: row.ft_name, description: row.ft_desc }
      : null;

    return {
      id: row.id,
      brandModel: row.brandModel,
      licensePlate: row.licensePlate,
      isDraft: Boolean(row.isDraftRaw),
      createdAt: row.createdAt,
      tanks,
      totalCapacityLiters,
      fuelType: primaryTankFuel || legacyFuel,
    };
  }

  static async create(data) {
    const id = randomUUID();
    const isDraft = parseDraftFlag(data);

    const brandModel = isNonEmpty(data.brandModel)
      ? String(data.brandModel).trim()
      : isDraft
        ? "Черновик"
        : null;
    const licensePlate = isNonEmpty(data.licensePlate)
      ? String(data.licensePlate).trim().toUpperCase()
      : isDraft
        ? `DRAFT-${id.slice(0, 8).toUpperCase()}`
        : null;

    if (!isDraft && (!brandModel || !licensePlate)) {
      throw new Error("Марка/модель и госномер обязательны для заполнения");
    }

    const tanks = normalizeTanks(data);
    const mainFuelTypeId = tanks[0]?.fuelTypeId || data.fuelTypeId || null;
    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();

      await conn.query(
        `INSERT INTO vehicles (id, brand_model, license_plate, fuel_type_id, is_draft) 
         VALUES (?, ?, ?, ?, ?)`,
        [id, brandModel, licensePlate, mainFuelTypeId, isDraft ? 1 : 0],
      );

      for (let i = 0; i < tanks.length; i++) {
        const tank = tanks[i];
        await conn.query(
          `INSERT INTO vehicle_tanks (id, vehicle_id, fuel_type_id, tank_number, name, capacity_liters, fuel_consumption) 
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            randomUUID(),
            id,
            tank.fuelTypeId || null,
            tank.tankNumber || i + 1,
            tank.name || `Бак ${i + 1}`,
            tank.capacityLiters,
            tank.fuelConsumption,
          ],
        );
      }

      await conn.commit();
      return this.getById(id);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async update(id, data) {
    const existing = await this.getById(id);
    if (!existing) return null;

    const hasDraftFlag =
      data.isDraft !== undefined || data.is_draft !== undefined;
    // Готовая машина (is_draft = 0) никогда не должна откатываться обратно в черновик при редактировании
    const nextIsDraft = existing.isDraft
      ? hasDraftFlag
        ? parseDraftFlag(data)
        : true
      : false;

    const nextBrandModel = isNonEmpty(data.brandModel)
      ? String(data.brandModel).trim()
      : nextIsDraft
        ? existing.brandModel || "Черновик"
        : existing.brandModel;

    const nextLicensePlate = isNonEmpty(data.licensePlate)
      ? String(data.licensePlate).trim().toUpperCase()
      : nextIsDraft
        ? existing.licensePlate || `DRAFT-${id.slice(0, 8).toUpperCase()}`
        : existing.licensePlate;

    if (
      !nextIsDraft &&
      (!isNonEmpty(nextBrandModel) || !isNonEmpty(nextLicensePlate))
    ) {
      throw new Error("Марка/модель и госномер обязательны для заполнения");
    }

    const hasTanksPayload =
      Array.isArray(data.tanks) || data.fuelTypeId !== undefined;
    const tanks = hasTanksPayload ? normalizeTanks(data) : existing.tanks;
    const mainFuelTypeId =
      tanks[0]?.fuelTypeId ||
      (data.fuelTypeId !== undefined
        ? data.fuelTypeId || null
        : existing.fuelType?.id || null);

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query(
        `UPDATE vehicles
         SET brand_model = ?, license_plate = ?, fuel_type_id = ?, is_draft = ?
         WHERE id = ?`,
        [
          nextBrandModel,
          nextLicensePlate,
          mainFuelTypeId,
          nextIsDraft ? 1 : 0,
          id,
        ],
      );

      if (hasTanksPayload) {
        await syncVehicleTanks(conn, id, existing.tanks || [], tanks);
      }

      await conn.commit();
      return this.getById(id);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async delete(id) {
    const [result] = await db.query("DELETE FROM vehicles WHERE id = ?", [id]);
    return result.affectedRows > 0;
  }
}

module.exports = VehicleModel;
