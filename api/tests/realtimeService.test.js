const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("events");
const express = require("express");
const {
  RealtimeService,
  PRESENCE_TTL_MS,
} = require("../src/services/realtimeService");
const realtimeRouter = require("../src/routes/realtime_routes");
const { invokeExpress } = require("./expressTestHelper");

test("RealtimeService tracks editing presence per tab, broadcasts updates, and prunes expired entries", () => {
  const service = new RealtimeService();
  const events = [];
  const fakeRes = new EventEmitter();
  fakeRes.write = (chunk) => {
    events.push(String(chunk));
  };

  service.addClient(fakeRes);
  assert.equal(events.length, 1);
  assert.match(events[0], /event: connected/);

  service.setEditing({
    entityType: "waybill",
    entityId: "wb-1",
    user: { userId: "u-1", name: "Василий", email: "v@test.ru" },
    clientId: "tab-1",
    target: "form",
    targetLabel: "форма путевого листа",
  });

  service.setEditing({
    entityType: "waybill",
    entityId: "wb-1",
    user: { userId: "u-2", name: "Иван", email: "i@test.ru" },
    clientId: "tab-2",
    target: "telemetry",
    targetLabel: "закрытие / заправки",
  });

  const editors = service.getEditors("waybill", "wb-1");
  assert.equal(editors.length, 2);
  assert.equal(editors[0].userName, "Василий");
  assert.equal(editors[1].targetLabel, "закрытие / заправки");

  service.clearEditing({
    entityType: "waybill",
    entityId: "wb-1",
    userId: "u-1",
    clientId: "tab-1",
  });
  assert.equal(service.getEditors("waybill", "wb-1").length, 1);

  service.pruneExpiredPresence(Date.now() + PRESENCE_TTL_MS + 1000);
  assert.equal(service.getEditors("waybill", "wb-1").length, 0);

  fakeRes.emit("close");
});

test("realtime_routes POST/DELETE /presence validates entityId and updates presence", async () => {
  const wrapper = express.Router();
  wrapper.use((req, _res, next) => {
    req.user = { userId: "u-99", name: "Тестер", email: "t@test.ru", role: "admin" };
    next();
  });
  wrapper.use("/", realtimeRouter);

  const bad = await invokeExpress(wrapper, "/", {
    method: "POST",
    url: "/presence",
    body: {},
  });
  assert.equal(bad.status, 400);

  const setRes = await invokeExpress(wrapper, "/", {
    method: "POST",
    url: "/presence",
    body: {
      entityType: "waybill",
      entityId: "wb-42",
      clientId: "tab-42",
      target: "form",
      targetLabel: "форма путевого листа",
    },
  });
  assert.equal(setRes.status, 200);
  assert.equal(setRes.body.ok, true);
  assert.equal(setRes.body.editors.length, 1);
  assert.equal(setRes.body.editors[0].userName, "Тестер");

  const delRes = await invokeExpress(wrapper, "/", {
    method: "DELETE",
    url: "/presence",
    body: {
      entityType: "waybill",
      entityId: "wb-42",
      clientId: "tab-42",
    },
  });
  assert.equal(delRes.status, 200);
  assert.equal(delRes.body.editors.length, 0);
});
