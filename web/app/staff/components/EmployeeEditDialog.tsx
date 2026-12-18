"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  IconButton,
  Grid,
  TextField,
  FormControl,
  InputLabel,
  Select,
  OutlinedInput,
  MenuItem,
  Checkbox,
  ListItemText,
  Chip,
  Button,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { Employee, Position, UpdateEmployeePayload } from "../staffApi";
import { formatSnilsInput, getEmployeePositions } from "./staffUtils";

interface EmployeeEditDialogProps {
  employee: Employee | null;
  positions: Position[];
  onClose: () => void;
  onSave: (id: string, payload: UpdateEmployeePayload) => Promise<void>;
}

export function EmployeeEditDialog({
  employee,
  positions,
  onClose,
  onSave,
}: EmployeeEditDialogProps) {
  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [snils, setSnils] = useState("");
  const [tabNumber, setTabNumber] = useState("");
  const [positionIds, setPositionIds] = useState<string[]>([]);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!employee) return;
    setLastName(employee.lastName || "");
    setFirstName(employee.firstName || "");
    setMiddleName(employee.middleName || "");
    setSnils(employee.snils || "");
    setTabNumber(employee.tabNumber || "");
    setPositionIds(getEmployeePositions(employee).map((p) => p.id));
    setPhone(employee.phone || "");
    setEmail(employee.email || "");
  }, [employee]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !firstName.trim() || !lastName.trim()) return;

    try {
      setSubmitting(true);
      await onSave(employee.id, {
        lastName: lastName.trim(),
        firstName: firstName.trim(),
        middleName: middleName.trim(),
        snils: snils.trim(),
        tabNumber: tabNumber.trim(),
        positionIds,
        phone: phone.trim(),
        email: email.trim(),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(employee)} onClose={onClose} maxWidth="md" fullWidth>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontWeight: 700,
          }}
        >
          Редактировать данные сотрудника
          <IconButton size="small" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          <Grid container spacing={2} sx={{ pt: 0.5 }}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                label="Фамилия"
                size="small"
                fullWidth
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                label="Имя"
                size="small"
                fullWidth
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                label="Отчество"
                size="small"
                fullWidth
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 3 }}>
              <TextField
                label="Табельный №"
                size="small"
                fullWidth
                value={tabNumber}
                onChange={(e) => setTabNumber(e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <TextField
                label="СНИЛС"
                placeholder="000-000-000 00"
                size="small"
                fullWidth
                value={snils}
                onChange={(e) => setSnils(formatSnilsInput(e.target.value))}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <TextField
                label="Телефон"
                size="small"
                fullWidth
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <TextField
                label="Email"
                type="email"
                size="small"
                fullWidth
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Grid>

            <Grid size={{ xs: 12 }}>
              <FormControl size="small" fullWidth>
                <InputLabel id="edit-positions-label">
                  Должности / Специальности (первая выбранная — основная)
                </InputLabel>
                <Select
                  labelId="edit-positions-label"
                  multiple
                  value={positionIds}
                  onChange={(e) =>
                    setPositionIds(
                      typeof e.target.value === "string"
                        ? e.target.value.split(",")
                        : e.target.value,
                    )
                  }
                  input={
                    <OutlinedInput label="Должности / Специальности (первая выбранная — основная)" />
                  }
                  renderValue={(selected) => (
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                      {selected.map((id, idx) => {
                        const pos = positions.find((p) => p.id === id);
                        return (
                          <Chip
                            key={id}
                            label={
                              idx === 0 && selected.length > 1
                                ? `${pos?.title || id} (осн.)`
                                : pos?.title || id
                            }
                            size="small"
                            color={idx === 0 ? "primary" : "default"}
                          />
                        );
                      })}
                    </Box>
                  )}
                >
                  {positions.map((pos) => (
                    <MenuItem key={pos.id} value={pos.id}>
                      <Checkbox checked={positionIds.includes(pos.id)} />
                      <ListItemText primary={pos.title} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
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
            {submitting ? "Сохранение..." : "Сохранить изменения"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
