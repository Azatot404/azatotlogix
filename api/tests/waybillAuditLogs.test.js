const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const { invokeExpress } = require("./expressTestHelper");

function loadWaybillAuditModel(handler) {
  const originalLoad = Module._load;
  const queries = [];
  Module._load = function (request) {
    if (request === "../../config/db" || request.endsWith("/config/db")) {
      return {
        query: async (sql, params = []) => {
          const cleanSql = String(sql).trim();
          queries.push({ sql: cleanSql, params });
          return handler(cleanSql, params);
        },
      };
    }
    return originalLoad.apply(this, arguments);
  };
  const resolved = require.resolve(
    "../src/models/waybill/waybill_audit_log_model",
  );
  delete require.cache[resolved];
  const model = require(resolved);
  Module._load = originalLoad;
  return { model, queries };
}

test("buildWaybillDiff returns only changed fields with Russian labels", () => {
  const { model } = loadWaybillAuditModel(async () => [[]]);

  const diff = model.buildWaybillDiff(
    {
      status: "CREATED",
      waybillNumber: "100",
      telemetry: { startOdometer: 1000, endOdometer: null, fuelStart: 50 },
      refuelings: [],
    },
    {
      status: "CLOSED",
      waybillNumber: "100",
      telemetry: { startOdometer: 1000, endOdometer: 1250, fuelStart: 50 },
      refuelings: [{ quantity: 40, unit: "L" }],
    },
  );

  const byField = new Map(diff.map((d) => [d.field, d]));
  assert.equal(byField.has("waybillNumber"), false);
  assert.equal(byField.get("status").before, "Создан / Проведён");
  assert.equal(byField.get("status").after, "Закрыт");
  assert.equal(byField.get("endOdometer").after, "1250");
  assert.equal(byField.get("refuelings").before, "нет");
  assert.match(byField.get("refuelings").after, /40 л/);
});

test("recordWaybillAuditEvent and listWaybillAuditLogs persist and parse JSON changes", async () => {
  const { model, queries } = loadWaybillAuditModel(async (sql) => {
    if (sql.startsWith("SELECT")) {
      return [[
        {
          id: "log-1",
          waybillId: "wb-1",
          waybillNumber: "100",
          actorUserId: "u-1",
          actorEmail: "admin@test.ru",
          actorName: "Админ",
          action: "UPDATE",
          summary: "Изменены поля: Статус",
          changesJson: JSON.stringify([
            { field: "status", label: "Статус", before: "Черновик", after: "Закрыт" },
          ]),
          ipAddress: "127.0.0.1",
          createdAt: "2026-12-11T06:50:00.000Z",
        },
      ]];
    }
    return [{ affectedRows: 1 }];
  });

  await model.recordWaybillAuditEvent({
    waybillId: "wb-1",
    waybillNumber: "100",
    actorUser: { userId: "u-1", email: "admin@test.ru", name: "Админ" },
    action: "UPDATE",
    summary: "Изменены поля: Статус",
    changes: [{ field: "status", label: "Статус", before: "Черновик", after: "Закрыт" }],
    ipAddress: "127.0.0.1",
  });

  assert.match(queries[0].sql, /INSERT INTO waybill_audit_logs/);
  assert.equal(queries[0].params[6], "UPDATE");

  const list = await model.listWaybillAuditLogs({ waybillId: "wb-1" });
  assert.equal(list.length, 1);
  assert.equal(list[0].changes[0].label, "Статус");
});

test("GET /api/waybills/audit-logs and GET /api/waybills/:id/history return audit logs", async () => {
  const originalLoad = Module._load;
  Module._load = function (request) {
    if (request.endsWith("authMiddleware")) {
      return {
        requireAuth: (req, _res, next) => {
          req.user = { userId: "u-1", role: "admin" };
          next();
        },
        requireRole: () => (_req, _res, next) => next(),
      };
    }
    if (request.endsWith("waybill_audit_log_model")) {
      return {
        buildWaybillDiff: () => [],
        recordWaybillAuditEvent: async () => {},
        listWaybillAuditLogs: async ({ waybillId }) => [
          { id: "l-1", waybillId: waybillId || "wb-9", action: "CREATE", changes: [] },
        ],
      };
    }
    return originalLoad.apply(this, arguments);
  };

  const resolved = require.resolve("../src/routes/waybill/routes/waybill_routes");
  delete require.cache[resolved];
  const waybillRouter = require(resolved);
  Module._load = originalLoad;

  const rAll = await invokeExpress(waybillRouter, "/api/waybills", {
    method: "GET",
    url: "/api/waybills/audit-logs?action=CREATE",
  });
  assert.equal(rAll.status, 200);
  assert.equal(rAll.body.logs.length, 1);

  const rOne = await invokeExpress(waybillRouter, "/api/waybills", {
    method: "GET",
    url: "/api/waybills/wb-77/history",
  });
  assert.equal(rOne.status, 200);
  assert.equal(rOne.body.logs[0].waybillId, "wb-77");
});

