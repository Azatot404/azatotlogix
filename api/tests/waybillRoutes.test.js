const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const { invokeExpress } = require("./expressTestHelper");

function loadWithMocks(targetPath, stubs) {
  const originalLoad = Module._load;
  Module._load = function (request) {
    for (const [key, val] of Object.entries(stubs)) {
      if (request === key || request.endsWith(key)) {
        return val;
      }
    }
    return originalLoad.apply(this, arguments);
  };
  const resolved = require.resolve(targetPath);
  delete require.cache[resolved];
  const mod = require(resolved);
  Module._load = originalLoad;
  return mod;
}

test("waybill_routes returns Russian errors with code and details.where", async () => {
  const waybillModelStub = {
    getById: async (id) =>
      id === "draft-1" ? { id: "draft-1", status: "DRAFT" } : null,
    getPreviousTelemetry: async () => null,
    create: async (data) => ({ id: "new-1", waybillNumber: "0001", ...data }),
    update: async () => null,
    delete: async () => false,
  };

  const router = loadWithMocks("../src/routes/waybill/routes/waybill_routes", {
    "../../../middleware/authMiddleware": {
      requireAuth: (req, _res, next) => {
        req.user = { userId: "u-1", role: "admin" };
        next();
      },
      requireRole: () => (_req, _res, next) => next(),
    },
    "../../../models/waybill/waybill_model": waybillModelStub,
    "../../../services/waybillExcelService": {
      generateWaybillExcelBuffer: async () => Buffer.from(""),
    },
    "../../../services/waybillPdfService": {
      generateWaybillPdfBuffer: async () => Buffer.from(""),
    },
  });

  // 1. POST missing required fields for non-draft
  const resPost = await invokeExpress(router, "/api/waybills", {
    method: "POST",
    url: "/api/waybills",
    body: { status: "CREATED" },
  });
  assert.equal(resPost.status, 400);
  assert.equal(resPost.body.code, "REQUIRED_FIELDS_MISSING");
  assert.match(resPost.body.error, /обязательно заполнить/);
  assert.match(resPost.body.details.where, /POST \/api\/waybills/);

  // 2. GET previous-telemetry without vehicleId
  const resPrev = await invokeExpress(router, "/api/waybills", {
    method: "GET",
    url: "/api/waybills/previous-telemetry",
  });
  assert.equal(resPrev.status, 400);
  assert.equal(resPrev.body.code, "MISSING_VEHICLE_ID");
  assert.match(resPrev.body.error, /Не выбран автомобиль/);

  // 3. GET export with invalid format
  const resFmt = await invokeExpress(router, "/api/waybills", {
    method: "GET",
    url: "/api/waybills/123/export?format=doc",
  });
  assert.equal(resFmt.status, 400);
  assert.equal(resFmt.body.code, "INVALID_EXPORT_FORMAT");
  assert.match(resFmt.body.error, /Неподдерживаемый формат/);

  // 4. GET export on DRAFT
  const resDraftExp = await invokeExpress(router, "/api/waybills", {
    method: "GET",
    url: "/api/waybills/draft-1/export?format=xlsx",
  });
  assert.equal(resDraftExp.status, 400);
  assert.equal(resDraftExp.body.code, "DRAFT_EXPORT_FORBIDDEN");
  assert.match(resDraftExp.body.error, /черновик/i);

  // 5. PUT empty issueDate on non-draft
  const resPut = await invokeExpress(router, "/api/waybills", {
    method: "PUT",
    url: "/api/waybills/123",
    body: { status: "CREATED", issueDate: "" },
  });
  assert.equal(resPut.status, 400);
  assert.equal(resPut.body.code, "EMPTY_ISSUE_DATE");
  assert.match(resPut.body.error, /Дата выдачи не может быть пустой/);
});

test("waybill_monthly_register_routes validates params in Russian with diagnostics", async () => {
  const router = loadWithMocks(
    "../src/routes/waybill/routes/waybill_monthly_register_routes",
    {
      "../../../middleware/authMiddleware": {
        requireAuth: (_req, _res, next) => next(),
      },
      "../../../models/waybill/waybill_monthly_register_model": {
        buildMonthlyRegister: async () => ({ rows: [] }),
      },
      "../../../services/monthlyRegisterExcelService": {
        generateBuffer: async () => ({ buffer: Buffer.from(""), fileName: "r.xlsx" }),
      },
    },
  );

  const r1 = await invokeExpress(router, "/api/waybills/monthly-register", {
    method: "GET",
    url: "/api/waybills/monthly-register",
  });
  assert.equal(r1.status, 400);
  assert.equal(r1.body.code, "MISSING_VEHICLE_ID");
  assert.match(r1.body.error, /Не выбран автомобиль/);

  const r2 = await invokeExpress(router, "/api/waybills/monthly-register", {
    method: "GET",
    url: "/api/waybills/monthly-register?vehicleId=v1&month=2026",
  });
  assert.equal(r2.status, 400);
  assert.equal(r2.body.code, "INVALID_MONTH");
  assert.match(r2.body.error, /Некорректный формат месяца/);
});
