const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const { invokeExpress } = require("./expressTestHelper");

function loadVehicleModel(handler) {
  const originalLoad = Module._load;
  const queries = [];
  Module._load = function (request) {
    if (request === "../../config/db" || request.endsWith("/config/db")) {
      const runQuery = async (sql, params = []) => {
        const cleanSql = String(sql).trim();
        queries.push({ sql: cleanSql, params });
        return handler(cleanSql, params);
      };
      return {
        query: runQuery,
        getConnection: async () => ({
          beginTransaction: async () => {},
          query: runQuery,
          commit: async () => {},
          rollback: async () => {},
          release: () => {},
        }),
      };
    }
    return originalLoad.apply(this, arguments);
  };
  const resolved = require.resolve("../src/models/dictionary/vehicle_model");
  delete require.cache[resolved];
  const VehicleModel = require(resolved);
  Module._load = originalLoad;
  return { VehicleModel, queries };
}

test("VehicleModel.update never demotes a ready vehicle (is_draft=0) back to draft (is_draft=1)", async () => {
  let currentIsDraft = 0;
  const { VehicleModel, queries } = loadVehicleModel(async (sql) => {
    if (sql.includes("FROM vehicles v") && sql.includes("WHERE v.id = ?")) {
      return [[{
        id: "veh-1",
        brandModel: "DAYUN",
        licensePlate: "А111АА198",
        isDraftRaw: currentIsDraft,
        legacyFuelTypeId: null,
        createdAt: new Date(),
      }]];
    }
    if (sql.includes("FROM vehicle_tanks vt")) return [[]];
    return [[]];
  });

  // Ready vehicle stays is_draft = 0 even when isDraft: true is passed
  await VehicleModel.update("veh-1", {
    brandModel: "DAYUN UPDATED",
    licensePlate: "А111АА198",
    isDraft: true,
    tanks: [],
  });
  const updReady = queries.find((q) => q.sql.startsWith("UPDATE vehicles"));
  assert.equal(updReady.params[3], 0);

  // Existing draft CAN stay draft or be promoted to ready (is_draft = 0)
  currentIsDraft = 1;
  queries.length = 0;
  await VehicleModel.update("veh-1", {
    brandModel: "Черновик",
    licensePlate: "DRAFT-1234",
    isDraft: true,
    tanks: [],
  });
  assert.equal(queries.find((q) => q.sql.startsWith("UPDATE vehicles")).params[3], 1);

  queries.length = 0;
  await VehicleModel.update("veh-1", {
    brandModel: "DAYUN",
    licensePlate: "А111АА198",
    isDraft: false,
    tanks: [],
  });
  assert.equal(queries.find((q) => q.sql.startsWith("UPDATE vehicles")).params[3], 0);
});

test("VehicleModel.create validates required fields in Russian for non-drafts", async () => {
  const { VehicleModel } = loadVehicleModel(async () => [[]]);
  await assert.rejects(
    () => VehicleModel.create({ brandModel: "", licensePlate: "", isDraft: false }),
    /Марка\/модель и госномер обязательны/,
  );
});

test("vehicle_routes returns Russian validation and 404 errors", async () => {
  const originalLoad = Module._load;
  Module._load = function (request) {
    if (request.endsWith("vehicle_model")) {
      return {
        getAll: async () => [],
        create: async () => ({ id: "v1" }),
        update: async () => null,
        delete: async () => false,
      };
    }
    return originalLoad.apply(this, arguments);
  };
  const resolved = require.resolve("../src/routes/dictionary/routes/vehicle_routes");
  delete require.cache[resolved];
  const vehicleRouter = require(resolved);
  Module._load = originalLoad;

  const rPost = await invokeExpress(vehicleRouter, "/api/dictionary/vehicles", {
    method: "POST",
    url: "/api/dictionary/vehicles",
    body: { isDraft: false },
  });
  assert.equal(rPost.status, 400);
  assert.match(rPost.body.error, /Марка\/модель и госномер/);

  const rPut = await invokeExpress(vehicleRouter, "/api/dictionary/vehicles", {
    method: "PUT",
    url: "/api/dictionary/vehicles/missing",
    body: { brandModel: "X", licensePlate: "Y", isDraft: false },
  });
  assert.equal(rPut.status, 404);
  assert.match(rPut.body.error, /Транспортное средство не найдено/);
});

