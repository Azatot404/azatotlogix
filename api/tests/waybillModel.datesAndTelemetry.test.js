const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

function loadWaybillModelWithMockDb(handler) {
  const originalLoad = Module._load;
  const queries = [];

  Module._load = function (request, parent, isMain) {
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

  const modelPath = require.resolve("../src/models/waybill/waybill_model");
  delete require.cache[modelPath];
  const WaybillModel = require(modelPath);
  Module._load = originalLoad;
  return { WaybillModel, queries };
}

test("WaybillModel.create preserves issueDate time in MSK and formats refuel_date as DATE", async () => {
  const { WaybillModel, queries } = loadWaybillModelWithMockDb(async (sql) => {
    if (sql.includes("SELECT waybill_number")) return [[{ waybill_number: "0009" }]];
    if (sql.includes("FROM vehicle_tanks")) return [[]];
    if (sql.includes("FROM waybills w") && sql.includes("WHERE w.id = ?")) {
      return [[{ id: "wb-1", waybill_number: "0010", status: "CREATED" }]];
    }
    return [[]];
  });

  await WaybillModel.create({
    issueDate: "2026-12-10T14:35",
    plannedStartAt: "2026-12-09T21:00:00.000Z", // 2026-12-10 00:00:00 MSK
    plannedEndAt: "2026-12-10T20:00",
    vehicleId: "veh-1",
    employeeId: "emp-1",
    status: "CREATED",
    refuelings: [{ quantity: 40, unit: "LITERS" }],
  });

  const insertWb = queries.find((q) => q.sql.startsWith("INSERT INTO waybills"));
  assert.ok(insertWb);
  assert.equal(insertWb.params[4], "2026-12-10 14:35:00");
  assert.equal(insertWb.params[5], "2026-12-10 00:00:00");
  assert.equal(insertWb.params[6], "2026-12-10 20:00:00");

  const insertRef = queries.find((q) =>
    q.sql.startsWith("INSERT INTO waybill_refuelings"),
  );
  assert.ok(insertRef);
  assert.equal(insertRef.params[2], "2026-12-10");
});

test("WaybillModel.create rejects calendar-overflow and invalid date strings in Russian", async () => {
  const { WaybillModel } = loadWaybillModelWithMockDb(async () => [[]]);

  await assert.rejects(
    () =>
      WaybillModel.create({
        issueDate: "2026-02-31T10:00",
        plannedStartAt: "2026-02-28T08:00",
        plannedEndAt: "2026-02-28T20:00",
        vehicleId: "veh-1",
        employeeId: "emp-1",
      }),
    /Некорректный формат даты и времени выдачи/,
  );

  await assert.rejects(
    () =>
      WaybillModel.create({
        issueDate: "2026-12-10T10:00",
        plannedStartAt: "not-a-date",
        plannedEndAt: "2026-12-10T20:00",
        vehicleId: "veh-1",
        employeeId: "emp-1",
      }),
    /Некорректный формат планового времени выезда/,
  );
});

test("WaybillModel.update protects non-drafts from empty dates and preserves draft fallback", async () => {
  const existingRow = {
    id: "wb-1",
    waybill_number: "DRAFT-1234",
    status: "DRAFT",
    issue_date: new Date("2026-12-10T11:30:00+03:00"),
    planned_start_at: new Date("2026-12-10T08:00:00+03:00"),
    planned_end_at: new Date("2026-12-10T20:00:00+03:00"),
    vehicle_id: "veh-1",
    employee_id: "emp-1",
  };

  const { WaybillModel, queries } = loadWaybillModelWithMockDb(async (sql) => {
    if (sql.includes("FROM waybills w") && sql.includes("WHERE w.id = ?")) {
      return [[existingRow]];
    }
    return [[]];
  });

  await WaybillModel.update("wb-1", {
    issueDate: "",
    plannedStartAt: "",
    status: "DRAFT",
  });

  const updateQ = queries.find((q) => q.sql.startsWith("UPDATE waybills SET"));
  assert.ok(updateQ);
  assert.equal(updateQ.params[0], "2026-12-10 11:30:00");
  assert.equal(updateQ.params[1], "2026-12-10 08:00:00");

  existingRow.status = "CREATED";
  await assert.rejects(
    () => WaybillModel.update("wb-1", { issueDate: "" }),
    /Дата выдачи не может быть пустой/,
  );
  await assert.rejects(
    () => WaybillModel.update("wb-1", { plannedStartAt: "" }),
    /Плановое время выезда не может быть пустым/,
  );
});

test("WaybillModel.update preserves ER_DUP_ENTRY code and statusCode 409", async () => {
  const { WaybillModel } = loadWaybillModelWithMockDb(async (sql) => {
    if (sql.includes("FROM waybills w") && sql.includes("WHERE w.id = ?")) {
      return [[{
        id: "wb-1",
        waybill_number: "0001",
        status: "CREATED",
        issue_date: new Date("2026-12-10T10:00:00+03:00"),
        planned_start_at: new Date("2026-12-10T08:00:00+03:00"),
        planned_end_at: new Date("2026-12-10T20:00:00+03:00"),
        vehicle_id: "veh-1",
        employee_id: "emp-1",
      }]];
    }
    if (sql.startsWith("UPDATE waybills SET")) {
      const dup = new Error("Duplicate entry 'ACC-1' for key 'uq_waybills_accounting_number'");
      dup.code = "ER_DUP_ENTRY";
      dup.sqlMessage = dup.message;
      throw dup;
    }
    return [[]];
  });

  await assert.rejects(
    () => WaybillModel.update("wb-1", { accountingNumber: "ACC-1" }),
    (err) => {
      assert.equal(err.code, "ER_DUP_ENTRY");
      assert.equal(err.statusCode, 409);
      assert.match(err.message, /учётным номером/);
      return true;
    },
  );
});

test("WaybillModel.getPreviousTelemetry searches by start date, excludes DRAFT/CANCELLED, and handles tie-breaking", async () => {
  const { WaybillModel, queries } = loadWaybillModelWithMockDb(async (sql) => {
    if (sql.includes("SELECT created_at AS createdAt")) {
      return [[{ createdAt: new Date("2026-12-10T10:00:00+03:00"), waybillNumber: "0012" }]];
    }
    if (sql.includes("FROM waybills w") && sql.includes("WHERE w.vehicle_id = ?")) {
      return [[{
        id: "wb-prev",
        waybillNumber: "0010",
        issueDate: new Date("2026-12-08T15:00:00+03:00"),
        plannedStartAt: new Date("2026-12-09T08:00:00+03:00"),
        plannedEndAt: new Date("2026-12-09T20:00:00+03:00"),
        actualStartAt: null,
        actualEndAt: null,
        startOdometer: 1000,
        endOdometer: null,
        fuelStart: 180,
        fuelEnd: null,
        status: "CREATED",
      }]];
    }
    if (sql.includes("FROM waybill_tank_telemetries wtt")) {
      return [[{
        id: "wtt-1",
        waybillId: "wb-prev",
        tankId: "tank-1",
        fuelStart: 180,
        fuelEnd: null,
        tankNumber: 1,
        tankName: "Бак 1",
        capacityLiters: 400,
        fuelConsumption: 30,
        fuelTypeId: "ft-1",
        fuelTypeName: "ДТ",
        fuelTypeDescription: null,
      }]];
    }
    return [[]];
  });

  const result = await WaybillModel.getPreviousTelemetry({
    vehicleId: "veh-1",
    referenceDate: "2026-12-10T08:00",
    excludeWaybillId: "wb-curr",
  });

  const selectQ = queries.find((q) => q.sql.includes("WHERE w.vehicle_id = ?"));
  assert.ok(selectQ.sql.includes("NOT IN ('DRAFT', 'CANCELLED')"));
  assert.ok(
    selectQ.sql.includes(
      "COALESCE(w.actual_start_at, w.planned_start_at, w.issue_date) < ?",
    ),
  );
  assert.ok(selectQ.sql.includes("w.created_at < ?"));
  assert.equal(result.sourceWaybillNumber, "0010");
  assert.equal(result.startOdometer, 1000);
  assert.equal(result.fuelStart, 180);
  assert.deepEqual(result.tanks, [
    { tankId: "tank-1", fuelStart: 180, fuelEnd: null },
  ]);
});

test("WaybillModel.create rejects non-draft when second vehicle tank fuelStart is missing", async () => {
  const { WaybillModel } = loadWaybillModelWithMockDb(async (sql) => {
    if (sql.includes("FROM vehicle_tanks")) {
      return [[
        { id: "t1", name: "Бак 1", tankNumber: 1 },
        { id: "t2", name: "Бак 2", tankNumber: 2 },
      ]];
    }
    return [[]];
  });

  await assert.rejects(
    () =>
      WaybillModel.create({
        status: "CREATED",
        issueDate: "2026-12-11T08:00:00",
        vehicleId: "veh-1",
        employeeId: "emp-1",
        plannedStartAt: "2026-12-11T08:00:00",
        plannedEndAt: "2026-12-11T18:00:00",
        tankTelemetries: [{ tankId: "t1", fuelStart: 713 }],
      }),
    (err) => err.code === "TANK_TELEMETRY_REQUIRED" && /Бак 2/.test(err.message),
  );
});

test("WaybillModel.update preserves existing fuelEnd when editing CLOSED waybill without fuelEnd", async () => {
  const queries = [];
  const { WaybillModel } = loadWaybillModelWithMockDb(async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes("FROM vehicle_tanks")) {
      return [[
        { id: "t1", name: "Бак 1", tankNumber: 1 },
        { id: "t2", name: "Бак 2", tankNumber: 2 },
      ]];
    }
    return [[]];
  });

  WaybillModel.getById = async () => ({
    id: "wb-closed",
    waybillNumber: "0077",
    status: "CLOSED",
    issueDate: "2026-12-05T07:53:00.000Z",
    plannedStartAt: "2026-12-05T08:00:00.000Z",
    plannedEndAt: "2026-12-11T17:00:00.000Z",
    vehicle: { id: "veh-1" },
    driver: { id: "emp-1" },
    telemetry: {
      tanks: [
        { tankId: "t1", fuelStart: 700, fuelEnd: 500 },
        { tankId: "t2", fuelStart: 13, fuelEnd: 10 },
      ],
    },
  });

  await WaybillModel.update("wb-closed", {
    status: "CLOSED",
    tankTelemetries: [
      { tankId: "t1", fuelStart: 700 },
      { tankId: "t2", fuelStart: 13 },
    ],
  });

  const tankInserts = queries.filter((q) =>
    q.sql.includes("INSERT INTO waybill_tank_telemetries"),
  );
  assert.equal(tankInserts.length, 2);
  assert.equal(tankInserts[0].params[4], 500);
  assert.equal(tankInserts[1].params[4], 10);
});

