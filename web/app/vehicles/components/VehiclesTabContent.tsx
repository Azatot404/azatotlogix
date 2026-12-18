"use client";

import {
  Box,
  Typography,
  Button,
  Stack,
  Card,
  IconButton,
  Chip,
  TableContainer,
  Paper,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Tooltip,
} from "@mui/material";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import { LicensePlateBadge } from "./LicensePlateBadge";

interface VehiclesTabContentProps {
  vehicles: any[];
  searchQuery: string;
  onOpenCreate: () => void;
  onEditVehicle: (vehicle: any) => void;
  onDeleteVehicle: (id: string) => void;
}

function renderTanksChips(vehicle: any) {
  const tanks = Array.isArray(vehicle.tanks) ? vehicle.tanks : [];
  if (tanks.length > 0) {
    return (
      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
        <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
          {tanks.map((tank: any, i: number) => {
            const normPart =
              tank.fuelConsumption != null
                ? ` · ${tank.fuelConsumption} л/100км`
                : "";
            const label = `${tank.name || `Бак ${i + 1}`}: ${tank.capacityLiters ?? 0} л${
              tank.fuelType?.name ? ` (${tank.fuelType.name})` : ""
            }${normPart}`;
            return (
              <Chip
                key={tank.id || i}
                label={label}
                size="small"
                color="warning"
                variant="outlined"
                sx={{ fontWeight: 600 }}
              />
            );
          })}
        </Box>
        {vehicle.totalCapacityLiters > 0 && (
          <Typography variant="caption" color="text.secondary">
            Итого: {vehicle.totalCapacityLiters} л
          </Typography>
        )}
      </Box>
    );
  }

  if (vehicle.fuelType) {
    return (
      <Chip
        label={vehicle.fuelType.name}
        size="small"
        color="warning"
        variant="outlined"
        sx={{ fontWeight: 600 }}
      />
    );
  }

  return (
    <Typography variant="body2" color="text.secondary">
      Не указано
    </Typography>
  );
}

export function VehiclesTabContent({
  vehicles,
  searchQuery,
  onOpenCreate,
  onEditVehicle,
  onDeleteVehicle,
}: VehiclesTabContentProps) {
  if (vehicles.length === 0) {
    return (
      <Box sx={{ textAlign: "center", py: 6 }}>
        <LocalShippingIcon
          sx={{ fontSize: 48, color: "text.disabled", mb: 1 }}
        />
        <Typography variant="h6" color="text.secondary" gutterBottom>
          {searchQuery
            ? "По вашему запросу машины не найдены"
            : "В автопарке пока нет тягачей"}
        </Typography>
        {!searchQuery && (
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={onOpenCreate}
            sx={{ mt: 1, textTransform: "none" }}
          >
            Добавить первую машину
          </Button>
        )}
      </Box>
    );
  }

  return (
    <>
      {/* Мобильные карточки */}
      <Stack spacing={2} sx={{ display: { xs: "flex", md: "none" } }}>
        {vehicles.map((v) => {
          const isDraft = Boolean(v.isDraft);
          const hasRealPlate =
            v.licensePlate && !String(v.licensePlate).startsWith("DRAFT-");

          return (
            <Card
              key={v.id}
              variant="outlined"
              sx={{
                p: 2,
                borderRadius: 2,
                borderStyle: isDraft ? "dashed" : "solid",
                bgcolor: isDraft ? "warning.50" : "background.paper",
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  mb: 1.5,
                }}
              >
                <Box>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 1,
                      flexWrap: "wrap",
                      mb: 0.5,
                    }}
                  >
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      {v.brandModel || "Без названия"}
                    </Typography>
                    {isDraft && (
                      <Chip
                        label="Черновик"
                        size="small"
                        color="warning"
                        sx={{ fontWeight: 600 }}
                      />
                    )}
                  </Box>
                  {hasRealPlate ? (
                    <LicensePlateBadge plate={v.licensePlate} />
                  ) : (
                    <Typography variant="caption" color="text.secondary">
                      Гос. номер не указан
                    </Typography>
                  )}
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                  <IconButton
                    size="small"
                    color="primary"
                    onClick={() => onEditVehicle(v)}
                  >
                    <EditIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    size="small"
                    color="error"
                    onClick={() => onDeleteVehicle(v.id)}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Box>
              </Box>

              <Box
                sx={{
                  pt: 1.5,
                  borderTop: "1px dashed",
                  borderColor: "divider",
                }}
              >
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", mb: 0.5 }}
                >
                  Баки, топливо и нормы расхода
                </Typography>
                {renderTanksChips(v)}
              </Box>
            </Card>
          );
        })}
      </Stack>

      {/* Таблица ПК */}
      <TableContainer
        component={Paper}
        variant="outlined"
        sx={{ display: { xs: "none", md: "block" }, borderRadius: 2 }}
      >
        <Table>
          <TableHead sx={{ bgcolor: "grey.50" }}>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>Марка, модель</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Гос. номер</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>
                Баки, топливо и нормы расхода
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 700 }}>
                Действия
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {vehicles.map((v) => {
              const isDraft = Boolean(v.isDraft);
              const hasRealPlate =
                v.licensePlate && !String(v.licensePlate).startsWith("DRAFT-");

              return (
                <TableRow
                  key={v.id}
                  hover
                  sx={isDraft ? { bgcolor: "action.hover" } : undefined}
                >
                  <TableCell sx={{ fontWeight: 600 }}>
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        flexWrap: "wrap",
                      }}
                    >
                      <span>{v.brandModel || "Без названия"}</span>
                      {isDraft && (
                        <Chip
                          label="Черновик"
                          size="small"
                          color="warning"
                          sx={{ fontWeight: 600 }}
                        />
                      )}
                    </Box>
                  </TableCell>
                  <TableCell>
                    {hasRealPlate ? (
                      <LicensePlateBadge plate={v.licensePlate} />
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        —
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>{renderTanksChips(v)}</TableCell>
                  <TableCell align="right">
                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "flex-end",
                        alignItems: "center",
                        gap: 0.5,
                      }}
                    >
                      <Tooltip
                        title={
                          isDraft
                            ? "Продолжить заполнение черновика"
                            : "Редактировать тягач"
                        }
                      >
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={() => onEditVehicle(v)}
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip
                        title={isDraft ? "Удалить черновик" : "Удалить тягач"}
                      >
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => onDeleteVehicle(v.id)}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );
}
