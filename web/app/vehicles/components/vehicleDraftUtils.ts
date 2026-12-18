export function canServerAutosaveVehicleDraft(
  hasAutosaveHandler: boolean,
  initialVehicle?: { id?: string; isDraft?: boolean } | null,
): boolean {
  if (!hasAutosaveHandler) return false;
  return !initialVehicle || Boolean(initialVehicle.isDraft);
}

export function canAutosaveExistingVehicleId(
  vehicles: Array<{ id?: string | number; isDraft?: boolean }>,
  existingId?: string,
): boolean {
  if (!existingId) return true;
  const target = vehicles.find((v) => String(v.id) === String(existingId));
  return !target || Boolean(target.isDraft);
}
