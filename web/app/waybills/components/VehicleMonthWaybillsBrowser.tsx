"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  MenuItem,
  InputAdornment,
  IconButton,
  Tabs,
  Tab,
  Alert,
  CircularProgress,
  Stack,
  Chip,
  Button,
  Tooltip,
  TableContainer,
  Paper,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import ClearIcon from "@mui/icons-material/Clear";
import DirectionsCarIcon from "@mui/icons-material/DirectionsCar";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import EditIcon from "@mui/icons-material/Edit";
import SpeedIcon from "@mui/icons-material/Speed";
import LocalGasStationIcon from "@mui/icons-material/LocalGasStation";
import DownloadIcon from "@mui/icons-material/Download";
import DeleteIcon from "@mui/icons-material/Delete";
import { Waybill, fetchWaybills, downloadWaybillExcel } from "../waybillsApi";
import {
  MSK_TIME_ZONE,
  STATUS_CONFIG,
  formatDate,
  formatRoutePointLabel,
  getWaybillTrailers,
} from "./waybillUtils";
import { CopyableErrorAlert } from "./CopyableErrorAlert";

const MONTH_LABELS = [
  "Янв",
  "Фев",
  "Мар",
  "Апр",
  "Май",
  "Июн",
  "Июл",
  "Авг",
  "Сен",
  "Окт",
  "Ноя",
  "Дек",
];

const MONTH_FULL_NAMES = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];

const mskYearFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: MSK_TIME_ZONE,
  year: "numeric",
});

function getMskCurrentYear(): number {
  const yearStr = mskYearFormatter.format(new Date());
  const parsed = Number(yearStr);
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : new Date().getFullYear();
}

interface VehicleMonthWaybillsBrowserProps {
  vehicles: any[];
  refreshToken: number;
  onOpenEdit: (wb: Waybill) => void;
  onOpenClose: (wb: Waybill) => void;
  onDelete: (id: string, waybillNumber: string) => void;
}

