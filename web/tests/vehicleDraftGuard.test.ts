import test from "node:test";
import assert from "node:assert/strict";
import {
  canAutosaveExistingVehicleId,
  canServerAutosaveVehicleDraft,
} from "../app/vehicles/components/vehicleDraftUtils";

test("canServerAutosaveVehicleDraft allows autosave only for new vehicles or existing drafts", () => {
  assert.equal(canServerAutosaveVehicleDraft(false, null), false);
  assert.equal(canServerAutosaveVehicleDraft(true, null), true);
  assert.equal(
    canServerAutosaveVehicleDraft(true, { id: "v1", isDraft: true }),
    true,
  );
  assert.equal(
    canServerAutosaveVehicleDraft(true, { id: "v2", isDraft: false }),
    false,
  );
  assert.equal(
    canServerAutosaveVehicleDraft(true, { id: "v3" }),
    false,
  );
});

test("canAutosaveExistingVehicleId blocks demoting ready vehicles in local cache", () => {
  const vehicles = [
    { id: "ready-1", isDraft: false },
    { id: "draft-1", isDraft: true },
  ];
  assert.equal(canAutosaveExistingVehicleId(vehicles, undefined), true);
  assert.equal(canAutosaveExistingVehicleId(vehicles, "draft-1"), true);
  assert.equal(canAutosaveExistingVehicleId(vehicles, "ready-1"), false);
});
