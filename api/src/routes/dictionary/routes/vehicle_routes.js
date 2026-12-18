const express = require("express");
const router = express.Router();
const VehicleModel = require("../../../models/dictionary/vehicle_model");
const { buildErrorResponse } = require("../../../utils/dbErrorHandler");
const { realtimeService } = require("../../../services/realtimeService");

function isDraftRequest(body = {}) {
  const raw = body.isDraft !== undefined ? body.isDraft : body.is_draft;
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "number") return raw === 1;
  if (typeof raw === "string") {
    const norm = raw.trim().toLowerCase();
    return norm === "true" || norm === "1" || norm === "yes";
  }
  return false;
}

router.get("/", async (req, res) => {
  try {
    const { includeDrafts, draftsOnly } = req.query;
    const items = await VehicleModel.getAll({
      includeDrafts,
      draftsOnly,
    });
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

function parseAndValidateVehicleBody(req, res, where) {
  const isDraft = isDraftRequest(req.body);
  const { brandModel, licensePlate, fuelTypeId, tanks } = req.body;

  if (!isDraft && (!brandModel || !licensePlate)) {
    res.status(400).json({
      error: "Марка/модель и госномер обязательны для заполнения",
      code: "VALIDATION_ERROR",
      details: {
        where,
        endpoint: `${req.method} ${req.originalUrl}`,
        status: 400,
      },
    });
    return null;
  }

  return { brandModel, licensePlate, fuelTypeId, tanks, isDraft };
}

router.post("/", async (req, res) => {
  try {
    const payload = parseAndValidateVehicleBody(
      req,
      res,
      "vehicle_routes.js -> POST /api/dictionary/vehicles",
    );
    if (!payload) return;

    const newItem = await VehicleModel.create(payload);
    realtimeService.broadcast("data:changed", {
      entity: "vehicles",
      action: "created",
      id: newItem?.id ? String(newItem.id) : null,
      timestamp: new Date().toISOString(),
    });
    res.status(201).json(newItem);
  } catch (error) {
    const { status, body } = buildErrorResponse(error, {
      where: "vehicle_routes.js -> POST /api/dictionary/vehicles",
      endpoint: `${req.method} ${req.originalUrl}`,
      defaultStatus: 400,
      fieldLabels: { license_plate: "Гос. номер" },
    });
    res.status(status).json(body);
  }
});

router.put("/:id", async (req, res) => {
  try {
    const payload = parseAndValidateVehicleBody(
      req,
      res,
      "vehicle_routes.js -> PUT /api/dictionary/vehicles/:id",
    );
    if (!payload) return;

    const updated = await VehicleModel.update(req.params.id, payload);
    if (!updated) {
      return res.status(404).json({
        error: "Транспортное средство не найдено",
        code: "NOT_FOUND",
        details: {
          where: "vehicle_routes.js -> PUT /api/dictionary/vehicles/:id",
          endpoint: `${req.method} ${req.originalUrl}`,
          status: 404,
        },
      });
    }
    realtimeService.broadcast("data:changed", {
      entity: "vehicles",
      action: "updated",
      id: updated?.id ? String(updated.id) : String(req.params.id),
      timestamp: new Date().toISOString(),
    });
    res.json(updated);
  } catch (error) {
    const { status, body } = buildErrorResponse(error, {
      where: "vehicle_routes.js -> PUT /api/dictionary/vehicles/:id",
      endpoint: `${req.method} ${req.originalUrl}`,
      defaultStatus: 400,
      fieldLabels: { license_plate: "Гос. номер" },
    });
    res.status(status).json(body);
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const success = await VehicleModel.delete(req.params.id);
    if (!success) {
      return res.status(404).json({
        error: "Транспортное средство не найдено",
        code: "NOT_FOUND",
        details: {
          where: "vehicle_routes.js -> DELETE /api/dictionary/vehicles/:id",
          endpoint: `${req.method} ${req.originalUrl}`,
          status: 404,
        },
      });
    }
    realtimeService.broadcast("data:changed", {
      entity: "vehicles",
      action: "deleted",
      id: String(req.params.id),
      timestamp: new Date().toISOString(),
    });
    res.json({ message: "Транспортное средство удалено" });
  } catch (error) {
    const { status, body } = buildErrorResponse(error, {
      where: "vehicle_routes.js -> DELETE /api/dictionary/vehicles/:id",
      endpoint: `${req.method} ${req.originalUrl}`,
      defaultStatus: 500,
    });
    res.status(status).json(body);
  }
});

module.exports = router;
