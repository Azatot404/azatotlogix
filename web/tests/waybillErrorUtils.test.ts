import test from "node:test";
import assert from "node:assert/strict";
import {
  AppDiagnosticError,
  formatDiagnosticText,
  parseApiErrorResponse,
  toDiagnosticError,
  translateErrorMessage,
} from "../app/waybills/components/waybillErrorUtils";

test("translateErrorMessage converts browser and English network errors into Russian", () => {
  const net = translateErrorMessage("Failed to fetch", "Ошибка по умолчанию");
  assert.match(net.message, /Не удалось связаться с сервером/);
  assert.equal(net.technicalMessage, "Failed to fetch");

  const auth = translateErrorMessage("Unauthorized", "Ошибка");
  assert.match(auth.message, /Сессия истекла/);

  const jsonErr = translateErrorMessage("Unexpected token < in JSON", "Ошибка");
  assert.match(jsonErr.message, /некорректный ответ/);

  const ru = translateErrorMessage("Дата выдачи не может быть пустой", "Ошибка");
  assert.equal(ru.message, "Дата выдачи не может быть пустой");
  assert.equal(ru.technicalMessage, undefined);
});

test("parseApiErrorResponse extracts backend Russian message and code diagnostics", async () => {
  const mockResponse = new Response(
    JSON.stringify({
      error: "Плановое время выезда не может быть пустым",
      code: "EMPTY_PLANNED_SCHEDULE",
      details: {
        where: "waybill_routes.js -> PUT /api/waybills/:id",
        endpoint: "PUT /api/waybills/wb-1",
        status: 400,
        technicalMessage: "plannedStartAt is empty",
        timestamp: "10.12.2026, 12:30:00 МСК",
      },
    }),
    { status: 400, headers: { "Content-Type": "application/json" } },
  );

  const err = await parseApiErrorResponse(
    mockResponse,
    "Ошибка обновления",
    "waybillsApi.ts -> updateWaybill",
    "PUT /api/waybills/wb-1",
  );

  assert.ok(err instanceof AppDiagnosticError);
  assert.equal(err.message, "Плановое время выезда не может быть пустым");
  assert.equal(err.code, "EMPTY_PLANNED_SCHEDULE");
  assert.equal(err.status, 400);
  assert.equal(err.where, "waybill_routes.js -> PUT /api/waybills/:id");
  assert.equal(err.frontendWhere, "waybillsApi.ts -> updateWaybill");
});

test("formatDiagnosticText builds complete copyable Russian error report", () => {
  const err = toDiagnosticError(
    new AppDiagnosticError("Нет связи с базой данных", {
      code: "ECONNREFUSED",
      status: 503,
      endpoint: "POST /api/waybills",
      where: "waybill_routes.js -> POST /api/waybills (WaybillModel.create)",
      frontendWhere: "WaybillFormDialog.tsx (создание ПЛ)",
      technicalMessage: "connect ECONNREFUSED 127.0.0.1:3306",
      timestamp: "10.12.2026, 12:30:00 МСК",
    }),
    "Ошибка",
  );

  const text = formatDiagnosticText(err);
  assert.match(text, /Описание: Нет связи с базой данных/);
  assert.match(text, /Где на сайте \(фронтенд\): WaybillFormDialog\.tsx/);
  assert.match(text, /Запрос к серверу: POST \/api\/waybills · HTTP 503/);
  assert.match(text, /Где смотреть на сервере \(бэкенд\): waybill_routes\.js/);
  assert.match(text, /Код ошибки: ECONNREFUSED/);
  assert.match(text, /Техническая деталь: connect ECONNREFUSED/);
});
