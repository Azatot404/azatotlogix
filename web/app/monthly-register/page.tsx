"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  CircularProgress,
  Container,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import PrintIcon from "@mui/icons-material/Print";
import FileDownloadIcon from "@mui/icons-material/FileDownload";
import DirectionsCarIcon from "@mui/icons-material/DirectionsCar";
import {
  EmployeeOption,
  MonthlyRegisterReport,
  MonthlyRegisterRow,
  PositionOption,
  TankOption,
  VehicleOption,
  downloadMonthlyRegisterExcel,
  fetchEmployees,
  fetchMonthlyRegisterReport,
  fetchPositions,
  fetchVehicles,
  updateWaybillTankConsumption,
} from "./monthlyRegisterApi";

const MSK_TIME_ZONE = "Europe/Moscow";
const COLUMN_NUMBERS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
];
const DEFAULT_MONTH = "2026-11";

const gridBorder = "1px solid #1a1a1a";
const doubleTopBorder = "3px double #1a1a1a";
const doubleBottomBorder = "3px double #1a1a1a";

interface SignerState {
  roleTitle: string;
  employeeId: string;
  fioText: string;
}

const MONTHS_GENITIVE = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

const mskDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: MSK_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function getMskNowParts(date: Date = new Date()) {
  const parts = mskDateFormatter.formatToParts(date);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value || "00";
  return {
    year: get("year"),
    month: get("month").padStart(2, "0"),
    day: get("day").padStart(2, "0"),
  };
}

function formatNum(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) {
    return "";
  }
  return Number(val).toLocaleString("ru-RU", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatIntOrNum(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) {
    return "";
  }
  const n = Number(val);
  return Number.isInteger(n)
    ? n.toLocaleString("ru-RU")
    : n.toLocaleString("ru-RU", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
}

function formatEmployeeFullName(emp: EmployeeOption): string {
  return [emp.lastName, emp.firstName, emp.middleName]
    .map((s) => (s || "").trim())
    .filter(Boolean)
    .join(" ");
}

function employeeHasPosition(emp: EmployeeOption, roleTitle: string): boolean {
  const target = roleTitle.trim().toLowerCase();
  if (!target) return true;
  const titles: string[] = [];
  if (Array.isArray(emp.positions)) {
    for (const p of emp.positions) {
      if (p?.title) titles.push(p.title.trim().toLowerCase());
    }
  }
  if (emp.position?.title) {
    titles.push(emp.position.title.trim().toLowerCase());
  }
  return titles.includes(target);
}

function formatEmployeeByLastNameLabel(emp: EmployeeOption): string {
  const full = formatEmployeeFullName(emp);
  const pos = emp.position?.title || emp.positions?.[0]?.title;
  return pos ? `${full} — ${pos}` : full;
}

function formatReportDateRu(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return '"___" ____________ 20___ г.';
  }
  const [y, m, d] = isoDate.split("-");
  const monthIdx = Number(m) - 1;
  const monthLabel = MONTHS_GENITIVE[monthIdx] || m;
  return `«${d}» ${monthLabel} ${y} г.`;
}

function formatTankOptionLabel(tank: TankOption): string {
  const base = tank.name || `Бак ${tank.tankNumber}`;
  return tank.fuelTypeName ? `${base} (${tank.fuelTypeName})` : base;
}

