import test from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import { AppDiagnosticError } from "../app/waybills/components/waybillErrorUtils";

function loadWaybillsApiWithMockFetch(
  apiFetchImpl: (path: string, init?: RequestInit) => Promise<Response>,
) {
  type ModuleWithLoad = {
    _load: (request: string, ...rest: unknown[]) => unknown;
  };
  const modLoader = Module as unknown as ModuleWithLoad;
  const originalLoad = modLoader._load;
  modLoader._load = function (
    request: string,
    ...rest: unknown[]
  ) {
    if (request === "@/services/authApi" || request.endsWith("/services/authApi")) {
      return {
        API_BASE_URL: "http://localhost:5001/api",
        apiFetch: apiFetchImpl,
      };
    }
    return originalLoad.call(this, request, ...rest);
  };

  const resolved = require.resolve("../app/waybills/waybillsApi");
  delete require.cache[resolved];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const api = require(resolved) as typeof import("../app/waybills/waybillsApi");
  modLoader._load = originalLoad;
  return api;
}

test("waybillsApi throws AppDiagnosticError with backend & frontend diagnostics on HTTP error", async () => {
  const api = loadWaybillsApiWithMockFetch(async () =>
    new Response(
      JSON.stringify({
        error: "Для проведённого путевого листа обязательно заполнить дату выдачи",
        code: "REQUIRED_FIELDS_MISSING",
        details: {
          where: "waybill_routes.js -> POST /api/waybills",
          endpoint: "POST /api/waybills",
          status: 400,
        },
      }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    ),
  );

  await assert.rejects(
    () =>
      api.createWaybill({
        issueDate: "2026-12-10T10:00",
        status: "CREATED",
      }),
    (err: unknown) => {
      assert.ok(err instanceof AppDiagnosticError);
      assert.equal(err.code, "REQUIRED_FIELDS_MISSING");
      assert.equal(err.where, "waybill_routes.js -> POST /api/waybills");
      assert.equal(err.frontendWhere, "waybillsApi.ts -> createWaybill");
      return true;
    },
  );
});

test("waybillsApi translates network failure into Russian AppDiagnosticError", async () => {
  const api = loadWaybillsApiWithMockFetch(async () => {
    throw new TypeError("Failed to fetch");
  });

  await assert.rejects(
    () => api.fetchPreviousWaybillTelemetry({ vehicleId: "veh-1" }),
    (err: unknown) => {
      assert.ok(err instanceof AppDiagnosticError);
      assert.match(err.message, /Не удалось связаться с сервером/);
      assert.equal(err.code, "NETWORK_ERROR");
      assert.equal(
        err.frontendWhere,
        "waybillsApi.ts -> fetchPreviousWaybillTelemetry",
      );
      return true;
    },
  );
});

test("fetchWaybillHistory and fetchWaybillAuditLogs call expected endpoints", async () => {
  const paths: string[] = [];
  const api = loadWaybillsApiWithMockFetch(async (path) => {
    paths.push(path);
    return new Response(
      JSON.stringify({
        logs: [
          {
            id: "log-1",
            waybillId: "wb-1",
            waybillNumber: "101",
            actorUserId: "u-1",
            actorEmail: "admin@test.ru",
            actorName: "Админ",
            action: "UPDATE",
            summary: "Изменены поля: Статус",
            changes: [
              { field: "status", label: "Статус", before: "Черновик", after: "Закрыт" },
            ],
            ipAddress: "127.0.0.1",
            createdAt: "2026-12-11T06:55:00.000Z",
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });

  const one = await api.fetchWaybillHistory("wb-1");
  assert.equal(one.length, 1);
  assert.equal(paths[0], "/waybills/wb-1/history");

  const all = await api.fetchWaybillAuditLogs({
    actorUserId: "u-1",
    action: "UPDATE",
    search: "101",
    limit: 50,
  });
  assert.equal(all.length, 1);
  assert.equal(
    paths[1],
    "/waybills/audit-logs?actorUserId=u-1&action=UPDATE&search=101&limit=50",
  );
});

test("restoreWaybillFromAuditLog sends POST to restore endpoint", async () => {
  let calledPath = "";
  let calledMethod = "";
  const api = loadWaybillsApiWithMockFetch(async (path, init) => {
    calledPath = path;
    calledMethod = String(init?.method || "");
    return new Response(
      JSON.stringify({ waybill: { id: "wb-2", waybillNumber: "0002" } }),
      { status: 201, headers: { "Content-Type": "application/json" } },
    );
  });

  const restored = await api.restoreWaybillFromAuditLog("log-del-1");
  assert.equal(calledMethod, "POST");
  assert.equal(calledPath, "/waybills/audit-logs/log-del-1/restore");
  assert.equal(restored.id, "wb-2");
});
