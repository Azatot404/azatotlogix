const express = require("express");
const router = express.Router();
const EmployeeModel = require("../../../models/dictionary/employee_model");
const { formatDbError } = require("../../../utils/dbErrorHandler");

// Словарь человекочитаемых названий уникальных полей таблицы employees
const EMPLOYEE_FIELD_LABELS = {
  tab_number: "Табельный номер",
  snils: "СНИЛС",
  email: "Электронная почта",
  phone: "Телефон",
};

// GET /api/dictionary/employee — получить список всех сотрудников
router.get("/", async (req, res) => {
  try {
    const employees = await EmployeeModel.getAll();
    res.json(employees);
  } catch (error) {
    const { status, message } = formatDbError(error, EMPLOYEE_FIELD_LABELS);
    res.status(status).json({ error: message });
  }
});

// GET /api/dictionary/employee/:id — получить сотрудника по ID
router.get("/:id", async (req, res) => {
  try {
    const employee = await EmployeeModel.getById(req.params.id);
    if (!employee) {
      return res.status(404).json({ error: "Сотрудник не найден" });
    }
    res.json(employee);
  } catch (error) {
    const { status, message } = formatDbError(error, EMPLOYEE_FIELD_LABELS);
    res.status(status).json({ error: message });
  }
});

// POST /api/dictionary/employee — создать нового сотрудника
router.post("/", async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      middleName,
      snils,
      tabNumber,
      positionId,
      positionIds,
      phone,
      email,
    } = req.body;

    if (!firstName?.trim() || !lastName?.trim()) {
      return res
        .status(400)
        .json({ error: "Необходимо указать имя и фамилию сотрудника" });
    }

    const newEmployee = await EmployeeModel.create({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      middleName: middleName?.trim(),
      snils: snils?.trim(),
      tabNumber: tabNumber?.trim(),
      positionId,
      positionIds,
      phone: phone?.trim(),
      email: email?.trim(),
    });

    res.status(201).json(newEmployee);
  } catch (error) {
    const { status, message } = formatDbError(error, EMPLOYEE_FIELD_LABELS);
    res.status(status).json({ error: message });
  }
});

// PUT /api/dictionary/employee/:id — обновить сотрудника и его должности
router.put("/:id", async (req, res) => {
  try {
    if (req.body.firstName !== undefined && !req.body.firstName?.trim()) {
      return res
        .status(400)
        .json({ error: "Имя сотрудника не может быть пустым" });
    }
    if (req.body.lastName !== undefined && !req.body.lastName?.trim()) {
      return res
        .status(400)
        .json({ error: "Фамилия сотрудника не может быть пустой" });
    }

    const updated = await EmployeeModel.update(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ error: "Сотрудник не найден" });
    }

    res.json(updated);
  } catch (error) {
    const { status, message } = formatDbError(error, EMPLOYEE_FIELD_LABELS);
    res.status(status).json({ error: message });
  }
});

// DELETE /api/dictionary/employee/:id — удалить сотрудника
router.delete("/:id", async (req, res) => {
  try {
    const success = await EmployeeModel.delete(req.params.id);
    if (!success) {
      return res.status(404).json({ error: "Сотрудник не найден" });
    }
    res.json({ message: "Сотрудник успешно удалён" });
  } catch (error) {
    const { status, message } = formatDbError(error, EMPLOYEE_FIELD_LABELS);
    res.status(status).json({ error: message });
  }
});

module.exports = router;