test("WaybillModel.update rejects closing CREATED waybill when tank fuelEnd is missing", async () => {
  const { WaybillModel } = loadWaybillModelWithMockDb(async (sql) => {
    if (sql.includes("FROM vehicle_tanks")) {
      return [[
        { id: "t1", name: "Бак 1", tankNumber: 1 },
        { id: "t2", name: "Бак 2", tankNumber: 2 },
      ]];
    }
    return [[]];
  });

  WaybillModel.getById = async () => ({
    id: "wb-created",
    waybillNumber: "0078",
    status: "CREATED",
    issueDate: "2026-12-05T07:53:00.000Z",
    plannedStartAt: "2026-12-05T08:00:00.000Z",
    plannedEndAt: "2026-12-11T17:00:00.000Z",
    vehicle: { id: "veh-1" },
    driver: { id: "emp-1" },
    telemetry: { tanks: [] },
  });

  await assert.rejects(
    () =>
      WaybillModel.update("wb-created", {
        status: "CLOSED",
        tankTelemetries: [
          { tankId: "t1", fuelStart: 700, fuelEnd: 500 },
          { tankId: "t2", fuelStart: 13 },
        ],
      }),
    (err) => err.code === "TANK_TELEMETRY_REQUIRED" && /Бак 2/.test(err.message),
  );
});

