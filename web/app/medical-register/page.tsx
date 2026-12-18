"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Container,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Paper,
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
import MedicalServicesIcon from "@mui/icons-material/MedicalServices";
import DownloadIcon from "@mui/icons-material/Download";
import PrintIcon from "@mui/icons-material/Print";
import RefreshIcon from "@mui/icons-material/Refresh";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import SaveIcon from "@mui/icons-material/Save";
import RestoreIcon from "@mui/icons-material/Restore";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";
import { fetchVehicles, fetchDrivers } from "@/services/api";
import { CopyableErrorAlert } from "@/app/waybills/components/CopyableErrorAlert";
import { MskDateTimeField } from "@/app/waybills/components/MskDateTimeField";
import {
  addMinutesToDateTimeLocal,
  parseAsMskDate,
  toDateTimeLocalInput,
} from "@/app/waybills/components/waybillUtils";
import { subscribeRealtime } from "@/services/realtimeClient";
import {
  downloadMedicalRegisterExcel,
  fetchMedicalRegister,
  saveMedicalRegisterChanges,
  type MedicalRegisterReport,
} from "./medicalRegisterApi";

interface RowDraft {
  preTripMedicalAt: string;
  postTripMedicalAt: string;
}

function getCurrentMskMonth(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value || "2026";
  const m = parts.find((p) => p.type === "month")?.value || "12";
  return `${y}-${m}`;
}

function formatDateTimeShortMsk(val: string): string {
  if (!val || !val.trim()) return "";
  const d = parseAsMskDate(val.trim());
  if (!d) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Moscow",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  const h = get("hour") === "24" ? "00" : get("hour");
  return `${get("day")}.${get("month")}.${get("year")} ${h}:${get("minute")}`;
}

