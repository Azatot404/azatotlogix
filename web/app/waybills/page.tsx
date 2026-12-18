"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchWaybillsPage,
  fetchNextWaybillNumber,
  createWaybill,
  updateWaybill,
  deleteWaybill,
  Waybill,
  CreateWaybillPayload,
  UpdateWaybillPayload,
  DictionaryOption,
} from "./waybillsApi";
import { fetchVehicles, fetchDrivers, fetchFuelTypes } from "@/services/api";
import { fetchTrailers } from "../vehicles/trailersApi";
import { fetchCompanyDetails } from "../company/companyApi";
import { apiFetch } from "@/services/authApi";
import {
  Container,
  Typography,
  Box,
  CircularProgress,
  Alert,
  Button,
  Snackbar,
  Avatar,
} from "@mui/material";
import AssignmentIcon from "@mui/icons-material/Assignment";
import AddIcon from "@mui/icons-material/Add";
import { WaybillKpiCards } from "./components/WaybillKpiCards";
import { WaybillsList, type DateSortDirection } from "./components/WaybillsList";
import { WaybillFormDialog } from "./components/WaybillFormDialog";
import { WaybillTelemetryDialog } from "./components/WaybillTelemetryDialog";
import {
  buildPresenceMapFromSnapshot,
  RealtimePresenceEditor,
  subscribeRealtime,
} from "@/services/realtimeClient";
import { HelpHint } from "./components/HelpHint";
import { CopyableErrorAlert } from "./components/CopyableErrorAlert";
import { toDiagnosticError } from "./components/waybillErrorUtils";

function normalizeDictOptions(raw: unknown): DictionaryOption[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && (item as any).id !== undefined)
    .map((item: any) => ({
      id: String(item.id),
      name: String(item.name ?? item.text ?? "").trim(),
    }));
}

async function fetchDictJson(path: string) {
  try {
    const res = await apiFetch(path, { method: "GET" });
    return res.ok ? await res.json() : [];
  } catch {
    return [];
  }
}

