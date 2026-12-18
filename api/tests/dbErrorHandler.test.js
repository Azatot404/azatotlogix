const test = require("node:test");
const assert = require("node:assert/strict");
const {
  formatDbError,
  buildErrorResponse,
} = require("../src/utils/dbErrorHandler");

test("formatDbError translates ER_DUP_ENTRY with field label", () => {
  const res = formatDbError(
    {
      code: "ER_DUP_ENTRY",
      sqlMessage: "Duplicate entry '0001' for key 'waybills.waybill_number'",
    },
    { waybill_number: "Номер путевого листа" },
  );
  assert.equal(res.status, 409);
  assert.equal(res.code, "ER_DUP_ENTRY");
  assert.match(res.message, /Номер путевого листа/);
});

test("formatDbError translates ER_NO_REFERENCED_ROW_2 and ER_ROW_IS_REFERENCED_2", () => {
  const fkInsert = formatDbError({ code: "ER_NO_REFERENCED_ROW_2" });
  assert.equal(fkInsert.status, 400);
  assert.match(fkInsert.message, /справочнике/i);

  const fkDelete = formatDbError({ code: "ER_ROW_IS_REFERENCED" });
  assert.equal(fkDelete.status, 409);
  assert.match(fkDelete.message, /Невозможно удалить/i);
});

test("formatDbError translates data format, null, length, schema, and connection errors", () => {
  assert.equal(formatDbError({ code: "ER_DATA_TOO_LONG" }).status, 400);
  assert.equal(formatDbError({ code: "ER_BAD_NULL_ERROR" }).status, 400);
  assert.equal(formatDbError({ code: "ER_TRUNCATED_WRONG_VALUE" }).status, 400);
  assert.equal(formatDbError({ code: "ER_NO_SUCH_TABLE" }).status, 500);
  assert.equal(formatDbError({ code: "ECONNREFUSED" }).status, 503);
});

test("buildErrorResponse translates English messages and attaches diagnostics", () => {
  const { status, body } = buildErrorResponse(
    new Error("Gotenberg PDF conversion failed (500): timeout"),
    {
      where: "waybill_routes.js -> GET /api/waybills/:id/export",
      endpoint: "GET /api/waybills/1/export",
    },
  );
  assert.equal(status, 500);
  assert.match(body.error, /PDF-файл/i);
  assert.equal(
    body.details.where,
    "waybill_routes.js -> GET /api/waybills/:id/export",
  );
  assert.equal(body.details.endpoint, "GET /api/waybills/1/export");
  assert.equal(body.details.status, 500);
  assert.match(body.details.technicalMessage, /Gotenberg/);
  assert.match(body.details.timestamp, /МСК/);
});

test("buildErrorResponse respects defaultStatus for Russian validation errors", () => {
  const { status, body } = buildErrorResponse(
    new Error("Дата выдачи не может быть пустой"),
    {
      where: "waybill_routes.js -> PUT /api/waybills/:id",
      endpoint: "PUT /api/waybills/123",
      defaultStatus: 400,
    },
  );
  assert.equal(status, 400);
  assert.equal(body.error, "Дата выдачи не может быть пустой");
  assert.equal(body.details.where, "waybill_routes.js -> PUT /api/waybills/:id");
});
