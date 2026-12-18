"use client";

import {
  Box,
  Typography,
  Button,
  TableContainer,
  Paper,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Chip,
  Stack,
  IconButton,
  Tooltip,
} from "@mui/material";
import LocalGasStationIcon from "@mui/icons-material/LocalGasStation";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";

interface FuelTypesTabContentProps {
  fuelTypes: any[];
  onOpenCreate: () => void;
  onEditFuel: (fuel: any) => void;
  onDeleteFuel: (id: string) => void;
}

export function FuelTypesTabContent({
  fuelTypes,
  onOpenCreate,
  onEditFuel,
  onDeleteFuel,
}: FuelTypesTabContentProps) {
  if (fuelTypes.length === 0) {
    return (
      <Box sx={{ textAlign: "center", py: 6 }}>
        <LocalGasStationIcon
          sx={{ fontSize: 48, color: "text.disabled", mb: 1 }}
        />
        <Typography variant="h6" color="text.secondary" gutterBottom>
          Справочник топлива пуст
        </Typography>
        <Button
          variant="outlined"
          startIcon={<AddIcon />}
          onClick={onOpenCreate}
          sx={{ mt: 1, textTransform: "none" }}
        >
          Добавить марку топлива
        </Button>
      </Box>
    );
  }

  return (
    <TableContainer
      component={Paper}
      variant="outlined"
      sx={{ borderRadius: 2 }}
    >
      <Table>
        <TableHead sx={{ bgcolor: "grey.50" }}>
          <TableRow>
            <TableCell sx={{ fontWeight: 700 }}>Марка топлива</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>Описание</TableCell>
            <TableCell align="right" sx={{ fontWeight: 700 }}>
              Действия
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {fuelTypes.map((ft) => (
            <TableRow key={ft.id} hover>
              <TableCell>
                <Chip
                  label={ft.name}
                  color="warning"
                  size="small"
                  sx={{ fontWeight: 700 }}
                />
              </TableCell>
              <TableCell sx={{ color: "text.secondary" }}>
                {ft.description || "—"}
              </TableCell>
              <TableCell align="right">
                <Stack
                  direction="row"
                  spacing={0.5}
                  sx={{ justifyContent: "flex-end" }}
                >
                  <Tooltip title="Редактировать марку топлива">
                    <IconButton
                      size="small"
                      color="primary"
                      onClick={() => onEditFuel(ft)}
                    >
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Удалить марку топлива">
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => onDeleteFuel(ft.id)}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
