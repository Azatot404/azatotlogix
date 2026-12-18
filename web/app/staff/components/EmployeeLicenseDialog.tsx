"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Grid,
  TextField,
  Chip,
  Button,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import { Employee, LicenseCategory } from "../staffApi";
import { formatFullName } from "./staffUtils";

interface EmployeeLicenseDialogProps {
  employee: Employee | null;
  categories: LicenseCategory[];
  onClose: () => void;
  onSave: (params: {
    employee: Employee;
    licenseNumber: string;
    issueDate?: string;
    expiryDate?: string;
    categoryIds: string[];
  }) => Promise<void>;
  onDelete: (employee: Employee) => Promise<void>;
}

export function EmployeeLicenseDialog({
  employee,
  categories,
  onClose,
  onSave,
  onDelete,
}: EmployeeLicenseDialogProps) {
  const [licNumber, setLicNumber] = useState("");
  const [licIssueDate, setLicIssueDate] = useState("");
  const [licExpiryDate, setLicExpiryDate] = useState("");
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!employee) return;
    if (employee.license) {
      setLicNumber(employee.license.number || "");
      setLicIssueDate(
        employee.license.issueDate
          ? employee.license.issueDate.slice(0, 10)
          : "",
      );
      setLicExpiryDate(
        employee.license.expiryDate
          ? employee.license.expiryDate.slice(0, 10)
          : "",
      );
      setSelectedCategoryIds(
        employee.license.categories?.map((c) => c.id) || [],
      );
    } else {
      setLicNumber("");
      setLicIssueDate("");
      setLicExpiryDate("");
      setSelectedCategoryIds([]);
    }
  }, [employee]);

  const handleToggleCategory = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId)
        ? prev.filter((id) => id !== catId)
        : [...prev, catId],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !licNumber.trim()) return;

    try {
      setSubmitting(true);
      await onSave({
        employee,
        licenseNumber: licNumber.trim(),
        issueDate: licIssueDate || undefined,
        expiryDate: licExpiryDate || undefined,
        categoryIds: selectedCategoryIds,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClick = async () => {
    if (!employee?.license) return;
    try {
      setSubmitting(true);
      await onDelete(employee);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(employee)} onClose={onClose} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {employee?.license
            ? "Редактировать водительское удостоверение"
            : "Добавить водительское удостоверение"}
          {employee && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Сотрудник: {formatFullName(employee)}
            </Typography>
          )}
        </DialogTitle>

        <DialogContent dividers>
          <Grid container spacing={2.5} sx={{ pt: 0.5 }}>
            <Grid size={{ xs: 12 }}>
              <TextField
                label="Серия и номер ВУ"
                placeholder="Например: 78 12 345678"
                fullWidth
                required
                value={licNumber}
                onChange={(e) => setLicNumber(e.target.value)}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Дата выдачи"
                type="date"
                fullWidth
                slotProps={{ inputLabel: { shrink: true } }}
                value={licIssueDate}
                onChange={(e) => setLicIssueDate(e.target.value)}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Действительно до"
                type="date"
                fullWidth
                slotProps={{ inputLabel: { shrink: true } }}
                value={licExpiryDate}
                onChange={(e) => setLicExpiryDate(e.target.value)}
              />
            </Grid>

            <Grid size={{ xs: 12 }}>
              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>
                Открытые категории:
              </Typography>
              {categories.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Сначала добавьте категории в справочник выше.
                </Typography>
              ) : (
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                  {categories.map((cat) => {
                    const isSelected = selectedCategoryIds.includes(cat.id);
                    return (
                      <Chip
                        key={cat.id}
                        label={
                          cat.description
                            ? `${cat.code} — ${cat.description}`
                            : cat.code
                        }
                        icon={isSelected ? <CheckIcon /> : undefined}
                        color={isSelected ? "primary" : "default"}
                        variant={isSelected ? "filled" : "outlined"}
                        onClick={() => handleToggleCategory(cat.id)}
                        sx={{ cursor: "pointer", fontWeight: 500 }}
                      />
                    );
                  })}
                </Box>
              )}
            </Grid>
          </Grid>
        </DialogContent>

        <DialogActions sx={{ justifyContent: "space-between", px: 3, py: 2 }}>
          {employee?.license ? (
            <Button
              color="error"
              onClick={handleDeleteClick}
              disabled={submitting}
              sx={{ textTransform: "none" }}
            >
              Удалить права
            </Button>
          ) : (
            <Box />
          )}

          <Box sx={{ display: "flex", gap: 1 }}>
            <Button
              onClick={onClose}
              disabled={submitting}
              sx={{ textTransform: "none" }}
            >
              Отмена
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={submitting}
              sx={{ textTransform: "none", borderRadius: 2, px: 3 }}
            >
              Сохранить
            </Button>
          </Box>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
