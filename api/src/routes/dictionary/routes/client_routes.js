const express = require("express");
const router = express.Router();
const ClientModel = require("../../../models/dictionary/client_model");

// GET /api/dictionary/clients — получить всех клиентов с их адресами
router.get("/", async (req, res) => {
  try {
    const clients = await ClientModel.getAll();
    res.json(clients);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/dictionary/clients/:id — получить клиента по ID
router.get("/:id", async (req, res) => {
  try {
    const client = await ClientModel.getById(req.params.id);
    if (!client) {
      return res.status(404).json({ error: "Client not found" });
    }
    res.json(client);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/dictionary/clients — создать клиента (и опционально массив адресов)
router.post("/", async (req, res) => {
  try {
    const { name, phone, email, addresses } = req.body;

    if (!name) {
      return res.status(400).json({ error: "Client name is required" });
    }

    const newClient = await ClientModel.create({
      name,
      phone,
      email,
      addresses,
    });

    res.status(201).json(newClient);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /api/dictionary/clients/:id — обновить клиента и его адреса
router.put("/:id", async (req, res) => {
  try {
    const { name, phone, email, addresses } = req.body;
    if (!name) {
      return res.status(400).json({ error: "Client name is required" });
    }

    const updated = await ClientModel.update(req.params.id, {
      name,
      phone,
      email,
      addresses,
    });

    if (!updated) {
      return res.status(404).json({ error: "Client not found" });
    }

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /api/dictionary/clients/:id — удалить клиента (адреса удалятся каскадно)
router.delete("/:id", async (req, res) => {
  try {
    const success = await ClientModel.delete(req.params.id);
    if (!success) {
      return res.status(404).json({ error: "Client not found" });
    }
    res.json({ message: "Client deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/dictionary/clients/:id/addresses — добавить новый адрес существующему клиенту
router.post("/:id/addresses", async (req, res) => {
  try {
    const clientId = req.params.id;
    const { address, city, comment } = req.body;

    if (!address) {
      return res.status(400).json({ error: "Address text is required" });
    }

    // Проверим, существует ли клиент
    const client = await ClientModel.getById(clientId);
    if (!client) {
      return res.status(404).json({ error: "Client not found" });
    }

    const newAddress = await ClientModel.addAddress(clientId, {
      address,
      city,
      comment,
    });

    res.status(201).json(newAddress);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /api/dictionary/clients/addresses/:addressId — удалить конкретный адрес по его ID
router.delete("/addresses/:addressId", async (req, res) => {
  try {
    const success = await ClientModel.removeAddress(req.params.addressId);
    if (!success) {
      return res.status(404).json({ error: "Address not found" });
    }
    res.json({ message: "Address deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
