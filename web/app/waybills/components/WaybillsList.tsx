"use client";

import React, { useMemo, useState } from "react";
import {
  Autocomplete,
  Box,
  Card,
  CardContent,
  Tabs,
  Tab,
  TextField,
  InputAdornment,
  Typography,
  Button,
  Stack,
  Chip,
  IconButton,
  Tooltip,
  TableContainer,
  Paper,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TablePagination,
  TableSortLabel,
  CircularProgress,
  Grid,
  Divider,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import SearchIcon from "@mui/icons-material/Search";
import ClearIcon from "@mui/icons-material/Clear";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import TableChartIcon from "@mui/icons-material/TableChart";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import HistoryIcon from "@mui/icons-material/History";
import WaybillHistoryDialog from "./WaybillHistoryDialog";
import {
  Waybill,
  downloadWaybillFile,
  WaybillExportFormat,
} from "../waybillsApi";
import {
  STATUS_CONFIG,
  formatDate,
  formatDateTime,
  formatRoutePointLabel,
  getWaybillTrailers,
  parseAsMskDate,
} from "./waybillUtils";
import { CopyableErrorAlert } from "./CopyableErrorAlert";
import {
  filterOtherEditors,
  formatEditorsLabel,
  RealtimePresenceEditor,
} from "@/services/realtimeClient";

export type DateSortDirection = "desc" | "asc";

interface WaybillsListProps {
  waybills: Waybill[];
  vehicles: any[];
  stats: {
    total: number;
    active: number;
    closed: number;
  };
  statusFilter: string;
  onStatusFilterChange: (val: string) => void;
  vehicleFilter: string;
  onVehicleFilterChange: (val: string) => void;
  monthFilter: string;
  onMonthFilterChange: (val: string) => void;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  onOpenCreate: () => void;
  onOpenEdit: (wb: Waybill) => void;
  onOpenCopy: (wb: Waybill) => void;
  onOpenClose: (wb: Waybill) => void;
  onDelete: (id: string, waybillNumber: string) => void;
  editingPresenceByWaybillId?: Record<string, RealtimePresenceEditor[]>;
  dateSort?: DateSortDirection;
  onDateSortChange?: (dir: DateSortDirection) => void;
  page?: number;
  pageSize?: number;
  totalItems?: number;
  totalPages?: number;
  onPageChange?: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
}

function formatWaybillNumberLabel(raw?: string | null): string {
  if (!raw) return "—";
  const trimmed = String(raw).trim();
  if (!trimmed) return "—";
  if (/^\d+$/.test(trimmed)) {
    return `№${Number(trimmed)}`;
  }
  return trimmed.startsWith("№") ? trimmed : `№${trimmed}`;
}

function formatSeriesAndAccounting(
  series?: string | null,
  accountingNumber?: string | null,
): string {
  const s = series?.trim() || "";
  const acc = accountingNumber?.trim() || "";
  if (s && acc) return `${s} - ${acc}`;
  return s || acc;
}

function getDateTimestamp(wb: Waybill): number {
  const parsedIssue = wb.issueDate ? parseAsMskDate(wb.issueDate) : null;
  if (parsedIssue) return parsedIssue.getTime();
  const parsedCreated = wb.createdAt ? parseAsMskDate(wb.createdAt) : null;
  if (parsedCreated) return parsedCreated.getTime();
  return 0;
}

export function WaybillsList({
  waybills,
  vehicles,
  stats,
  statusFilter,
  onStatusFilterChange,
  vehicleFilter,
  onVehicleFilterChange,
  monthFilter,
  onMonthFilterChange,
  searchQuery,
  onSearchQueryChange,
  onOpenCreate,
  onOpenEdit,
  onOpenCopy,
  onOpenClose,
  onDelete,
  editingPresenceByWaybillId = {},
  dateSort: controlledDateSort,
  onDateSortChange,
  page = 1,
  pageSize = 25,
  totalItems,
  onPageChange,
  onPageSizeChange,
}: WaybillsListProps) {
  const [localDateSort, setLocalDateSort] = useState<DateSortDirection>("desc");
  const dateSort = controlledDateSort ?? localDateSort;
  const isServerPaginated = typeof totalItems === "number" && Boolean(onPageChange);
  const [historyTarget, setHistoryTarget] = useState<{
    id: string;
    waybillNumber?: string | null;
  } | null>(null);
  const [downloading, setDownloading] = useState<{
    id: string;
    format: WaybillExportFormat;
  } | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<{
    el: HTMLElement;
    wb: Waybill;
  } | null>(null);
  const [downloadError, setDownloadError] = useState<unknown>(null);

  const selectedVehicle =
    vehicles.find((v) => String(v.id) === String(vehicleFilter)) || null;

  const hasActiveFilters = Boolean(
    vehicleFilter ||
    monthFilter ||
    searchQuery.trim() ||
    statusFilter !== "ALL",
  );

  const sortedWaybills = useMemo(() => {
    if (isServerPaginated) return waybills;
    const copy = [...waybills];
    copy.sort((a, b) => {
      const diff = getDateTimestamp(a) - getDateTimestamp(b);
      if (diff !== 0) {
        return dateSort === "asc" ? diff : -diff;
      }
      const numA =
        Number(String(a.waybillNumber || "").replace(/\D+/g, "")) || 0;
      const numB =
        Number(String(b.waybillNumber || "").replace(/\D+/g, "")) || 0;
      return dateSort === "asc" ? numA - numB : numB - numA;
    });
    return copy;
  }, [waybills, dateSort, isServerPaginated]);

  const handleToggleTableSort = () => {
    const nextDir: DateSortDirection = dateSort === "desc" ? "asc" : "desc";
    if (onDateSortChange) {
      onDateSortChange(nextDir);
    } else {
      setLocalDateSort(nextDir);
    }
  };

  const handleDownload = async (wb: Waybill, format: WaybillExportFormat) => {
    setMenuAnchor(null);
    setDownloadError(null);
    setDownloading({ id: wb.id, format });
    try {
      await downloadWaybillFile(wb.id, format, wb.waybillNumber);
    } catch (err: unknown) {
      setDownloadError(err);
    } finally {
      setDownloading((prev) => (prev?.id === wb.id ? null : prev));
    }
  };

  const renderDownloadButton = (wb: Waybill) => {
    const isDownloadingThis = downloading?.id === wb.id;
    return (
      <Tooltip title="Скачать файл">
        <span>
          <IconButton
            size="small"
            color="success"
            disabled={isDownloadingThis}
            onClick={(e) => setMenuAnchor({ el: e.currentTarget, wb })}
          >
            {isDownloadingThis ? (
              <CircularProgress size={16} color="inherit" />
            ) : (
              <>
                <DownloadIcon fontSize="small" />
                <ArrowDropDownIcon fontSize="small" />
              </>
            )}
          </IconButton>
        </span>
      </Tooltip>
    );
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5, width: "100%" }}>
      <Box
        sx={{
          borderBottom: 1,
          borderColor: "divider",
          px: { xs: 1.5, sm: 2.5 },
          pt: 0.5,
          pb: { xs: 1.5, md: 1 },
          display: "flex",
          flexDirection: { xs: "column", lg: "row" },
          justifyContent: "space-between",
          alignItems: { xs: "stretch", lg: "center" },
          gap: 1.5,
        }}
      >
        <Tabs
          value={statusFilter}
          onChange={(_, val) => onStatusFilterChange(val)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ flexShrink: 0 }}
        >
          <Tab
            value="ALL"
            label={`Все (${stats.total})`}
            sx={{ textTransform: "none", fontWeight: 600 }}
          />
          <Tab
            value="ACTIVE"
            label={`Открытые (${stats.active})`}
            sx={{ textTransform: "none", fontWeight: 600 }}
          />
          <Tab
            value="CLOSED"
            label={`Закрытые (${stats.closed})`}
            sx={{ textTransform: "none", fontWeight: 600 }}
          />
        </Tabs>

        <Grid
          container
          spacing={1.25}
          sx={{
            width: { xs: "100%", lg: "auto" },
            flex: { lg: "0 1 920px" },
            alignItems: "center",
          }}
        >
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Autocomplete
              size="small"
              fullWidth
              options={vehicles}
              value={selectedVehicle}
              onChange={(_, newValue) =>
                onVehicleFilterChange(newValue ? String(newValue.id) : "")
              }
              getOptionLabel={(v) =>
                `${v.brandModel || ""} (${v.licensePlate || ""})`.trim()
              }
              isOptionEqualToValue={(opt, val) =>
                String(opt.id) === String(val.id)
              }
              noOptionsText="Машины не найдены"
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Машина"
                  placeholder="Начните вводить..."
                />
              )}
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
            <TextField
              type="month"
              size="small"
              fullWidth
              label="Месяц"
              value={monthFilter}
              onChange={(e) => onMonthFilterChange(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
            <ToggleButtonGroup
              size="small"
              exclusive
              fullWidth
              value={dateSort}
              onChange={(_, val: DateSortDirection | null) => {
                if (val) (onDateSortChange ?? setLocalDateSort)(val);
              }}
              aria-label="Сортировка по дате"
              sx={{ height: 40 }}
            >
              <ToggleButton
                value="desc"
                sx={{ textTransform: "none", px: 1, fontSize: "0.78rem" }}
              >
                <ArrowDownwardIcon sx={{ fontSize: 15, mr: 0.4 }} />
                Новые
              </ToggleButton>
              <ToggleButton
                value="asc"
                sx={{ textTransform: "none", px: 1, fontSize: "0.78rem" }}
              >
                <ArrowUpwardIcon sx={{ fontSize: 15, mr: 0.4 }} />
                Старые
              </ToggleButton>
            </ToggleButtonGroup>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
              <TextField
                size="small"
                fullWidth
                placeholder="Поиск..."
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" color="action" />
                      </InputAdornment>
                    ),
                    endAdornment: searchQuery ? (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          onClick={() => onSearchQueryChange("")}
                        >
                          <ClearIcon fontSize="small" />
                        </IconButton>
                      </InputAdornment>
                    ) : undefined,
                  },
                }}
              />

              {(vehicleFilter || monthFilter) && (
                <Button
                  size="small"
                  onClick={() => {
                    onVehicleFilterChange("");
                    onMonthFilterChange("");
                  }}
                  sx={{ textTransform: "none", flexShrink: 0 }}
                >
                  Сбросить
                </Button>
              )}
            </Box>
          </Grid>
        </Grid>
      </Box>

      <CardContent sx={{ p: { xs: 1.5, sm: 2.5 } }}>
        {Boolean(downloadError) && (
          <CopyableErrorAlert
            error={downloadError}
            fallbackMessage="Не удалось скачать файл путевого листа"
            frontendWhere="WaybillsList.tsx -> handleDownload (выгрузка Excel/PDF)"
            onClose={() => setDownloadError(null)}
            sx={{ mb: 2 }}
          />
        )}

        {sortedWaybills.length === 0 ? (
          <Box sx={{ textAlign: "center", py: 5 }}>
            <Typography variant="body1" color="text.secondary" gutterBottom>
              {hasActiveFilters
                ? "Путевые листы не найдены"
                : "Путевых листов пока нет"}
            </Typography>
            {!hasActiveFilters && (
              <Button
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={onOpenCreate}
                sx={{ mt: 1, textTransform: "none" }}
              >
                Создать путевой лист
              </Button>
            )}
          </Box>
        ) : (
          <>
            <Box
              sx={{
                display: { xs: "grid", md: "none" },
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" },
                gap: 1.5,
              }}
            >
              {sortedWaybills.map((wb) => {
                const st = STATUS_CONFIG[wb.status] || STATUS_CONFIG.CREATED;
                const isClosed = wb.status === "CLOSED";
                const trailersList = getWaybillTrailers(wb);
                const distance =
                  wb.telemetry?.startOdometer != null &&
                  wb.telemetry?.endOdometer != null
                    ? wb.telemetry.endOdometer - wb.telemetry.startOdometer
                    : null;
                const closedAtValue = wb.actualEndAt;
                const seriesAndAccounting = formatSeriesAndAccounting(
                  wb.series,
                  wb.accountingNumber,
                );

                return (
                  <Card
                    key={wb.id}
                    variant="outlined"
                    sx={{
                      borderRadius: 2,
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                    }}
                  >
                    <CardContent sx={{ p: 1.75, "&:last-child": { pb: 1.75 } }}>
                      <Box
                        sx={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 1,
                          mb: 1,
                        }}
                      >
                        <Box>
                          <Typography
                            variant="subtitle1"
                            sx={{ fontWeight: 700, lineHeight: 1.2 }}
                          >
                            {formatWaybillNumberLabel(wb.waybillNumber)}
                          </Typography>
                          {seriesAndAccounting && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block" }}
                            >
                              {seriesAndAccounting}
                            </Typography>
                          )}
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: "block" }}
                          >
                            Дата: {formatDate(wb.issueDate)}
                          </Typography>
                          {isClosed && closedAtValue && (
                            <Typography
                              variant="caption"
                              color="success.main"
                              sx={{ display: "block" }}
                            >
                              Закрыт: {formatDateTime(closedAtValue)}
                            </Typography>
                          )}
                        </Box>

                        <Chip
                          label={st.label}
                          color={st.color}
                          size="small"
                          sx={{ fontWeight: 600, flexShrink: 0 }}
                        />
                      </Box>

                      {(() => {
                        const editors = filterOtherEditors(
                          editingPresenceByWaybillId[wb.id],
                        );
                        if (editors.length === 0) return null;
                        return (
                          <Chip
                            size="small"
                            color="warning"
                            variant="outlined"
                            label={`Редактирует: ${formatEditorsLabel(editors)}`}
                            sx={{ mt: 0.75, fontWeight: 600 }}
                          />
                        );
                      })()}

                      <Divider sx={{ my: 1 }} />

                      <Stack spacing={0.75}>
                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {wb.vehicle?.brandModel} ({wb.vehicle?.licensePlate}
                            )
                          </Typography>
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
                        </Box>

                        <Typography variant="body2" color="text.secondary">
                          Вод.:{" "}
                          <Box
                            component="span"
                            sx={{ color: "text.primary", fontWeight: 500 }}
                          >
                            {wb.driver?.fullName || "—"}
                          </Box>
                        </Typography>

                        <Box>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: "block" }}
                          >
                            Маршрут: {formatRoutePointLabel(wb.route?.from)} →{" "}
                            {formatRoutePointLabel(wb.route?.to)}
                          </Typography>
                          {wb.cargoDescription && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block" }}
                            >
                              Груз: {wb.cargoDescription}
                            </Typography>
                          )}
                          {wb.isDangerousCargo && (
                            <Chip
                              label="Опасный груз"
                              color="error"
                              size="small"
                              variant="outlined"
                              sx={{ mt: 0.5, height: 20, fontWeight: 600 }}
                            />
                          )}
                        </Box>

                        <Box sx={{ pt: 0.25 }}>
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
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: "block" }}
                          >
                            Топл.: {wb.telemetry?.fuelStart ?? "—"} л →{" "}
                            {wb.telemetry?.fuelEnd ?? "—"} л
                          </Typography>
                        </Box>
                      </Stack>

                      <Divider sx={{ my: 1.25 }} />

                      <Box
                        sx={{
                          display: "flex",
                          flexWrap: "wrap",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 0.75,
                        }}
                      >
                        <Button
                          size="small"
                          variant="outlined"
                          color={isClosed ? "warning" : "success"}
                          onClick={() => onOpenClose(wb)}
                          sx={{ textTransform: "none" }}
                        >
                          {isClosed ? "Заправки" : "Закрыть"}
                        </Button>

                        <Stack direction="row" spacing={0.5}>
                          <Tooltip title="Редактировать">
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => onOpenEdit(wb)}
                            >
                              <EditIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Копировать">
                            <IconButton
                              size="small"
                              color="secondary"
                              onClick={() => onOpenCopy(wb)}
                            >
                              <ContentCopyIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="История изменений">
                            <IconButton
                              size="small"
                              onClick={() =>
                                setHistoryTarget({
                                  id: wb.id,
                                  waybillNumber: wb.waybillNumber,
                                })
                              }
                            >
                              <HistoryIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {renderDownloadButton(wb)}
                          <Tooltip title="Удалить">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => onDelete(wb.id, wb.waybillNumber)}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </Box>
                    </CardContent>
                  </Card>
                );
              })}
            </Box>

            <TableContainer
              component={Paper}
              variant="outlined"
              sx={{
                borderRadius: 2,
                display: { xs: "none", md: "block" },
                width: "100%",
                overflowX: "auto",
              }}
            >
              <Table size="small" sx={{ width: "100%", tableLayout: "auto" }}>
                <TableHead sx={{ bgcolor: "grey.50" }}>
                  <TableRow>
                    <TableCell
                      sx={{ fontWeight: 700 }}
                      sortDirection={dateSort}
                    >
                      <TableSortLabel
                        active
                        direction={dateSort}
                        onClick={handleToggleTableSort}
                      >
                        № / Дата
                      </TableSortLabel>
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Сотрудники</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Транспорт</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>
                      Маршрут / Груз
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>
                      Одометр / ГСМ
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Статус</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      Действия
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sortedWaybills.map((wb) => {
                    const st =
                      STATUS_CONFIG[wb.status] || STATUS_CONFIG.CREATED;
                    const isClosed = wb.status === "CLOSED";
                    const trailersList = getWaybillTrailers(wb);
                    const distance =
                      wb.telemetry?.startOdometer != null &&
                      wb.telemetry?.endOdometer != null
                        ? wb.telemetry.endOdometer - wb.telemetry.startOdometer
                        : null;
                    const closedAtValue = wb.actualEndAt;
                    const seriesAndAccounting = formatSeriesAndAccounting(
                      wb.series,
                      wb.accountingNumber,
                    );

                    return (
                      <TableRow key={wb.id} hover>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {formatWaybillNumberLabel(wb.waybillNumber)}
                          </Typography>
                          {seriesAndAccounting && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block" }}
                            >
                              {seriesAndAccounting}
                            </Typography>
                          )}
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: "block" }}
                          >
                            {formatDate(wb.issueDate)}
                          </Typography>
                          {isClosed && closedAtValue && (
                            <Typography
                              variant="caption"
                              color="success.main"
                              sx={{ display: "block" }}
                            >
                              Закрыт: {formatDateTime(closedAtValue)}
                            </Typography>
                          )}
                        </TableCell>

                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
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
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {wb.vehicle?.brandModel} ({wb.vehicle?.licensePlate}
                            )
                          </Typography>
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
                        </TableCell>

                        <TableCell>
                          <Typography
                            variant="caption"
                            sx={{ display: "block" }}
                          >
                            {formatRoutePointLabel(wb.route?.from)} →{" "}
                            {formatRoutePointLabel(wb.route?.to)}
                          </Typography>
                          {wb.cargoDescription && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block" }}
                            >
                              {wb.cargoDescription}
                            </Typography>
                          )}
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
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: "block" }}
                          >
                            Топл.: {wb.telemetry?.fuelStart ?? "—"} л →{" "}
                            {wb.telemetry?.fuelEnd ?? "—"} л
                          </Typography>
                          {wb.refuelingSummary &&
                            (wb.refuelingSummary.totalFuelLiters > 0 ||
                              wb.refuelingSummary.totalAdblueLiters > 0) && (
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
                          <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
                            <Chip
                              label={st.label}
                              color={st.color}
                              size="small"
                              sx={{ fontWeight: 600 }}
                            />
                            {(() => {
                              const editors = filterOtherEditors(
                                editingPresenceByWaybillId[wb.id],
                              );
                              if (editors.length === 0) return null;
                              return (
                                <Chip
                                  label={`Редактирует: ${formatEditorsLabel(editors)}`}
                                  color="warning"
                                  variant="outlined"
                                  size="small"
                                  sx={{ fontWeight: 600 }}
                                />
                              );
                            })()}
                          </Stack>
                        </TableCell>

                        <TableCell align="right">
                          <Stack
                            direction="row"
                            spacing={0.5}
                            sx={{ justifyContent: "flex-end" }}
                          >
                            <Tooltip title="Редактировать">
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => onOpenEdit(wb)}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Копировать">
                              <IconButton
                                size="small"
                                color="secondary"
                                onClick={() => onOpenCopy(wb)}
                              >
                                <ContentCopyIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="История изменений">
                              <IconButton
                                size="small"
                                onClick={() =>
                                  setHistoryTarget({
                                    id: wb.id,
                                    waybillNumber: wb.waybillNumber,
                                  })
                                }
                              >
                                <HistoryIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Button
                              size="small"
                              variant="outlined"
                              color={isClosed ? "warning" : "success"}
                              onClick={() => onOpenClose(wb)}
                              sx={{ textTransform: "none" }}
                            >
                              {isClosed ? "Заправки" : "Закрыть"}
                            </Button>
                            {renderDownloadButton(wb)}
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

            {isServerPaginated && (
              <TablePagination
                component="div"
                count={totalItems ?? waybills.length}
                page={Math.max(0, page - 1)}
                onPageChange={(_, newPage) => onPageChange?.(newPage + 1)}
                rowsPerPage={pageSize}
                onRowsPerPageChange={(e) =>
                  onPageSizeChange?.(Number(e.target.value))
                }
                rowsPerPageOptions={[25, 50, 100, { label: "Все", value: -1 }]}
                labelRowsPerPage="На странице:"
                labelDisplayedRows={({ from, to, count }) =>
                  `${from}–${to} из ${count !== -1 ? count : `более ${to}`}`
                }
              />
            )}
          </>
        )}
      </CardContent>

      <Menu
        anchorEl={menuAnchor?.el ?? null}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <MenuItem
          onClick={() =>
            menuAnchor && void handleDownload(menuAnchor.wb, "pdf")
          }
        >
          <ListItemIcon>
            <PictureAsPdfIcon fontSize="small" color="error" />
          </ListItemIcon>
          <ListItemText>Скачать PDF (.pdf)</ListItemText>
        </MenuItem>
        <MenuItem
          onClick={() =>
            menuAnchor && void handleDownload(menuAnchor.wb, "xlsx")
          }
        >
          <ListItemIcon>
            <TableChartIcon fontSize="small" color="success" />
          </ListItemIcon>
          <ListItemText>Скачать Excel (.xlsx)</ListItemText>
        </MenuItem>
      </Menu>

      <WaybillHistoryDialog
        open={Boolean(historyTarget)}
        waybillId={historyTarget?.id ?? null}
        waybillNumber={historyTarget?.waybillNumber ?? null}
        onClose={() => setHistoryTarget(null)}
      />
    </Card>
  );
}