export function VehicleMonthWaybillsBrowser({
  vehicles,
  refreshToken,
  onOpenEdit,
  onOpenClose,
  onDelete,
}: VehicleMonthWaybillsBrowserProps) {
  const currentYear = useMemo(() => getMskCurrentYear(), []);

  const [vehicleSearch, setVehicleSearch] = useState("");
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number | null>(
    null,
  );

  const [waybills, setWaybills] = useState<Waybill[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const filteredVehicles = useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter(
      (v) =>
        v.brandModel?.toLowerCase().includes(q) ||
        v.licensePlate?.toLowerCase().includes(q),
    );
  }, [vehicles, vehicleSearch]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || null,
    [vehicles, selectedVehicleId],
  );

  const selectedMonthParam = useMemo(() => {
    if (!selectedVehicleId || selectedMonthIndex === null) return null;
    const mm = String(selectedMonthIndex + 1).padStart(2, "0");
    return `${selectedYear}-${mm}`;
  }, [selectedVehicleId, selectedYear, selectedMonthIndex]);

  const loadForVehicleAndMonth = useCallback(async () => {
    if (!selectedVehicleId || !selectedMonthParam) {
      setWaybills([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await fetchWaybills({
        vehicleId: selectedVehicleId,
        month: selectedMonthParam,
        includeDrafts: true,
      });
      setWaybills(data);
    } catch (err: unknown) {
      setError(err);
      setWaybills([]);
    } finally {
      setLoading(false);
    }
  }, [selectedVehicleId, selectedMonthParam]);

  useEffect(() => {
    loadForVehicleAndMonth();
  }, [loadForVehicleAndMonth, refreshToken]);

  const handleVehicleChange = (newVehicleId: string) => {
    setSelectedVehicleId(newVehicleId);
    setWaybills([]);
    setError(null);
  };

  const yearOptions = useMemo(
    () => [currentYear - 2, currentYear - 1, currentYear, currentYear + 1],
    [currentYear],
  );

  return (
    <Card variant="outlined" sx={{ borderRadius: 3, mb: 4 }}>
      <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
          <DirectionsCarIcon color="primary" />
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Подбор по машине и месяцу года
          </Typography>
        </Box>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1.2fr 150px" },
            gap: 2,
            mb: 2.5,
          }}
        >
          <TextField
            size="small"
            fullWidth
            label="Поиск машины"
            placeholder="Марка или госномер..."
            value={vehicleSearch}
            onChange={(e) => setVehicleSearch(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
                endAdornment: vehicleSearch ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      onClick={() => setVehicleSearch("")}
                    >
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : undefined,
              },
            }}
          />

          <TextField
            select
            size="small"
            fullWidth
            label="1. Выберите машину"
            value={selectedVehicleId}
            onChange={(e) => handleVehicleChange(e.target.value)}
          >
            <MenuItem value="">
              <em>Не выбрана</em>
            </MenuItem>
            {filteredVehicles.map((v) => (
              <MenuItem key={v.id} value={v.id}>
                {v.brandModel} — {v.licensePlate}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            fullWidth
            label="Год"
            disabled={!selectedVehicleId}
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
          >
            {yearOptions.map((y) => (
              <MenuItem key={y} value={y}>
                {y}
              </MenuItem>
            ))}
          </TextField>
        </Box>

        {!selectedVehicleId ? (
          <Alert severity="info" sx={{ borderRadius: 2 }}>
            Сначала выберите машину — после этого откроются вкладки с месяцами
            года, и по клику на месяц выполнится запрос к бэкенду.
          </Alert>
        ) : (
          <Box>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 1,
                mb: 1,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <CalendarMonthIcon color="primary" fontSize="small" />
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  2. Выберите месяц ({selectedVehicle?.brandModel}{" "}
                  {selectedVehicle?.licensePlate})
                </Typography>
              </Box>
              {selectedMonthIndex !== null && (
                <Chip
                  size="small"
                  color="primary"
                  variant="outlined"
                  label={`${MONTH_FULL_NAMES[selectedMonthIndex]} ${selectedYear} (${selectedMonthParam})`}
                />
              )}
            </Box>

            <Paper
              variant="outlined"
              sx={{ borderRadius: 2, mb: 2.5, bgcolor: "grey.50" }}
            >
              <Tabs
                value={selectedMonthIndex ?? false}
                onChange={(_, idx: number) => setSelectedMonthIndex(idx)}
                variant="scrollable"
                scrollButtons="auto"
              >
                {MONTH_LABELS.map((label, idx) => (
                  <Tab
                    key={label}
                    value={idx}
                    label={label}
                    sx={{
                      minWidth: { xs: 56, sm: 72 },
                      fontWeight: 700,
                      textTransform: "none",
                    }}
                  />
                ))}
              </Tabs>
            </Paper>

            {selectedMonthIndex === null ? (
              <Alert
                severity="warning"
                variant="outlined"
                sx={{ borderRadius: 2 }}
              >
                Машина выбрана. Нажмите на нужный месяц выше, чтобы запросить
                путевые листы с бэкенда.
              </Alert>
            ) : loading ? (
              <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                <CircularProgress size={32} />
              </Box>
            ) : Boolean(error) ? (
              <CopyableErrorAlert
                error={error}
                fallbackMessage="Ошибка загрузки путевых листов"
                frontendWhere="VehicleMonthWaybillsBrowser.tsx -> loadForVehicleAndMonth"
                onClose={() => setError(null)}
              />
            ) : waybills.length === 0 ? (
              <Alert
                severity="info"
                variant="outlined"
                sx={{ borderRadius: 2 }}
              >
                За {MONTH_FULL_NAMES[selectedMonthIndex].toLowerCase()}{" "}
                {selectedYear} г. по машине {selectedVehicle?.licensePlate}{" "}
                путевых листов нет.
              </Alert>
            ) : (
              <TableContainer
                component={Paper}
                variant="outlined"
                sx={{ borderRadius: 2 }}
              >
                <Table size="small">
                  <TableHead sx={{ bgcolor: "grey.50" }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700 }}>№ / Дата</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Сотрудники</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>
                        Прицепы / Маршрут / Груз
                      </TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>
                        Одометр / Заправки
                      </TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Статус</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>
                        Действия
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {waybills.map((wb) => {
                      const st =
                        STATUS_CONFIG[wb.status] || STATUS_CONFIG.CREATED;
                      const isClosed = wb.status === "CLOSED";
                      const isDraft = wb.status === "DRAFT";
                      const trailersList = getWaybillTrailers(wb);
                      const distance =
                        wb.telemetry?.startOdometer != null &&
                        wb.telemetry?.endOdometer != null
                          ? wb.telemetry.endOdometer -
                            wb.telemetry.startOdometer
                          : null;

                      return (
                        <TableRow key={wb.id} hover>
                          <TableCell>
                            <Typography
                              variant="body2"
                              sx={{ fontWeight: 700 }}
                            >
                              {wb.series ? `${wb.series}-` : "№ "}
                              {wb.waybillNumber}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              {formatDate(wb.issueDate)}
                            </Typography>
                          </TableCell>

                          <TableCell>
                            <Typography variant="body2">
                              Вод.: {wb.driver?.fullName || "—"}
                            </Typography>
                            {wb.dispatcher?.fullName && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: "block" }}
                              >
                                Дисп.: {wb.dispatcher.fullName}
                              </Typography>
                            )}
                            {wb.mechanic?.fullName && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: "block" }}
                              >
                                Мех.: {wb.mechanic.fullName}
                              </Typography>
                            )}
                          </TableCell>

                          <TableCell>
                            {trailersList.length > 0 && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: "block" }}
                              >
                                Прицеп{trailersList.length > 1 ? "ы" : ""}:{" "}
                                {trailersList
                                  .map(
                                    (tr) =>
                                      `${tr.brandModel} (${tr.licensePlate})`,
                                  )
                                  .join(", ")}
                              </Typography>
                            )}
                            <Typography
                              variant="caption"
                              sx={{ display: "block" }}
                            >
                              {formatRoutePointLabel(wb.route?.from)} →{" "}
                              {formatRoutePointLabel(wb.route?.to)}
                            </Typography>
                            {wb.isDangerousCargo && (
                              <Chip
                                label="Опасный груз"
                                color="error"
                                size="small"
                                variant="outlined"
                                sx={{ mt: 0.5, height: 20, fontWeight: 600 }}
                              />
                            )}
                          </TableCell>

                          <TableCell>
                            <Typography
                              variant="caption"
                              sx={{ display: "block" }}
                            >
                              Одом.:{" "}
                              <b>
                                {wb.telemetry?.startOdometer ?? "—"} →{" "}
                                {wb.telemetry?.endOdometer ?? "—"}
                              </b>
                              {distance !== null ? ` (${distance} км)` : ""}
                            </Typography>
                            {wb.refuelingSummary && (
                              <Typography
                                variant="caption"
                                color="warning.dark"
                                sx={{ display: "block" }}
                              >
                                Запр.: {wb.refuelingSummary.totalFuelLiters} л ·
                                Моч.: {wb.refuelingSummary.totalAdblueLiters} л
                              </Typography>
                            )}
                          </TableCell>

                          <TableCell>
                            <Chip
                              label={st.label}
                              color={st.color}
                              size="small"
                              sx={{ fontWeight: 600 }}
                            />
                          </TableCell>

                          <TableCell align="right">
                            <Stack
                              direction="row"
                              spacing={0.5}
                              sx={{ justifyContent: "flex-end" }}
                            >
                              {!isClosed && (
                                <Tooltip
                                  title={
                                    isDraft
                                      ? "Дозаполнить и провести"
                                      : "Редактировать"
                                  }
                                >
                                  <IconButton
                                    size="small"
                                    color="primary"
                                    onClick={() => onOpenEdit(wb)}
                                  >
                                    <EditIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {!isDraft && (
                                <Button
                                  size="small"
                                  variant="outlined"
                                  color={isClosed ? "warning" : "success"}
                                  startIcon={
                                    isClosed ? (
                                      <LocalGasStationIcon fontSize="small" />
                                    ) : (
                                      <SpeedIcon fontSize="small" />
                                    )
                                  }
                                  onClick={() => onOpenClose(wb)}
                                  sx={{ textTransform: "none" }}
                                >
                                  {isClosed ? "Заправки" : "Закрыть"}
                                </Button>
                              )}
                              {!isDraft && (
                                <Tooltip title="Скачать Excel">
                                  <IconButton
                                    size="small"
                                    color="success"
                                    onClick={() =>
                                      void downloadWaybillExcel(
                                        wb.id,
                                        wb.waybillNumber,
                                      )
                                    }
                                  >
                                    <DownloadIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              <Tooltip title="Удалить">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() =>
                                    onDelete(wb.id, wb.waybillNumber)
                                  }
                                >
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </Stack>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