test("WaybillModel.getPaginated applies DB-wide search, LIMIT/OFFSET, and returns stats", async () => {
  const queries = [];
  const { WaybillModel } = loadWaybillModelWithMockDb(async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes("SELECT COUNT(*) AS total") && !sql.includes("AS active")) {
      return [[{ total: 42 }]];
    }
    if (sql.includes("AS active")) {
      return [[{ total: 50, active: 12, closed: 38 }]];
    }
    if (sql.includes("LIMIT ? OFFSET ?")) {
      return [[
        {
          id: "wb-1",
          waybill_number: "0042",
          status: "CREATED",
          issue_date: "2026-12-15T08:00:00.000Z",
          vehicle_id: "veh-1",
          driver_license_id: null,
        },
      ]];
    }
    return [[]];
  });

  const res = await WaybillModel.getPaginated({
    page: 2,
    limit: 25,
    status: "ACTIVE",
    search: "SCANIA",
    includeDrafts: true,
    sortDir: "asc",
  });

  assert.equal(res.total, 42);
  assert.equal(res.page, 2);
  assert.equal(res.limit, 25);
  assert.equal(res.totalPages, 2);
  assert.deepEqual(res.stats, { total: 50, active: 12, closed: 38 });
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].waybillNumber, "0042");

  const dataQ = queries.find((q) => q.sql.includes("LIMIT ? OFFSET ?"));
  assert.ok(dataQ.sql.includes("w.status IN ('DRAFT', 'CREATED', 'IN_PROGRESS')"));
  assert.ok(dataQ.sql.includes("v.brand_model LIKE ?"));
  assert.ok(dataQ.sql.includes("ASC"));
  assert.equal(dataQ.params[dataQ.params.length - 2], 25);
  assert.equal(dataQ.params[dataQ.params.length - 1], 25);
});

