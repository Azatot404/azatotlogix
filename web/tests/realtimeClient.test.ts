import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPresenceMapFromSnapshot,
  filterOtherEditors,
  formatEditorsLabel,
  type RealtimePresenceEditor,
} from "../services/realtimeClient";

test("buildPresenceMapFromSnapshot extracts waybill presence map", () => {
  const editor: RealtimePresenceEditor = {
    entityType: "waybill",
    entityId: "wb-1",
    userId: "u-1",
    userName: "Василий",
    userEmail: "v@test.ru",
    clientId: "tab-1",
    target: "form",
    targetLabel: "форма путевого листа",
    updatedAt: Date.now(),
  };

  const map = buildPresenceMapFromSnapshot({
    "waybill:wb-1": [editor],
    "vehicle:v-1": [{ ...editor, entityType: "vehicle", entityId: "v-1" }],
  });

  assert.equal(Object.keys(map).length, 1);
  assert.equal(map["wb-1"][0].userName, "Василий");
});

test("filterOtherEditors excludes self tab and formatEditorsLabel formats readable label", () => {
  const e1: RealtimePresenceEditor = {
    entityType: "waybill",
    entityId: "wb-1",
    userId: "u-1",
    userName: "Василий",
    userEmail: "v@test.ru",
    clientId: "tab-self",
    target: "form",
    targetLabel: "форма путевого листа",
    updatedAt: Date.now(),
  };
  const e2: RealtimePresenceEditor = {
    ...e1,
    userId: "u-2",
    userName: "Иван",
    clientId: "tab-other",
    target: "telemetry",
    targetLabel: "закрытие / заправки",
  };

  const others = filterOtherEditors([e1, e2], "tab-self");
  assert.equal(others.length, 1);
  assert.equal(formatEditorsLabel(others), "Иван (закрытие / заправки)");
});
