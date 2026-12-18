"use client";

import { useEffect, useMemo, useState } from "react";
import {
  fetchEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  fetchPositions,
  fetchCategories,
  createPosition,
  deletePosition,
  createCategory,
  deleteCategory,
  createDriverLicense,
  updateDriverLicense,
  deleteDriverLicense,
  Employee,
  Position,
  LicenseCategory,
  CreateEmployeePayload,
  UpdateEmployeePayload,
} from "./staffApi";
import {
  Container,
  Box,
  CircularProgress,
  Alert,
  Snackbar,
} from "@mui/material";
import { StaffKpiHeader } from "./components/StaffKpiHeader";
import { DictionariesSection } from "./components/DictionariesSection";
import { EmployeeCreateForm } from "./components/EmployeeCreateForm";
import { EmployeesDirectory } from "./components/EmployeesDirectory";
import { EmployeeEditDialog } from "./components/EmployeeEditDialog";
import { EmployeeLicenseDialog } from "./components/EmployeeLicenseDialog";
import { getEmployeePositions } from "./components/staffUtils";

export default function StaffPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [categories, setCategories] = useState<LicenseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Поиск по фамилии и фильтр по должности/специальности
  const [lastNameSearch, setLastNameSearch] = useState("");
  const [selectedPositionId, setSelectedPositionId] = useState<string>("ALL");

  // Модалки
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [licenseEmployee, setLicenseEmployee] = useState<Employee | null>(null);

  // Уведомления
  const [toast, setToast] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  const showToast = (
    message: string,
    severity: "success" | "error" = "success",
  ) => {
    setToast({ open: true, message, severity });
  };

  const loadData = async () => {
    try {
      const [employeesData, positionsData, categoriesData] = await Promise.all([
        fetchEmployees().catch(() => []),
        fetchPositions(),
        fetchCategories(),
      ]);
      setEmployees(employeesData);
      setPositions(positionsData);
      setCategories(categoriesData);
    } catch (err: any) {
      setError(err.message || "Ошибка подключения к бэкенду");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const driversWithLicenseCount = useMemo(
    () => employees.filter((emp) => Boolean(emp.license)).length,
    [employees],
  );

  const filteredEmployees = useMemo(() => {
    const query = lastNameSearch.trim().toLowerCase();

    return employees.filter((emp) => {
      if (query) {
        const last = (emp.lastName || "").toLowerCase();
        if (!last.includes(query)) return false;
      }

      if (selectedPositionId !== "ALL") {
        const empPositions = getEmployeePositions(emp);
        if (selectedPositionId === "NONE") {
          if (empPositions.length > 0) return false;
        } else {
          const matchesPosition = empPositions.some(
            (p) => p.id === selectedPositionId,
          );
          if (!matchesPosition) return false;
        }
      }

      return true;
    });
  }, [employees, lastNameSearch, selectedPositionId]);

  // --- Справочники ---
  const handleCreatePosition = async (data: {
    title: string;
    description?: string;
  }) => {
    try {
      await createPosition(data);
      showToast("Должность добавлена");
      await loadData();
    } catch (err: any) {
      showToast(err.message || "Ошибка при создании должности", "error");
    }
  };

  const handleDeletePosition = async (id: string) => {
    if (!confirm("Удалить эту должность?")) return;
    try {
      await deletePosition(id);
      if (selectedPositionId === id) setSelectedPositionId("ALL");
      showToast("Должность удалена");
      await loadData();
    } catch (err: any) {
      showToast(err.message || "Ошибка при удалении должности", "error");
    }
  };

  const handleCreateCategory = async (data: {
    code: string;
    description?: string;
  }) => {
    try {
      await createCategory(data);
      showToast("Категория прав добавлена");
      await loadData();
    } catch (err: any) {
      showToast(err.message || "Ошибка при создании категории", "error");
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (!confirm("Удалить эту категорию прав?")) return;
    try {
      await deleteCategory(id);
      showToast("Категория прав удалена");
      await loadData();
    } catch (err: any) {
      showToast(err.message || "Ошибка при удалении категории", "error");
    }
  };

  // --- Сотрудники ---
  const handleCreateEmployee = async (payload: CreateEmployeePayload) => {
    try {
      await createEmployee(payload);
      showToast("Сотрудник добавлен");
      await loadData();
    } catch (err: any) {
      showToast(err.message || "Ошибка при добавлении сотрудника", "error");
    }
  };

  const handleSaveEditEmployee = async (
    id: string,
    payload: UpdateEmployeePayload,
  ) => {
    try {
      await updateEmployee(id, payload);
      setEditingEmployee(null);
      showToast("Данные сотрудника обновлены");
      await loadData();
    } catch (err: any) {
      showToast(err.message || "Ошибка при обновлении сотрудника", "error");
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    if (!confirm("Удалить этого сотрудника?")) return;
    try {
      await deleteEmployee(id);
      showToast("Сотрудник удалён");
      await loadData();
    } catch (err: any) {
      showToast(err.message || "Ошибка при удалении сотрудника", "error");
    }
  };

  // --- Водительские удостоверения ---
  const handleSaveLicense = async ({
    employee,
    licenseNumber,
    issueDate,
    expiryDate,
    categoryIds,
  }: {
    employee: Employee;
    licenseNumber: string;
    issueDate?: string;
    expiryDate?: string;
    categoryIds: string[];
  }) => {
    try {
      if (employee.license) {
        await updateDriverLicense(employee.license.id, {
          licenseNumber,
          issueDate,
          expiryDate,
          categoryIds,
        });
        showToast("Водительское удостоверение обновлено");
      } else {
        await createDriverLicense({
          employeeId: employee.id,
          licenseNumber,
          issueDate,
          expiryDate,
          categoryIds,
        });
        showToast("Водительское удостоверение добавлено");
      }
      setLicenseEmployee(null);
      await loadData();
    } catch (err: any) {
      showToast(err.message || "Ошибка при сохранении ВУ", "error");
    }
  };

  const handleDeleteLicense = async (employee: Employee) => {
    if (!employee.license) return;
    if (!confirm("Удалить водительское удостоверение у этого сотрудника?"))
      return;
    try {
      await deleteDriverLicense(employee.license.id);
      setLicenseEmployee(null);
      showToast("Водительское удостоверение удалено");
      await loadData();
    } catch (err: any) {
      showToast(err.message || "Ошибка при удалении ВУ", "error");
    }
  };

  if (loading) {
    return (
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "60vh",
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Container
        maxWidth={false}
        sx={{ mt: 4, px: { xs: 1.5, sm: 2.5, md: 3, xl: 4 }, width: "100%" }}
      >
        <Alert severity="error">
          Ошибка: {error}. Убедитесь, что бэкенд запущен на порту 5001.
        </Alert>
      </Container>
    );
  }

  return (
    <Container
      maxWidth={false}
      sx={{
        py: { xs: 2, sm: 3, md: 3.5 },
        px: { xs: 1.5, sm: 2.5, md: 3, xl: 4 },
        width: "100%",
      }}
    >
      <StaffKpiHeader
        totalEmployees={employees.length}
        driversWithLicense={driversWithLicenseCount}
        totalPositions={positions.length}
      />

      <DictionariesSection
        positions={positions}
        categories={categories}
        onCreatePosition={handleCreatePosition}
        onDeletePosition={handleDeletePosition}
        onCreateCategory={handleCreateCategory}
        onDeleteCategory={handleDeleteCategory}
      />

      <EmployeeCreateForm
        positions={positions}
        onCreateEmployee={handleCreateEmployee}
      />

      <EmployeesDirectory
        employees={filteredEmployees}
        totalCount={employees.length}
        positions={positions}
        lastNameSearch={lastNameSearch}
        onLastNameSearchChange={setLastNameSearch}
        selectedPositionId={selectedPositionId}
        onPositionFilterChange={setSelectedPositionId}
        onEditEmployee={setEditingEmployee}
        onDeleteEmployee={handleDeleteEmployee}
        onOpenLicenseModal={setLicenseEmployee}
      />

      <EmployeeEditDialog
        employee={editingEmployee}
        positions={positions}
        onClose={() => setEditingEmployee(null)}
        onSave={handleSaveEditEmployee}
      />

      <EmployeeLicenseDialog
        employee={licenseEmployee}
        categories={categories}
        onClose={() => setLicenseEmployee(null)}
        onSave={handleSaveLicense}
        onDelete={handleDeleteLicense}
      />

      <Snackbar
        open={toast.open}
        autoHideDuration={3500}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          severity={toast.severity}
          variant="filled"
          onClose={() => setToast((prev) => ({ ...prev, open: false }))}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Container>
  );
}
