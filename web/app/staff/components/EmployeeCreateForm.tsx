"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  Box,
  Typography,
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
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import AddIcon from "@mui/icons-material/Add";
import { Position, CreateEmployeePayload } from "../staffApi";
import { formatSnilsInput } from "./staffUtils";

interface EmployeeCreateFormProps {
  positions: Position[];
  onCreateEmployee: (payload: CreateEmployeePayload) => Promise<void>;
}

export function EmployeeCreateForm({
  positions,
  onCreateEmployee,
}: EmployeeCreateFormProps) {
  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [snils, setSnils] = useState("");
  const [tabNumber, setTabNumber] = useState("");
  const [positionIds, setPositionIds] = useState<string[]>([]);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) return;

    try {
      setSubmitting(true);
      await onCreateEmployee({
        lastName: lastName.trim(),
        firstName: firstName.trim(),
        middleName: middleName.trim() || undefined,
        snils: snils.trim() || undefined,
        tabNumber: tabNumber.trim() || undefined,
        positionIds,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
      });

      setLastName("");
      setFirstName("");
      setMiddleName("");
      setSnils("");
      setTabNumber("");
      setPositionIds([]);
      setPhone("");
      setEmail("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 3, mb: 4 }}>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2.5 }}>
          <PersonAddIcon color="primary" />
          <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
            Добавить нового сотрудника
          </Typography>
        </Box>

        <Box component="form" onSubmit={handleSubmit}>
          <Grid container spacing={2}>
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
                <InputLabel id="create-positions-label">
                  Должности / Специальности (можно выбрать несколько)
                </InputLabel>
                <Select
                  labelId="create-positions-label"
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
                    <OutlinedInput label="Должности / Специальности (можно выбрать несколько)" />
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

            <Grid size={{ xs: 12 }}>
              <Button
                type="submit"
                variant="contained"
                startIcon={<AddIcon />}
                disabled={submitting}
                sx={{ textTransform: "none", borderRadius: 2, px: 3 }}
              >
                {submitting ? "Добавление..." : "Добавить сотрудника"}
              </Button>
            </Grid>
          </Grid>
        </Box>
      </CardContent>
    </Card>
  );
}