test("VehicleModel.update preserves kept tank IDs and deletes refuelings + recalculates fuel_given for removed tanks", async () => {
  const { VehicleModel, queries } = loadVehicleModel(async (sql) => {
    if (sql.includes("FROM vehicles v") && sql.includes("WHERE v.id = ?")) {
      return [[{
        id: "veh-1",
        brandModel: "SCANIA",
        licensePlate: "М123ТУ198",
        isDraftRaw: 0,
        legacyFuelTypeId: "ft-lng",
        createdAt: new Date(),
      }]];
    }
    if (sql.includes("FROM vehicle_tanks vt")) {
      return [[
        {
          id: "tank-1",
          vehicle_id: "veh-1",
          tankNumber: 1,
          name: "Бак 1",
          capacityLiters: 400,
          fuelConsumption: 33,
          fuelTypeId: "ft-lng",
          ft_name: "СПГ",
          ft_desc: null,
        },
        {
          id: "tank-2",
          vehicle_id: "veh-1",
          tankNumber: 2,
          name: "Бак 2",
          capacityLiters: 300,
          fuelConsumption: 30,
          fuelTypeId: "ft-dt",
          ft_name: "ДТ",
          ft_desc: null,
        },
      ]];
    }
    if (sql.includes("SELECT DISTINCT waybill_id AS waybillId")) {
      return [[{ waybillId: "wb-10" }, { waybillId: "wb-11" }]];
    }
    return [[]];
  });

  // 1) Удаляем tank-2, обновляем tank-1 и добавляем новый бак
  await VehicleModel.update("veh-1", {
    brandModel: "SCANIA",
    licensePlate: "М123ТУ198",
    tanks: [
      { id: "tank-1", name: "Бак 1 обновлён", capacityLiters: 450, fuelTypeId: "ft-lng", fuelConsumption: 34 },
      { name: "Бак 3 новый", capacityLiters: 200, fuelTypeId: "ft-dt", fuelConsumption: 28 },
    ],
  });

  // Заправки удалены только по удалённому баку tank-2
  const delRef = queries.find((q) => q.sql.startsWith("DELETE FROM waybill_refuelings"));
  assert.ok(delRef, "expected DELETE FROM waybill_refuelings");
  assert.deepEqual(delRef.params, ["tank-2"]);

  // Удалён только tank-2, а не все баки машины
  const delTank = queries.find((q) => q.sql.startsWith("DELETE FROM vehicle_tanks"));
  assert.ok(delTank, "expected DELETE FROM vehicle_tanks");
  assert.deepEqual(delTank.params, ["veh-1", "tank-2"]);

  // Пересчитан fuel_given у затронутых путевых листов
  const recalcQueries = queries.filter((q) => q.sql.startsWith("UPDATE waybills"));
  assert.equal(recalcQueries.length, 2);
  assert.deepEqual(recalcQueries.map((q) => q.params[0]), ["wb-10", "wb-11"]);

  // tank-1 обновлён на месте с сохранением своего id
  const updTank = queries.find(
    (q) => q.sql.startsWith("UPDATE vehicle_tanks") && q.sql.includes("WHERE id = ? AND vehicle_id = ?"),
  );
  assert.ok(updTank, "expected in-place UPDATE vehicle_tanks for tank-1");
  assert.equal(updTank.params[5], "tank-1");

  // Новый бак добавлен через INSERT
  const insTank = queries.find((q) => q.sql.startsWith("INSERT INTO vehicle_tanks"));
  assert.ok(insTank, "expected INSERT INTO vehicle_tanks for new tank");
  assert.equal(insTank.params[4], "Бак 3 новый");
});