export default function WaybillsPage() {
  const [waybills, setWaybills] = useState<Waybill[]>([]);
  const [allWaybillsCount, setAllWaybillsCount] = useState({
    total: 0,
    active: 0,
    closed: 0,
  });

  const [vehicles, setVehicles] = useState<any[]>([]);
  const [trailers, setTrailers] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [fuelTypes, setFuelTypes] = useState<any[]>([]);
  const [communicationTypes, setCommunicationTypes] = useState<
    DictionaryOption[]
  >([]);
  const [transportTypes, setTransportTypes] = useState<DictionaryOption[]>([]);
  const [ownerMarks, setOwnerMarks] = useState<DictionaryOption[]>([]);
  const [companyId, setCompanyId] = useState<string | undefined>(undefined);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<unknown>(null);

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [vehicleFilter, setVehicleFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dateSort, setDateSort] = useState<DateSortDirection>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [openCreateDialog, setOpenCreateDialog] = useState(false);
  const [createDefaultNumber, setCreateDefaultNumber] = useState("");
  const [copyingWaybill, setCopyingWaybill] = useState<Waybill | null>(null);
  const [editingWaybill, setEditingWaybill] = useState<Waybill | null>(null);
  const [closingWaybill, setClosingWaybill] = useState<Waybill | null>(null);

  const [toast, setToast] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  const [presenceByWaybillId, setPresenceByWaybillId] = useState<
    Record<string, RealtimePresenceEditor[]>
  >({});

  const showToast = useCallback(
    (message: string, severity: "success" | "error" = "success") => {
      setToast({ open: true, message, severity });
    },
    [],
  );

  const loadDictionaries = useCallback(async () => {
    const [
      vehData,
      trData,
      drvData,
      clData,
      fuelData,
      compData,
      commData,
      transData,
      marksData,
    ] = await Promise.all([
      fetchVehicles().catch(() => []),
      fetchTrailers().catch(() => []),
      fetchDrivers().catch(() => []),
      fetchDictJson("/dictionary/clients"),
      fetchFuelTypes().catch(() => []),
      fetchCompanyDetails().catch(() => null),
      fetchDictJson("/dictionary/communication-types"),
      fetchDictJson("/dictionary/transport-types"),
      fetchDictJson("/dictionary/owner-org-marks"),
    ]);

    setVehicles(vehData);
    setTrailers(trData);
    setDrivers(drvData);
    setClients(clData);
    setFuelTypes(fuelData);
    setCommunicationTypes(normalizeDictOptions(commData));
    setTransportTypes(normalizeDictOptions(transData));
    setOwnerMarks(normalizeDictOptions(marksData));
    if (compData?.id) setCompanyId(compData.id);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const handleStatusFilterChange = useCallback((val: string) => {
    setPage(1);
    setStatusFilter(val);
  }, []);

  const handleVehicleFilterChange = useCallback((val: string) => {
    setPage(1);
    setVehicleFilter(val);
  }, []);

  const handleMonthFilterChange = useCallback((val: string) => {
    setPage(1);
    setMonthFilter(val);
  }, []);

  const handleSearchQueryChange = useCallback((val: string) => {
    setPage(1);
    setSearchQuery(val);
  }, []);

  const handleDateSortChange = useCallback((dir: DateSortDirection) => {
    setPage(1);
    setDateSort(dir);
  }, []);

  const handlePageSizeChange = useCallback((nextSize: number) => {
    setPage(1);
    setPageSize(nextSize);
  }, []);

  const loadWaybillsList = useCallback(async () => {
    const res = await fetchWaybillsPage({
      page,
      limit: pageSize,
      vehicleId: vehicleFilter || undefined,
      status: statusFilter,
      month: monthFilter || undefined,
      includeDrafts: true,
      search: debouncedSearch || undefined,
      sortDir: dateSort,
    });

    setWaybills(res.items);
    setTotalItems(res.total);
    setTotalPages(res.totalPages);
    setAllWaybillsCount(res.stats);
  }, [page, pageSize, vehicleFilter, statusFilter, monthFilter, debouncedSearch, dateSort]);

  const refreshCounts = useCallback(async () => {
    // Статистика возвращается вместе со страницей в loadWaybillsList
  }, []);

  useEffect(() => {
    Promise.all([loadDictionaries(), loadWaybillsList()])
      .catch((err: unknown) => setError(err))
      .finally(() => setLoading(false));
  }, [loadDictionaries, loadWaybillsList]);

  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeRealtime({
      onPresenceSnapshot: (snapshot) => {
        setPresenceByWaybillId(buildPresenceMapFromSnapshot(snapshot, "waybill"));
      },
      onPresenceUpdate: (event) => {
        if (event.entityType !== "waybill" || !event.entityId) return;
        setPresenceByWaybillId((prev) => {
          const next = { ...prev };
          if (Array.isArray(event.editors) && event.editors.length > 0) {
            next[event.entityId] = event.editors;
          } else {
            delete next[event.entityId];
          }
          return next;
        });
      },
      onDataChanged: (event) => {
        if (event.entity === "waybills") {
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            void Promise.all([loadWaybillsList(), refreshCounts()]);
          }, 250);
        } else if (event.entity === "vehicles") {
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            void loadDictionaries();
          }, 250);
        }
      },
    });
    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      unsubscribe();
    };
  }, [loadWaybillsList, refreshCounts, loadDictionaries]);

  const handleAutosaveDraftToServer = useCallback(
    async (
      payload: CreateWaybillPayload,
      existingDraftId?: string,
    ): Promise<Waybill | void> => {
      return existingDraftId
        ? await updateWaybill(existingDraftId, payload)
        : await createWaybill(payload);
    },
    [],
  );

  const handleOpenCreateDialog = async () => {
    setCopyingWaybill(null);
    setCreateDefaultNumber("");
    setOpenCreateDialog(true);
    try {
      const nextNum = await fetchNextWaybillNumber();
      setCreateDefaultNumber(nextNum);
    } catch {
      setCreateDefaultNumber("");
    }
  };

  const handleOpenCopyDialog = async (sourceWaybill: Waybill) => {
    setCopyingWaybill(sourceWaybill);
    setCreateDefaultNumber("");
    setOpenCreateDialog(true);
    try {
      const nextNum = await fetchNextWaybillNumber();
      setCreateDefaultNumber(nextNum);
    } catch {
      setCreateDefaultNumber("");
    }
  };

  const handleCloseCreateDialog = async () => {
    setOpenCreateDialog(false);
    setCopyingWaybill(null);
    await Promise.all([loadWaybillsList(), refreshCounts()]);
  };

  const handleCreateWaybill = async (payload: CreateWaybillPayload) => {
    try {
      const created = await createWaybill(payload);
      setOpenCreateDialog(false);
      setCopyingWaybill(null);
      showToast(
        payload.status === "DRAFT"
          ? "Черновик путевого листа сохранён"
          : `Путевой лист № ${created.waybillNumber} создан`,
      );
      await Promise.all([loadWaybillsList(), refreshCounts()]);
    } catch (err: unknown) {
      showToast(
        toDiagnosticError(err, "Ошибка создания путевого листа").message,
        "error",
      );
      throw err;
    }
  };

  const handleSaveEditWaybill = async (payload: CreateWaybillPayload) => {
    if (!editingWaybill) return;
    try {
      const updated = await updateWaybill(editingWaybill.id, payload);
      setEditingWaybill(null);
      showToast(
        `Путевой лист № ${updated.waybillNumber ?? editingWaybill.waybillNumber} обновлён`,
      );
      await Promise.all([loadWaybillsList(), refreshCounts()]);
    } catch (err: unknown) {
      showToast(
        toDiagnosticError(err, "Ошибка при сохранении изменений").message,
        "error",
      );
      throw err;
    }
  };

  const handleCommitFromCreateDialog = useCallback(
    async (payload: CreateWaybillPayload, existingDraftId?: string) => {
      try {
        const saved = existingDraftId
          ? await updateWaybill(existingDraftId, payload)
          : await createWaybill(payload);

        setOpenCreateDialog(false);
        setCopyingWaybill(null);
        showToast(
          payload.status === "DRAFT"
            ? "Черновик путевого листа сохранён"
            : `Путевой лист № ${saved.waybillNumber} создан`,
        );
        await Promise.all([loadWaybillsList(), refreshCounts()]);
        return saved;
      } catch (err: unknown) {
        showToast(
          toDiagnosticError(err, "Ошибка сохранения путевого листа").message,
          "error",
        );
        throw err;
      }
    },
    [loadWaybillsList, refreshCounts, showToast],
  );

  const handleCommitFromEditDialog = useCallback(
    async (payload: CreateWaybillPayload, existingDraftId?: string) => {
      const targetId = existingDraftId || editingWaybill?.id;
      if (!targetId) return;
      try {
        const saved = await updateWaybill(targetId, payload);
        setEditingWaybill(null);
        showToast(
          payload.status === "DRAFT"
            ? "Черновик путевого листа сохранён"
            : `Путевой лист № ${saved.waybillNumber ?? editingWaybill?.waybillNumber} обновлён`,
        );
        await Promise.all([loadWaybillsList(), refreshCounts()]);
        return saved;
      } catch (err: unknown) {
        showToast(
          toDiagnosticError(err, "Ошибка сохранения путевого листа").message,
          "error",
        );
        throw err;
      }
    },
    [editingWaybill, loadWaybillsList, refreshCounts, showToast],
  );

  const handleSaveTelemetry = async (
    id: string,
    payload: UpdateWaybillPayload,
  ) => {
    try {
      const updated = await updateWaybill(id, payload);
      setClosingWaybill(null);
      showToast(
        updated.status === "CLOSED"
          ? `Путевой лист № ${updated.waybillNumber} закрыт`
          : "Данные и заправки сохранены",
      );
      await Promise.all([loadWaybillsList(), refreshCounts()]);
    } catch (err: unknown) {
      showToast(
        toDiagnosticError(err, "Ошибка обновления показаний и заправок").message,
        "error",
      );
      throw err;
    }
  };

  const handleCloseTelemetryDialog = async () => {
    setClosingWaybill(null);
    await Promise.all([loadWaybillsList(), refreshCounts()]);
  };

  const handleDeleteWaybill = async (id: string, num: string) => {
    if (!confirm(`Удалить путевой лист № ${num}?`)) return;
    setActionError(null);
    try {
      await deleteWaybill(id);
      showToast("Путевой лист удалён");
      await Promise.all([loadWaybillsList(), refreshCounts()]);
    } catch (err: unknown) {
      setActionError(err);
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
        sx={{ mt: 4, px: { xs: 1.5, sm: 2.5, md: 3 } }}
      >
        <CopyableErrorAlert
          error={error}
          fallbackMessage="Не удалось загрузить страницу путевых листов"
          frontendWhere="waybills/page.tsx -> начальная загрузка данных"
        />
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
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          justifyContent: "space-between",
          alignItems: { xs: "stretch", sm: "center" },
          gap: 2,
          mb: { xs: 2, md: 3 },
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <Avatar
            variant="rounded"
            sx={{
              bgcolor: "primary.main",
              width: { xs: 40, sm: 44 },
              height: { xs: 40, sm: 44 },
              borderRadius: 2,
            }}
          >
            <AssignmentIcon fontSize="medium" />
          </Avatar>
          <Typography
            variant="h4"
            component="h1"
            sx={{
              fontWeight: 700,
              fontSize: { xs: "1.5rem", sm: "1.85rem", md: "2.125rem" },
            }}
          >
            Путевые листы
          </Typography>
          <HelpHint title="Памятка по работе с путевыми листами" size="medium">
            <ul>
              <li>
                <strong>Создать путевой лист</strong> — оформление нового
                рейса (начальный пробег и топливо подтянутся из прошлой
                путёвки).
              </li>
              <li>
                <strong>Закрыть / Заправки</strong> — кнопка в строке листа для
                ввода конечного пробега, заправок и закрытия рейса.
              </li>
              <li>
                <strong>Редактировать (карандаш)</strong> — изменить данные
                листа. Если нужно обновить пробег и топливо по прошлой
                путёвке, внутри есть кнопка «Из ПЛ № ...».
              </li>
              <li>
                <strong>Копировать (два листа)</strong> — быстро создать новый
                лист на основе старого на сегодняшнюю дату.
              </li>
              <li>
                <strong>Скачать (стрелка)</strong> — выгрузить путевой лист в
                формате Excel или PDF.
              </li>
            </ul>
          </HelpHint>
        </Box>

        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => void handleOpenCreateDialog()}
          sx={{
            textTransform: "none",
            borderRadius: 2,
            px: 2.5,
            py: { xs: 1.1, sm: 0.9 },
            width: { xs: "100%", sm: "auto" },
            flexShrink: 0,
          }}
        >
          Создать путевой лист
        </Button>
      </Box>

      <WaybillKpiCards
        stats={allWaybillsCount}
        statusFilter={statusFilter}
        onSelectFilter={setStatusFilter}
      />

      {Boolean(actionError) && (
        <CopyableErrorAlert
          error={actionError}
          fallbackMessage="Не удалось выполнить действие с путевым листом"
          frontendWhere="waybills/page.tsx -> действие со списком путевых листов"
          onClose={() => setActionError(null)}
          sx={{ mb: 2.5 }}
        />
      )}

      <WaybillsList
        waybills={waybills}
        vehicles={vehicles}
        stats={allWaybillsCount}
        statusFilter={statusFilter}
        onStatusFilterChange={handleStatusFilterChange}
        vehicleFilter={vehicleFilter}
        onVehicleFilterChange={handleVehicleFilterChange}
        monthFilter={monthFilter}
        onMonthFilterChange={handleMonthFilterChange}
        searchQuery={searchQuery}
        onSearchQueryChange={handleSearchQueryChange}
        dateSort={dateSort}
        onDateSortChange={handleDateSortChange}
        page={page}
        pageSize={pageSize}
        totalItems={totalItems}
        totalPages={totalPages}
        onPageChange={setPage}
        onPageSizeChange={handlePageSizeChange}
        onOpenCreate={() => void handleOpenCreateDialog()}
        onOpenEdit={setEditingWaybill}
        onOpenCopy={(wb) => void handleOpenCopyDialog(wb)}
        onOpenClose={setClosingWaybill}
        onDelete={handleDeleteWaybill}
        editingPresenceByWaybillId={presenceByWaybillId}
      />

      <WaybillFormDialog
        open={openCreateDialog}
        mode="create"
        copyFromWaybill={copyingWaybill}
        defaultNextNumber={createDefaultNumber}
        companyId={companyId}
        vehicles={vehicles}
        trailers={trailers}
        drivers={drivers}
        clients={clients}
        communicationTypes={communicationTypes}
        transportTypes={transportTypes}
        ownerMarks={ownerMarks}
        onClose={() => void handleCloseCreateDialog()}
        onSubmit={handleCreateWaybill}
        onAutosaveDraft={async (payload, existingDraftId, options) => {
          if (options?.silent) {
            return handleAutosaveDraftToServer(payload, existingDraftId);
          }
          return handleCommitFromCreateDialog(payload, existingDraftId);
        }}
      />

      <WaybillFormDialog
        open={Boolean(editingWaybill)}
        mode="edit"
        initialWaybill={editingWaybill}
        companyId={companyId}
        vehicles={vehicles}
        trailers={trailers}
        drivers={drivers}
        clients={clients}
        communicationTypes={communicationTypes}
        transportTypes={transportTypes}
        ownerMarks={ownerMarks}
        activeEditors={
          editingWaybill?.id ? presenceByWaybillId[editingWaybill.id] : []
        }
        onClose={async () => {
          const wasDraft = Boolean(editingWaybill?.isDraft);
          setEditingWaybill(null);
          if (wasDraft) {
            await Promise.all([loadWaybillsList(), refreshCounts()]);
          }
        }}
        onSubmit={handleSaveEditWaybill}
        onAutosaveDraft={async (payload, existingDraftId, options) => {
          if (options?.silent) {
            return handleAutosaveDraftToServer(payload, existingDraftId);
          }
          return handleCommitFromEditDialog(payload, existingDraftId);
        }}
      />

      <WaybillTelemetryDialog
        waybill={closingWaybill}
        vehicles={vehicles}
        fuelTypes={fuelTypes}
        activeEditors={
          closingWaybill?.id ? presenceByWaybillId[closingWaybill.id] : []
        }
        onClose={() => void handleCloseTelemetryDialog()}
        onSubmit={handleSaveTelemetry}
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