test("WaybillModel.getFleetStats returns summary, per-vehicle breakdown, and chronological monthly trend", async () => {
  const { WaybillModel } = loadWaybillModelWithMockDb(async (sql) => {
    if (sql.includes("AS totalWaybills")) {
      return [[{
        totalWaybills: 6,
        closedWaybills: 5,
        activeWaybills: 1,
        draftWaybills: 0,
        totalDistanceKm: 3000,
        totalFuelGiven: 825,
        totalFuelConsumed: 1030,
        activeVehiclesCount: 2,
      }]];
    }
    if (sql.includes("FROM vehicles v")) {
      return [[
        {
          vehicleId: "v-1",
          brandModel: "TEST-SCANIA-E2E",
          licensePlate: "Т999ТТ198",
          waybillsCount: 4,
          closedCount: 4,
          activeCount: 0,
          distanceKm: 2000,
          fuelGiven: 465,
          fuelConsumed: 690,
        },
      ]];
    }
    if (sql.includes("FROM employees e")) {
      return [[
        {
          driverId: "d-1",
          fullName: "Сидоров Алексей Петрович",
          tabNumber: "00ЗК-00010",
          waybillsCount: 4,
          closedCount: 4,
          activeCount: 0,
          distanceKm: 2000,
          fuelGiven: 465,
          fuelConsumed: 690,
        },
      ]];
    }
    if (sql.includes("GROUP BY DATE_FORMAT")) {
      return [[
        { month: "2027-01", waybillsCount: 2, closedCount: 2, distanceKm: 1000, fuelGiven: 360, fuelConsumed: 340 },
        { month: "2026-12", waybillsCount: 4, closedCount: 3, distanceKm: 2000, fuelGiven: 465, fuelConsumed: 690 },
      ]];
    }
    return [[]];
  });

  const stats = await WaybillModel.getFleetStats({ month: "2026-12" });
  assert.equal(stats.month, "2026-12");
  assert.equal(stats.summary.totalDistanceKm, 3000);
  assert.equal(stats.byVehicle[0].avgConsumptionPer100, 34.5);
  assert.equal(stats.byDriver[0].fullName, "Сидоров Алексей Петрович");
  assert.equal(stats.byDriver[0].avgConsumptionPer100, 34.5);
  assert.equal(stats.byMonth[0].month, "2026-12");
  assert.equal(stats.byMonth[1].month, "2027-01");
});