function MedicalRegisterContent() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMskMonth);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [selectedDriverId, setSelectedDriverId] = useState("");

  const [preOffsetMinutes, setPreOffsetMinutes] = useState(40);
  const [postOffsetMinutes, setPostOffsetMinutes] = useState(20);
  const [onlyEmptyOnAuto, setOnlyEmptyOnAuto] = useState(true);

  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [report, setReport] = useState<MedicalRegisterReport | null>(null);
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [toast, setToast] = useState<string | null>(null);

  const syncDraftsFromReport = useCallback((data: MedicalRegisterReport) => {
    const next: Record<string, RowDraft> = {};
    for (const row of data.rows) {
      next[row.waybillId] = {
        preTripMedicalAt: toDateTimeLocalInput(row.preTripMedicalAt),
        postTripMedicalAt: toDateTimeLocalInput(row.postTripMedicalAt),
      };
    }
    setDrafts(next);
  }, []);

  const loadReport = useCallback(
    async (month: string, vehicleId: string, driverId: string) => {
      if (!month) return;
      setLoading(true);
      setError(null);
      try {
        const data = await fetchMedicalRegister({
          month,
          vehicleId: vehicleId || null,
          driverId: driverId || null,
        });
        setReport(data);
        syncDraftsFromReport(data);
      } catch (err) {
        setError(err);
      } finally {
        setLoading(false);
      }
    },
    [syncDraftsFromReport],
  );

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    Promise.all([
      fetchVehicles().catch(() => []),
      fetchDrivers().catch(() => []),
    ]).then(([vehData, drvData]) => {
      setVehicles(Array.isArray(vehData) ? vehData : []);
      setDrivers(Array.isArray(drvData) ? drvData : []);
    });
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void loadReport(selectedMonth, selectedVehicleId, selectedDriverId);
  }, [
    authLoading,
    isAuthenticated,
    selectedMonth,
    selectedVehicleId,
    selectedDriverId,
    loadReport,
  ]);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeRealtime({
      onDataChanged: (event) => {
        if (event.entity === "waybills") {
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => {
            void loadReport(selectedMonth, selectedVehicleId, selectedDriverId);
          }, 300);
        }
      },
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [
    authLoading,
    isAuthenticated,
    selectedMonth,
    selectedVehicleId,
    selectedDriverId,
    loadReport,
  ]);

  const rows = report?.rows ?? [];

  const dirtyItems = useMemo(() => {
    const changed: Array<{
      waybillId: string;
      preTripMedicalAt: string | null;
      postTripMedicalAt: string | null;
    }> = [];
    for (const row of rows) {
      const origPre = toDateTimeLocalInput(row.preTripMedicalAt);
      const origPost = toDateTimeLocalInput(row.postTripMedicalAt);
      const cur = drafts[row.waybillId] ?? {
        preTripMedicalAt: origPre,
        postTripMedicalAt: origPost,
      };
      if (
        cur.preTripMedicalAt !== origPre ||
        cur.postTripMedicalAt !== origPost
      ) {
        changed.push({
          waybillId: row.waybillId,
          preTripMedicalAt: cur.preTripMedicalAt.trim() || null,
          postTripMedicalAt: cur.postTripMedicalAt.trim() || null,
        });
      }
    }
    return changed;
  }, [rows, drafts]);

  const handleUpdateDraft = (
    waybillId: string,
    field: keyof RowDraft,
    value: string,
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [waybillId]: {
        ...(prev[waybillId] ?? { preTripMedicalAt: "", postTripMedicalAt: "" }),
        [field]: value,
      },
    }));
  };

  const handleAutoFill = () => {
    const preMin = Math.max(0, Math.min(240, Number(preOffsetMinutes) || 0));
    const postMin = Math.max(0, Math.min(240, Number(postOffsetMinutes) || 0));

    setDrafts((prev) => {
      const next = { ...prev };
      for (const row of rows) {
        const current = next[row.waybillId] ?? {
          preTripMedicalAt: toDateTimeLocalInput(row.preTripMedicalAt),
          postTripMedicalAt: toDateTimeLocalInput(row.postTripMedicalAt),
        };

        const depSource = row.actualStartAt || row.plannedStartAt || "";
        const retSource = row.actualEndAt || "";

        let nextPre = current.preTripMedicalAt;
        if (depSource && (!onlyEmptyOnAuto || !nextPre.trim())) {
          nextPre = addMinutesToDateTimeLocal(depSource, -preMin);
        }

        let nextPost = current.postTripMedicalAt;
        if (retSource && (!onlyEmptyOnAuto || !nextPost.trim())) {
          nextPost = addMinutesToDateTimeLocal(retSource, postMin);
        }

        next[row.waybillId] = {
          preTripMedicalAt: nextPre,
          postTripMedicalAt: nextPost,
        };
      }
      return next;
    });
  };

  const handleResetChanges = () => {
    if (report) {
      syncDraftsFromReport(report);
    }
  };

  const handleSaveAll = async () => {
    if (dirtyItems.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const res = await saveMedicalRegisterChanges(dirtyItems);
      setToast(`Сохранено записей: ${res.updatedCount}`);
      await loadReport(selectedMonth, selectedVehicleId, selectedDriverId);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadExcel = async () => {
    setDownloading(true);
    setError(null);
    try {
      await downloadMedicalRegisterExcel({
        month: selectedMonth,
        vehicleId: selectedVehicleId || null,
        driverId: selectedDriverId || null,
      });
    } catch (err) {
      setError(err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
          mb: 3,
          "@media print": { display: "none" },
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <MedicalServicesIcon color="primary" fontSize="large" />
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 700 }}>
              Реестр медицинских осмотров
            </Typography>
            <Typography variant="body2" color="text.secondary">
              По закрытым путевым листам за выбранный месяц (по дате открытия ПЛ)
            </Typography>
          </Box>
        </Box>

        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() =>
              void loadReport(selectedMonth, selectedVehicleId, selectedDriverId)
            }
            disabled={loading || saving}
            sx={{ textTransform: "none" }}
          >
            Обновить
          </Button>
          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            onClick={() => void handleDownloadExcel()}
            disabled={downloading || loading}
            sx={{ textTransform: "none" }}
          >
            {downloading ? "Выгрузка..." : "Скачать Excel"}
          </Button>
          <Button
            variant="contained"
            startIcon={<PrintIcon />}
            onClick={() => window.print()}
            disabled={loading}
            sx={{ textTransform: "none" }}
          >
            Печать
          </Button>
        </Stack>
      </Box>

      {/* Фильтры периода и авто/водителя */}
      <Paper
        variant="outlined"
        sx={{
          p: 2,
          mb: 2,
          borderRadius: 2,
          "@media print": { display: "none" },
        }}
      >
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={2}
          sx={{ alignItems: { sm: "center" }, flexWrap: "wrap" }}
        >
          <TextField
            label="Месяц отчёта"
            type="month"
            size="small"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ minWidth: 180 }}
          />

          <FormControl size="small" sx={{ minWidth: 230 }}>
            <InputLabel id="med-vehicle-label">Автомобиль</InputLabel>
            <Select
              labelId="med-vehicle-label"
              label="Автомобиль"
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
            >
              <MenuItem value="">
                <em>Все машины</em>
              </MenuItem>
              {vehicles.map((v) => (
                <MenuItem key={v.id} value={String(v.id)}>
                  {v.brandModel} ({v.licensePlate})
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 230 }}>
            <InputLabel id="med-driver-label">Водитель</InputLabel>
            <Select
              labelId="med-driver-label"
              label="Водитель"
              value={selectedDriverId}
              onChange={(e) => setSelectedDriverId(e.target.value)}
            >
              <MenuItem value="">
                <em>Все водители</em>
              </MenuItem>
              {drivers.map((d) => (
                <MenuItem key={d.id} value={String(d.id)}>
                  {d.fullName ||
                    `${d.lastName || ""} ${d.firstName || ""} ${d.middleName || ""}`.trim()}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Paper>

      {/* Панель авто-расстановки и сохранения */}
      <Paper
        variant="outlined"
        sx={{
          p: 2,
          mb: 3,
          borderRadius: 2,
          "@media print": { display: "none" },
        }}
      >
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={2}
          sx={{
            alignItems: { md: "center" },
            justifyContent: "space-between",
            flexWrap: "wrap",
          }}
        >
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={1.5}
            sx={{ alignItems: { sm: "center" }, flexWrap: "wrap" }}
          >
            <TextField
              label="До выезда (мин)"
              type="number"
              size="small"
              value={preOffsetMinutes}
              onChange={(e) =>
                setPreOffsetMinutes(
                  Math.max(0, Math.min(240, Number(e.target.value) || 0)),
                )
              }
              slotProps={{ htmlInput: { min: 0, max: 240 } }}
              sx={{ width: 155 }}
            />

            <TextField
              label="После возвращения (мин)"
              type="number"
              size="small"
              value={postOffsetMinutes}
              onChange={(e) =>
                setPostOffsetMinutes(
                  Math.max(0, Math.min(240, Number(e.target.value) || 0)),
                )
              }
              slotProps={{ htmlInput: { min: 0, max: 240 } }}
              sx={{ width: 185 }}
            />

            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={onlyEmptyOnAuto}
                  onChange={(e) => setOnlyEmptyOnAuto(e.target.checked)}
                />
              }
              label="Только пустые"
            />

            <Button
              variant="outlined"
              startIcon={<AutoFixHighIcon />}
              onClick={handleAutoFill}
              disabled={rows.length === 0 || saving}
              sx={{ textTransform: "none" }}
            >
              Авто-расставить
            </Button>
          </Stack>

          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            {dirtyItems.length > 0 && (
              <Button
                variant="text"
                color="inherit"
                startIcon={<RestoreIcon />}
                onClick={handleResetChanges}
                disabled={saving}
                sx={{ textTransform: "none" }}
              >
                Сбросить
              </Button>
            )}
            <Button
              variant="contained"
              color="success"
              startIcon={<SaveIcon />}
              onClick={() => void handleSaveAll()}
              disabled={dirtyItems.length === 0 || saving}
              sx={{ textTransform: "none" }}
            >
              {saving
                ? "Сохранение..."
                : dirtyItems.length > 0
                  ? `Сохранить изменения (${dirtyItems.length})`
                  : "Сохранить изменения"}
            </Button>
          </Stack>
        </Stack>

        {dirtyItems.length > 0 && (
          <Alert severity="info" sx={{ mt: 1.5, py: 0.25 }}>
            Есть несохранённые правки ({dirtyItems.length} ПЛ). Нажмите «Сохранить
            изменения», чтобы записать их в базу и выгрузить в Excel.
          </Alert>
        )}
      </Paper>

      {Boolean(error) && (
        <Box sx={{ mb: 2, "@media print": { display: "none" } }}>
          <CopyableErrorAlert
            error={error}
            fallbackMessage="Не удалось загрузить реестр медицинских осмотров"
            frontendWhere="app/medical-register/page.tsx"
            onClose={() => setError(null)}
          />
        </Box>
      )}

      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
          <CircularProgress />
        </Box>
      ) : (
        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
          <Typography
            variant="h6"
            align="center"
            sx={{ fontWeight: 700, mb: 0.5 }}
          >
            Реестр медицинских осмотров за {report?.monthName} {report?.year} г.
          </Typography>
          {report?.company?.name && (
            <Typography
              variant="body2"
              color="text.secondary"
              align="center"
              sx={{ mb: 2 }}
            >
              {report.company.name}
            </Typography>
          )}

          <TableContainer>
            <Table
              size="small"
              sx={{
                borderCollapse: "collapse",
                "& th, & td": {
                  border: "1px solid",
                  borderColor: "divider",
                  textAlign: "center",
                  py: 0.75,
                  px: 1,
                },
              }}
            >
              <TableHead>
                <TableRow>
                  <TableCell rowSpan={2} sx={{ fontWeight: 700 }}>
                    Число месяца
                  </TableCell>
                  <TableCell rowSpan={2} sx={{ fontWeight: 700 }}>
                    № путевого листа
                  </TableCell>
                  <TableCell rowSpan={2} sx={{ fontWeight: 700 }}>
                    Ф.И.О. водителя
                  </TableCell>
                  <TableCell colSpan={2} sx={{ fontWeight: 700 }}>
                    медицинский осмотр
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>
                    Предрейсовый осмотр
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>
                    Послерейсовый осмотр
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>1</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>2</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>3</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>5</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>6</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} sx={{ py: 3 }}>
                      <Typography variant="body2" color="text.secondary">
                        Ничего нет
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((r) => {
                    const draft = drafts[r.waybillId] ?? {
                      preTripMedicalAt: toDateTimeLocalInput(r.preTripMedicalAt),
                      postTripMedicalAt: toDateTimeLocalInput(
                        r.postTripMedicalAt,
                      ),
                    };
                    const prePrintText = formatDateTimeShortMsk(
                      draft.preTripMedicalAt,
                    );
                    const postPrintText = formatDateTimeShortMsk(
                      draft.postTripMedicalAt,
                    );

                    return (
                      <TableRow key={r.waybillId} hover>
                        <TableCell>{r.issueDateDisplay}</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>
                          {r.waybillNumber}
                        </TableCell>
                        <TableCell>
                          {r.driverShortName || r.driverFullName || ""}
                        </TableCell>
                        <TableCell sx={{ minWidth: 230 }}>
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 0.5,
                              "@media print": { display: "none" },
                            }}
                          >
                            <MskDateTimeField
                              size="small"
                              fullWidth
                              value={draft.preTripMedicalAt}
                              onChangeValue={(next) =>
                                handleUpdateDraft(
                                  r.waybillId,
                                  "preTripMedicalAt",
                                  next,
                                )
                              }
                            />
                            {draft.preTripMedicalAt && (
                              <Button
                                size="small"
                                color="inherit"
                                onClick={() =>
                                  handleUpdateDraft(
                                    r.waybillId,
                                    "preTripMedicalAt",
                                    "",
                                  )
                                }
                                sx={{ minWidth: 28, px: 0.5 }}
                                title="Очистить"
                              >
                                ×
                              </Button>
                            )}
                          </Box>
                          <Box
                            component="span"
                            sx={{
                              display: "none",
                              "@media print": { display: "inline" },
                            }}
                          >
                            {prePrintText}
                          </Box>
                        </TableCell>
                        <TableCell sx={{ minWidth: 230 }}>
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 0.5,
                              "@media print": { display: "none" },
                            }}
                          >
                            <MskDateTimeField
                              size="small"
                              fullWidth
                              value={draft.postTripMedicalAt}
                              onChangeValue={(next) =>
                                handleUpdateDraft(
                                  r.waybillId,
                                  "postTripMedicalAt",
                                  next,
                                )
                              }
                            />
                            {draft.postTripMedicalAt && (
                              <Button
                                size="small"
                                color="inherit"
                                onClick={() =>
                                  handleUpdateDraft(
                                    r.waybillId,
                                    "postTripMedicalAt",
                                    "",
                                  )
                                }
                                sx={{ minWidth: 28, px: 0.5 }}
                                title="Очистить"
                              >
                                ×
                              </Button>
                            )}
                          </Box>
                          <Box
                            component="span"
                            sx={{
                              display: "none",
                              "@media print": { display: "inline" },
                            }}
                          >
                            {postPrintText}
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={3500}
        onClose={() => setToast(null)}
        message={toast}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      />
    </Container>
  );
}

export default function MedicalRegisterPage() {
  return (
    <ProtectedRoute>
      <MedicalRegisterContent />
    </ProtectedRoute>
  );
}