test("listWaybillAuditLogs supports search filter and computes canRestore", async () => {
  const { model, queries } = loadWaybillAuditModel(async () => [[
    {
      id: "log-del",
      waybillId: null,
      waybillNumber: "0002",
      action: "DELETE",
      summary: "Удалён",
      changesJson: "[]",
      snapshotJson: JSON.stringify({ id: "wb-2", waybillNumber: "0002" }),
      createdAt: new Date(),
    },
    {
      id: "log-upd",
      waybillId: "wb-2",
      waybillNumber: "0002",
      action: "UPDATE",
      summary: "Изменён",
      changesJson: "[]",
      snapshotJson: null,
      createdAt: new Date(),
    },
  ]]);

  const list = await model.listWaybillAuditLogs({ search: "0002" });
  assert.match(queries[0].sql, /LIKE \?/);
  assert.equal(list[0].canRestore, true);
  assert.equal(list[1].canRestore, false);
});

test("restoreWaybillFromAuditLog rejects conflicts (409) and restores when clean", async () => {
  const originalLoad = Module._load;
  let createCalledWith = null;
  let waybillNumberExists = true;
  const queries = [];

  Module._load = function (request) {
    if (request === "../../config/db" || request.endsWith("/config/db")) {
      return {
        query: async (sql, params = []) => {
          const cleanSql = String(sql).trim();
          queries.push({ sql: cleanSql, params });
          if (cleanSql.includes("FROM waybill_audit_logs")) {
            return [[
              {
                id: "log-del",
                waybillId: null,
                waybillNumber: "0002",
                action: "DELETE",
                snapshotJson: JSON.stringify({
                  id: "wb-2",
                  waybillNumber: "0002",
                  status: "CLOSED",
                  issueDate: "2026-12-10T10:00:00.000Z",
                  vehicle: { id: "veh-1", brandModel: "SCANIA" },
                  driver: { id: "emp-1", fullName: "Иванов И.И." },
                  plannedStartAt: "2026-12-10T10:00:00.000Z",
                  plannedEndAt: "2026-12-10T18:00:00.000Z",
                }),
              },
            ]];
          }
          if (cleanSql.includes("FROM waybills WHERE id = ?")) return [[]];
          if (cleanSql.includes("FROM waybills WHERE waybill_number = ?")) {
            return waybillNumberExists ? [[{ id: "other-wb" }]] : [[]];
          }
          if (cleanSql.includes("FROM vehicles WHERE id = ?")) return [[{ id: "veh-1" }]];
          if (cleanSql.includes("FROM employees WHERE id = ?")) return [[{ id: "emp-1" }]];
          return [[]];
        },
      };
    }
    if (request === "./waybill_model" || request.endsWith("/waybill_model")) {
      return {
        create: async (payload) => {
          createCalledWith = payload;
          return {
            id: payload._restoreId,
            waybillNumber: payload._restoreWaybillNumber,
            status: payload.status,
          };
        },
      };
    }
    return originalLoad.apply(this, arguments);
  };

  const resolved = require.resolve("../src/models/waybill/waybill_audit_log_model");
  delete require.cache[resolved];
  const model = require(resolved);
  Module._load = originalLoad;

  // 1. Конфликт по номеру -> 409
  await assert.rejects(
    () => model.restoreWaybillFromAuditLog("log-del", { userId: "admin-1" }),
    (err) => err.statusCode === 409 && /уже занят/.test(err.message),
  );

  // 2. Без конфликтов -> восстанавливает с исходным id и номером
  waybillNumberExists = false;
  const restored = await model.restoreWaybillFromAuditLog(
    "log-del",
    { userId: "admin-1", name: "Админ", email: "admin@test.ru" },
    "127.0.0.1",
  );
  assert.equal(restored.id, "wb-2");
  assert.equal(restored.waybillNumber, "0002");
  assert.equal(createCalledWith._restoreId, "wb-2");
  assert.equal(createCalledWith._restoreWaybillNumber, "0002");
  assert.equal(createCalledWith.vehicleId, "veh-1");
  assert.equal(createCalledWith.employeeId, "emp-1");
  assert.ok(queries.some((q) => q.sql.startsWith("UPDATE waybill_audit_logs SET waybill_id = ?")));
  assert.ok(queries.some((q) => q.sql.includes("INSERT INTO waybill_audit_logs") && q.params[6] === "RESTORE"));
});