export default function MonthlyVehicleReportsPage() {
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [positions, setPositions] = useState<PositionOption[]>([]);

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [selectedTankId, setSelectedTankId] = useState<string>("");
  const [selectedMonth, setSelectedMonth] = useState<string>(DEFAULT_MONTH);
  const [reportDate, setReportDate] = useState<string>("");

  const [preparedBy, setPreparedBy] = useState<SignerState>({
    roleTitle: "",
    employeeId: "",
    fioText: "",
  });
  const [checkedBy, setCheckedBy] = useState<SignerState>({
    roleTitle: "",
    employeeId: "",
    fioText: "",
  });
  const [acceptedBy, setAcceptedBy] = useState<SignerState>({
    roleTitle: "",
    employeeId: "",
    fioText: "",
  });

  const [report, setReport] = useState<MonthlyRegisterReport | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [savingRateKey, setSavingRateKey] = useState<string | null>(null);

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

  const selectedVehicle = useMemo(
    () =>
      vehicles.find((v) => String(v.id) === String(selectedVehicleId)) || null,
    [vehicles, selectedVehicleId],
  );

  const availableTanks = useMemo<TankOption[]>(() => {
    if (
      Array.isArray(report?.availableTanks) &&
      report.availableTanks.length > 0
    ) {
      return report.availableTanks;
    }
    if (
      Array.isArray(report?.vehicle?.tanks) &&
      report.vehicle.tanks.length > 0
    ) {
      return report.vehicle.tanks;
    }
    if (
      Array.isArray(selectedVehicle?.tanks) &&
      selectedVehicle.tanks.length > 0
    ) {
      return selectedVehicle.tanks;
    }
    return [];
  }, [report, selectedVehicle]);

  const sortedEmployeesByLastName = useMemo(() => {
    return [...employees].sort((a, b) =>
      (a.lastName || "").localeCompare(b.lastName || "", "ru", {
        sensitivity: "base",
      }),
    );
  }, [employees]);

  const positionOptions = useMemo(() => {
    return positions.map((p) => (p.title || "").trim()).filter(Boolean);
  }, [positions]);

  const loadReport = async (
    vehicleId: string,
    month: string,
    tankId: string = "",
  ) => {
    if (!vehicleId || !month) return;
    setReportLoading(true);
    try {
      const data = await fetchMonthlyRegisterReport({
        vehicleId,
        month,
        tankId: tankId || null,
      });
      setReport(data);
      setRateDrafts({});
    } catch (err: any) {
      setReport(null);
      showToast(err?.message || "Ошибка при загрузке отчёта", "error");
    } finally {
      setReportLoading(false);
    }
  };

  const handleSaveTankRate = async (
    waybillId: string,
    tankId: string,
    rawValue: string,
    currentEffective: number | null,
    isCurrentlyCustom: boolean,
  ) => {
    const key = `${waybillId}:${tankId}`;
    const trimmed = rawValue.trim().replace(",", ".");

    let nextVal: number | null = null;
    if (trimmed !== "") {
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed) || parsed < 0) {
        showToast("Норма расхода должна быть неотрицательным числом", "error");
        setRateDrafts((prev) => {
          const copy = { ...prev };
          delete copy[key];
          return copy;
        });
        return;
      }
      nextVal = Number(parsed.toFixed(2));
    }

    const unchanged =
      nextVal === null
        ? !isCurrentlyCustom
        : currentEffective !== null &&
          Math.abs(nextVal - currentEffective) < 0.001 &&
          isCurrentlyCustom;

    if (unchanged) {
      setRateDrafts((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
      return;
    }

    setSavingRateKey(key);
    try {
      await updateWaybillTankConsumption({
        waybillId,
        tankId,
        fuelConsumption: nextVal,
      });
      await loadReport(selectedVehicleId, selectedMonth, selectedTankId);
      showToast(
        nextVal === null
          ? "Норма расхода сброшена к базовой"
          : `Норма расхода обновлена: ${nextVal} л/100км`,
      );
    } catch (err: any) {
      showToast(
        err?.message || "Не удалось обновить норму расхода топлива",
        "error",
      );
      setRateDrafts((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    } finally {
      setSavingRateKey(null);
    }
  };

  const renderRateCell = (row: MonthlyRegisterRow) => {
    const tankRates = Array.isArray(row.tankRates) ? row.tankRates : [];

    if (tankRates.length === 0) {
      return formatNum(row.fuelConsumptionRate);
    }

    const isMultiTankView = tankRates.length > 1;

    return (
      <>
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 0.4,
            "@media print": { display: "none" },
          }}
        >
          {tankRates.map((tr) => {
            const key = `${row.waybillId}:${tr.tankId}`;
            const displayVal =
              rateDrafts[key] !== undefined
                ? rateDrafts[key]
                : tr.fuelConsumption !== null
                  ? String(tr.fuelConsumption)
                  : "";
            const isSaving = savingRateKey === key;

            return (
              <Box
                key={tr.tankId}
                sx={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 0.35,
                }}
              >
                {isMultiTankView && (
                  <Typography
                    component="span"
                    sx={{
                      fontSize: 10,
                      color: "#555",
                      whiteSpace: "nowrap",
                    }}
                    title={tr.tankName}
                  >
                    Б{tr.tankNumber}:
                  </Typography>
                )}
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Норма расхода ПЛ ${row.waybillNumber} ${tr.tankName}`}
                  disabled={isSaving}
                  value={displayVal}
                  placeholder={
                    tr.defaultFuelConsumption != null
                      ? String(tr.defaultFuelConsumption)
                      : "—"
                  }
                  title={
                    tr.isCustom
                      ? `Индивидуальная норма (базовая: ${tr.defaultFuelConsumption ?? "—"} л/100км). Очистите поле для сброса.`
                      : `Базовая норма: ${tr.defaultFuelConsumption ?? "—"} л/100км. Введите число и нажмите Enter для изменения.`
                  }
                  onChange={(e) =>
                    setRateDrafts((prev) => ({
                      ...prev,
                      [key]: e.target.value,
                    }))
                  }
                  onBlur={(e) => {
                    if (rateDrafts[key] !== undefined) {
                      void handleSaveTankRate(
                        row.waybillId,
                        tr.tankId,
                        e.target.value,
                        tr.fuelConsumption,
                        tr.isCustom,
                      );
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.currentTarget.blur();
                    } else if (e.key === "Escape") {
                      setRateDrafts((prev) => {
                        const copy = { ...prev };
                        delete copy[key];
                        return copy;
                      });
                      e.currentTarget.blur();
                    }
                  }}
                  style={{
                    width: isMultiTankView ? 48 : 58,
                    textAlign: "center",
                    fontSize: 12,
                    padding: "2px 4px",
                    border: tr.isCustom
                      ? "1px solid #ed6c02"
                      : "1px solid #c4c4c4",
                    borderRadius: 4,
                    backgroundColor: tr.isCustom ? "#fff8e1" : "#ffffff",
                    color: "#111111",
                    fontWeight: tr.isCustom ? 700 : 400,
                  }}
                />
                {tr.isCustom && (
                  <button
                    type="button"
                    disabled={isSaving}
                    title={`Сбросить к базовой (${tr.defaultFuelConsumption ?? "—"})`}
                    onClick={() =>
                      void handleSaveTankRate(
                        row.waybillId,
                        tr.tankId,
                        "",
                        tr.fuelConsumption,
                        tr.isCustom,
                      )
                    }
                    style={{
                      border: "none",
                      background: "transparent",
                      color: "#ed6c02",
                      cursor: "pointer",
                      padding: "0 2px",
                      fontSize: 12,
                      lineHeight: 1,
                    }}
                  >
                    ↺
                  </button>
                )}
              </Box>
            );
          })}
        </Box>
        <Box
          component="span"
          sx={{
            display: "none",
            "@media print": { display: "inline" },
          }}
        >
          {formatNum(row.fuelConsumptionRate)}
        </Box>
      </>
    );
  };

  useEffect(() => {
    let active = true;
    const nowMsk = getMskNowParts(new Date());
    const currentMonth = `${nowMsk.year}-${nowMsk.month}`;
    const todayIso = `${nowMsk.year}-${nowMsk.month}-${nowMsk.day}`;

    (async () => {
      try {
        const [vehList, empList, posList] = await Promise.all([
          fetchVehicles(),
          fetchEmployees().catch(() => [] as EmployeeOption[]),
          fetchPositions().catch(() => [] as PositionOption[]),
        ]);
        if (!active) return;
        setVehicles(vehList);
        setEmployees(empList);
        setPositions(posList);
        setSelectedMonth(currentMonth);
        setReportDate(todayIso);

        if (vehList.length > 0) {
          const firstId = String(vehList[0].id);
          setSelectedVehicleId(firstId);
          setSelectedTankId("");
          await loadReport(firstId, currentMonth, "");
        }
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || "Ошибка подключения к бэкенду");
      } finally {
        if (active) setInitialLoading(false);
      }
    })();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleVehicleChange = async (newValue: VehicleOption | null) => {
    const nextId = newValue ? String(newValue.id) : "";
    setSelectedVehicleId(nextId);
    setSelectedTankId("");
    if (nextId && selectedMonth) {
      await loadReport(nextId, selectedMonth, "");
    } else {
      setReport(null);
    }
  };

  const handleTankChange = async (nextTankId: string) => {
    setSelectedTankId(nextTankId);
    if (selectedVehicleId && selectedMonth) {
      await loadReport(selectedVehicleId, selectedMonth, nextTankId);
    }
  };

  const handleMonthChange = async (nextMonth: string) => {
    setSelectedMonth(nextMonth);
    if (selectedVehicleId && /^\d{4}-\d{2}$/.test(nextMonth)) {
      await loadReport(selectedVehicleId, nextMonth, selectedTankId);
    }
  };

  const handleExportExcel = async () => {
    if (!selectedVehicleId || !selectedMonth) return;
    setExporting(true);
    try {
      const fileName = await downloadMonthlyRegisterExcel({
        vehicleId: selectedVehicleId,
        month: selectedMonth,
        tankId: selectedTankId || null,
        extraBlankRows: 0,
        reportDate,
        preparedRole: preparedBy.roleTitle,
        preparedName: preparedBy.fioText,
        checkedRole: checkedBy.roleTitle,
        checkedName: checkedBy.fioText,
        acceptedRole: acceptedBy.roleTitle,
        acceptedName: acceptedBy.fioText,
      });
      showToast(`Файл ${fileName} скачан`);
    } catch (err: any) {
      showToast(err?.message || "Ошибка при выгрузке Excel", "error");
    } finally {
      setExporting(false);
    }
  };

  const handleRoleChange = (
    setter: React.Dispatch<React.SetStateAction<SignerState>>,
    nextRole: string,
  ) => {
    setter((prev) => {
      const currentEmp = sortedEmployeesByLastName.find(
        (e) => String(e.id) === String(prev.employeeId),
      );
      const keepEmp = currentEmp && employeeHasPosition(currentEmp, nextRole);
      return {
        roleTitle: nextRole,
        employeeId: keepEmp ? prev.employeeId : "",
        fioText: keepEmp ? prev.fioText : "",
      };
    });
  };

  const handleSignerEmployeeSelect = (
    setter: React.Dispatch<React.SetStateAction<SignerState>>,
    emp: EmployeeOption | null,
  ) => {
    if (!emp) {
      setter((prev) => ({ ...prev, employeeId: "", fioText: "" }));
      return;
    }
    const fullName = formatEmployeeFullName(emp);
    const empPos = emp.position?.title || emp.positions?.[0]?.title || "";
    setter((prev) => ({
      roleTitle: prev.roleTitle || empPos,
      employeeId: String(emp.id),
      fioText: fullName,
    }));
  };

  const renderSignerBlock = (
    heading: string,
    state: SignerState,
    setter: React.Dispatch<React.SetStateAction<SignerState>>,
    marginBottom = 2,
  ) => {
    const filteredEmployees = sortedEmployeesByLastName.filter((emp) =>
      employeeHasPosition(emp, state.roleTitle),
    );

    const selectedEmp =
      sortedEmployeesByLastName.find(
        (e) => String(e.id) === String(state.employeeId),
      ) || null;

    const formattedDate = formatReportDateRu(reportDate);

    return (
      <Box sx={{ mb: marginBottom }}>
        <Typography sx={{ fontSize: 13, mb: 0.75 }}>{heading}</Typography>

        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1.5}
          sx={{ mb: 1, "@media print": { display: "none" } }}
        >
          <Autocomplete
            size="small"
            options={positionOptions}
            value={state.roleTitle || null}
            onChange={(_, val) => handleRoleChange(setter, val || "")}
            noOptionsText="Должности не найдены"
            sx={{ flex: 1, minWidth: 200 }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Должность (профессия)"
                placeholder="Выберите должность..."
              />
            )}
          />

          <Autocomplete
            size="small"
            options={filteredEmployees}
            value={selectedEmp}
            onChange={(_, val) => handleSignerEmployeeSelect(setter, val)}
            getOptionLabel={(emp) => formatEmployeeByLastNameLabel(emp)}
            filterOptions={(options, { inputValue }) => {
              const q = inputValue.trim().toLowerCase();
              if (!q) return options;
              return options.filter((o) => {
                const last = (o.lastName || "").toLowerCase();
                const full = formatEmployeeFullName(o).toLowerCase();
                return (
                  last.startsWith(q) || last.includes(q) || full.includes(q)
                );
              });
            }}
            isOptionEqualToValue={(opt, val) =>
              String(opt.id) === String(val.id)
            }
            noOptionsText="Сотрудники не найдены"
            sx={{ flex: 1.4, minWidth: 240 }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="ФИО (поиск по фамилии)"
                placeholder="Начните вводить фамилию..."
              />
            )}
          />
        </Stack>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              md: "1.4fr 0.8fr 1.3fr 1.1fr",
            },
            gap: { xs: 1.5, md: 3 },
            alignItems: "end",
          }}
        >
          <Box>
            <Box
              sx={{
                borderBottom: "1px solid #1a1a1a",
                minHeight: 18,
                textAlign: "center",
                fontSize: 13,
              }}
            >
              {state.roleTitle}
            </Box>
            <Typography
              align="center"
              sx={{ fontSize: 10, color: "#444", mt: 0.25 }}
            >
              (должность)
            </Typography>
          </Box>

          <Box>
            <Box sx={{ borderBottom: "1px solid #1a1a1a", height: 18 }} />
            <Typography
              align="center"
              sx={{ fontSize: 10, color: "#444", mt: 0.25 }}
            >
              (подпись)
            </Typography>
          </Box>

          <Box>
            <Box
              sx={{
                borderBottom: "1px solid #1a1a1a",
                minHeight: 18,
                textAlign: "center",
                fontSize: 13,
              }}
            >
              {state.fioText}
            </Box>
            <Typography
              align="center"
              sx={{ fontSize: 10, color: "#444", mt: 0.25 }}
            >
              (расшифровка подписи)
            </Typography>
          </Box>

          <Box sx={{ whiteSpace: "nowrap", pb: 1.8 }}>{formattedDate}</Box>
        </Box>
      </Box>
    );
  };

  if (initialLoading) {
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
      <Container maxWidth="lg" sx={{ mt: 4 }}>
        <Alert severity="error">
          Ошибка: {error}. Убедитесь, что бэкенд запущен на порту 5001.
        </Alert>
      </Container>
    );
  }

  const vehicleBrand =
    report?.vehicle?.brandModel || selectedVehicle?.brandModel || "";
  const vehiclePlate =
    report?.vehicle?.licensePlate || selectedVehicle?.licensePlate || "";
  const periodDayFrom = report?.period?.dayFrom || "01";
  const periodDayTo = report?.period?.dayTo || "31";
  const periodMonthName = report?.monthName || "";
  const periodYear = report?.year ? String(report.year) : "";
  const activeTankLabel = report?.tank
    ? formatTankOptionLabel(report.tank)
    : "";

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 2, md: 4 } }}>
      <Card
        variant="outlined"
        sx={{
          borderRadius: 2,
          mb: 3,
          "@media print": { display: "none" },
        }}
      >
        <CardContent>
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={2}
            sx={{
              alignItems: { xs: "stretch", md: "center" },
              justifyContent: "space-between",
            }}
          >
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={2}
              sx={{
                flex: 1,
                alignItems: { xs: "stretch", sm: "center" },
                flexWrap: "wrap",
              }}
            >
              <Autocomplete
                size="small"
                options={vehicles}
                value={selectedVehicle}
                onChange={(_, val) => void handleVehicleChange(val)}
                getOptionLabel={(v) =>
                  `${v.brandModel || "Без названия"} (${v.licensePlate || "—"})`.trim()
                }
                isOptionEqualToValue={(opt, val) =>
                  String(opt.id) === String(val.id)
                }
                noOptionsText="Машины не найдены"
                sx={{ minWidth: { xs: "100%", sm: 260 } }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Автомобиль"
                    placeholder="Выберите машину..."
                  />
                )}
              />

              <FormControl
                size="small"
                sx={{ minWidth: { xs: "100%", sm: 210 } }}
                disabled={!selectedVehicleId}
              >
                <InputLabel id="tank-select-label">Бак</InputLabel>
                <Select
                  labelId="tank-select-label"
                  label="Бак"
                  value={selectedTankId}
                  onChange={(e) =>
                    void handleTankChange(String(e.target.value))
                  }
                >
                  <MenuItem value="">Все баки</MenuItem>
                  {availableTanks.map((tank) => (
                    <MenuItem key={tank.id} value={String(tank.id)}>
                      {formatTankOptionLabel(tank)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              <TextField
                type="month"
                size="small"
                label="Месяц отчёта"
                value={selectedMonth}
                onChange={(e) => void handleMonthChange(e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: { xs: "100%", sm: 170 } }}
              />

              <TextField
                type="date"
                size="small"
                label="Дата отчёта"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: { xs: "100%", sm: 175 } }}
              />
            </Stack>

            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
              <Button
                variant="outlined"
                startIcon={
                  reportLoading ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : (
                    <RefreshIcon />
                  )
                }
                disabled={!selectedVehicleId || reportLoading}
                onClick={() =>
                  void loadReport(
                    selectedVehicleId,
                    selectedMonth,
                    selectedTankId,
                  )
                }
                sx={{ textTransform: "none", whiteSpace: "nowrap" }}
              >
                Обновить
              </Button>
              <Button
                variant="outlined"
                startIcon={
                  exporting ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : (
                    <FileDownloadIcon />
                  )
                }
                disabled={!report || exporting}
                onClick={() => void handleExportExcel()}
                sx={{ textTransform: "none", whiteSpace: "nowrap" }}
              >
                Скачать Excel
              </Button>
              <Button
                variant="contained"
                startIcon={<PrintIcon />}
                disabled={!report}
                onClick={() => window.print()}
                sx={{ textTransform: "none", whiteSpace: "nowrap" }}
              >
                Печать
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      <Box
        sx={{
          bgcolor: "#ffffff",
          color: "#111111",
          p: { xs: 2, md: 3.5 },
          border: "1px solid #d0d7de",
          borderRadius: 1,
          "@media print": {
            p: 0,
            border: "none",
            borderRadius: 0,
          },
        }}
      >
        {!selectedVehicleId ? (
          <Box sx={{ textAlign: "center", py: 6 }}>
            <DirectionsCarIcon
              sx={{ fontSize: 40, color: "text.disabled", mb: 1 }}
            />
            <Typography variant="body1" color="text.secondary">
              Выберите автомобиль для формирования отчёта-реестра за месяц
            </Typography>
          </Box>
        ) : reportLoading && !report ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
            <CircularProgress />
          </Box>
        ) : !report ? (
          <Box sx={{ textAlign: "center", py: 6 }}>
            <Typography variant="body1" color="text.secondary">
              Нет данных для отображения
            </Typography>
          </Box>
        ) : (
          <>
            <Box sx={{ mb: 2, px: { xs: 0, md: 6 } }}>
              <Box
                sx={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  gap: 2,
                  mb: 1,
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "baseline",
                    flex: "1 1 420px",
                    minWidth: 0,
                  }}
                >
                  <Typography
                    component="span"
                    sx={{ fontSize: 13, mr: 1, whiteSpace: "nowrap" }}
                  >
                    автомобиля
                  </Typography>
                  <Box
                    sx={{
                      flex: 1,
                      borderBottom: "1px solid #1a1a1a",
                      textAlign: "center",
                      fontWeight: 700,
                      fontStyle: "italic",
                      fontSize: 14,
                      px: 1,
                      minHeight: 20,
                    }}
                  >
                    {vehicleBrand}
                  </Box>
                </Box>

                <Box
                  sx={{
                    display: "flex",
                    alignItems: "baseline",
                    flex: "0 1 280px",
                    minWidth: 220,
                  }}
                >
                  <Typography
                    component="span"
                    sx={{ fontSize: 13, mr: 1, whiteSpace: "nowrap" }}
                  >
                    гос.рег.знак
                  </Typography>
                  <Box
                    sx={{
                      flex: 1,
                      borderBottom: "1px solid #1a1a1a",
                      textAlign: "center",
                      fontWeight: 700,
                      fontStyle: "italic",
                      fontSize: 14,
                      px: 1,
                      minHeight: 20,
                    }}
                  >
                    {vehiclePlate}
                  </Box>
                </Box>
              </Box>

              <Box
                sx={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "baseline",
                  justifyContent: "center",
                  gap: 1.5,
                  fontSize: 13,
                }}
              >
                <Typography component="span" sx={{ fontSize: 13 }}>
                  с
                </Typography>
                <Box
                  component="span"
                  sx={{
                    minWidth: 42,
                    textAlign: "center",
                    fontWeight: 700,
                    fontStyle: "italic",
                    fontSize: 14,
                  }}
                >
                  {periodDayFrom}
                </Box>
                <Typography component="span" sx={{ fontSize: 13 }}>
                  по
                </Typography>
                <Box
                  component="span"
                  sx={{
                    minWidth: 42,
                    textAlign: "center",
                    fontWeight: 700,
                    fontStyle: "italic",
                    fontSize: 14,
                  }}
                >
                  {periodDayTo}
                </Box>
                <Box
                  component="span"
                  sx={{
                    minWidth: 110,
                    textAlign: "center",
                    fontWeight: 700,
                    fontStyle: "italic",
                    fontSize: 14,
                  }}
                >
                  {periodMonthName}
                </Box>
                <Box
                  component="span"
                  sx={{
                    minWidth: 70,
                    borderBottom: "1px solid #1a1a1a",
                    textAlign: "center",
                    fontWeight: 700,
                    fontStyle: "italic",
                    fontSize: 14,
                    px: 1,
                  }}
                >
                  {periodYear}
                </Box>
                <Typography component="span" sx={{ fontSize: 13 }}>
                  г.
                </Typography>
                {activeTankLabel ? (
                  <Box
                    component="span"
                    sx={{
                      ml: 1,
                      fontWeight: 700,
                      fontStyle: "italic",
                      fontSize: 14,
                    }}
                  >
                    — {activeTankLabel}
                  </Box>
                ) : null}
              </Box>
            </Box>

            <TableContainer sx={{ overflowX: "auto" }}>
              <Table
                size="small"
                sx={{
                  borderCollapse: "collapse",
                  "& th, & td": {
                    border: gridBorder,
                    px: 0.75,
                    py: 0.5,
                    fontSize: 12,
                    lineHeight: 1.25,
                    color: "#111111",
                  },
                }}
              >
                <TableHead>
                  <TableRow>
                    <TableCell
                      rowSpan={2}
                      align="center"
                      sx={{ fontWeight: 500, width: 56 }}
                    >
                      Число месяца
                    </TableCell>
                    <TableCell
                      rowSpan={2}
                      align="center"
                      sx={{ fontWeight: 500, width: 92 }}
                    >
                      № путевого листа
                    </TableCell>
                    <TableCell
                      rowSpan={2}
                      align="center"
                      sx={{ fontWeight: 500, minWidth: 135 }}
                    >
                      Ф.И.О. водителя
                    </TableCell>
                    <TableCell
                      rowSpan={2}
                      align="center"
                      sx={{ fontWeight: 500, width: 74 }}
                    >
                      Табельный номер водителя
                    </TableCell>
                    <TableCell
                      colSpan={2}
                      align="center"
                      sx={{ fontWeight: 500 }}
                    >
                      Показание спидометра
                    </TableCell>
                    <TableCell
                      rowSpan={2}
                      align="center"
                      sx={{ fontWeight: 500, width: 84 }}
                    >
                      Общий пробег (км)
                    </TableCell>
                    <TableCell
                      rowSpan={2}
                      align="center"
                      sx={{ fontWeight: 500, width: 86 }}
                    >
                      Остаток топлива при выезде (кг.)
                    </TableCell>
                    <TableCell
                      rowSpan={2}
                      align="center"
                      sx={{ fontWeight: 500, width: 86 }}
                    >
                      Получено топлива (кг.)
                    </TableCell>
                    <TableCell
                      rowSpan={2}
                      align="center"
                      sx={{ fontWeight: 500, width: 92 }}
                    >
                      Остаток топлива при возвращении (кг.)
                    </TableCell>
                    <TableCell
                      rowSpan={2}
                      align="center"
                      sx={{ fontWeight: 500, width: 88 }}
                    >
                      Норма расхода (л/100км)
                    </TableCell>
                    <TableCell
                      colSpan={2}
                      align="center"
                      sx={{ fontWeight: 500 }}
                    >
                      Расход (литр, л.)
                    </TableCell>
                    <TableCell
                      colSpan={2}
                      align="center"
                      sx={{ fontWeight: 500 }}
                    >
                      Отклонение (литр, л.)
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    <TableCell
                      align="center"
                      sx={{ fontWeight: 500, width: 74 }}
                    >
                      Выезд из гаража
                    </TableCell>
                    <TableCell
                      align="center"
                      sx={{ fontWeight: 500, width: 76 }}
                    >
                      Возвращение в гараж
                    </TableCell>
                    <TableCell
                      align="center"
                      sx={{ fontWeight: 500, width: 78 }}
                    >
                      По норме
                    </TableCell>
                    <TableCell
                      align="center"
                      sx={{ fontWeight: 500, width: 78 }}
                    >
                      Фактически
                    </TableCell>
                    <TableCell
                      align="center"
                      sx={{ fontWeight: 500, width: 76 }}
                    >
                      Экономия
                    </TableCell>
                    <TableCell
                      align="center"
                      sx={{ fontWeight: 500, width: 76 }}
                    >
                      Перерасход
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    {COLUMN_NUMBERS.map((num) => (
                      <TableCell
                        key={num}
                        align="center"
                        sx={{ fontWeight: 700, py: 0.35 }}
                      >
                        {num}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>

                <TableBody>
                  {report.rows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={COLUMN_NUMBERS.length}
                        align="center"
                        sx={{ py: 3 }}
                      >
                        <Typography variant="body2" color="text.secondary">
                          Ничего нет
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    report.rows.map((row) => (
                      <TableRow key={row.waybillId} hover>
                      <TableCell align="center">
                        {row.dayOfMonth || ""}
                      </TableCell>
                      <TableCell align="center">
                        {row.accountingNumber || row.waybillNumber || ""}
                      </TableCell>
                      <TableCell align="center">
                        {row.driverShortName || row.driverFullName || ""}
                      </TableCell>
                      <TableCell align="center">
                        {row.driverTabNumber || ""}
                      </TableCell>
                      <TableCell align="center">
                        {formatIntOrNum(row.startOdometer)}
                      </TableCell>
                      <TableCell align="center">
                        {formatIntOrNum(row.endOdometer)}
                      </TableCell>
                      <TableCell align="center">
                        {formatIntOrNum(row.distanceKm)}
                      </TableCell>
                      <TableCell align="center">
                        {formatIntOrNum(row.fuelStart)}
                      </TableCell>
                      <TableCell align="center">
                        {formatIntOrNum(row.fuelReceived)}
                      </TableCell>
                      <TableCell align="center">
                        {formatIntOrNum(row.fuelEnd)}
                      </TableCell>
                      <TableCell align="center">
                        {renderRateCell(row)}
                      </TableCell>
                      <TableCell align="center">
                        {formatNum(row.fuelNormLiters)}
                      </TableCell>
                      <TableCell align="center">
                        {formatIntOrNum(row.fuelFactLiters)}
                      </TableCell>
                      <TableCell align="center">
                        {row.economyLiters !== null && row.economyLiters > 0
                          ? formatNum(row.economyLiters)
                          : ""}
                      </TableCell>
                      <TableCell align="center">
                        {row.overrunLiters !== null && row.overrunLiters > 0
                          ? formatNum(row.overrunLiters)
                          : ""}
                      </TableCell>
                    </TableRow>
                  ))
                  )}

                  <TableRow
                    sx={{
                      "& td": {
                        borderTop: doubleTopBorder,
                        borderBottom: doubleBottomBorder,
                        fontWeight: 700,
                        py: 0.65,
                      },
                    }}
                  >
                    <TableCell colSpan={6} align="center">
                      ИТОГО:
                    </TableCell>
                    <TableCell align="center">
                      {report.totals.distanceKm > 0
                        ? formatIntOrNum(report.totals.distanceKm)
                        : ""}
                    </TableCell>
                    <TableCell align="center" />
                    <TableCell align="center">
                      {report.totals.fuelReceived > 0
                        ? formatNum(report.totals.fuelReceived)
                        : ""}
                    </TableCell>
                    <TableCell align="center" />
                    <TableCell align="center" />
                    <TableCell align="center">
                      {report.totals.fuelNormLiters > 0
                        ? formatNum(report.totals.fuelNormLiters)
                        : ""}
                    </TableCell>
                    <TableCell align="center">
                      {report.totals.fuelFactLiters > 0
                        ? formatNum(report.totals.fuelFactLiters)
                        : ""}
                    </TableCell>
                    <TableCell align="center">
                      {report.totals.economyLiters > 0
                        ? formatNum(report.totals.economyLiters)
                        : ""}
                    </TableCell>
                    <TableCell align="center">
                      {report.totals.overrunLiters > 0
                        ? formatNum(report.totals.overrunLiters)
                        : ""}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>

            <Box sx={{ mt: 3, fontSize: 13 }}>
              {renderSignerBlock(
                "Отчет-реестр подготовил и сдал:",
                preparedBy,
                setPreparedBy,
                2,
              )}
              {renderSignerBlock("Проверил:", checkedBy, setCheckedBy, 2)}
              {renderSignerBlock(
                "Отчет-реестр принял:",
                acceptedBy,
                setAcceptedBy,
                0,
              )}
            </Box>
          </>
        )}
      </Box>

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
