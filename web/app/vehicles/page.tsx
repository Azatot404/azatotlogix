"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createVehicle,
  deleteVehicle,
  fetchFuelTypes,
  createFuelType,
  deleteFuelType,
} from "@/services/api";
import { apiFetch, API_BASE_URL, getAccessToken } from "@/services/authApi";
import {
  createTrailer,
  updateTrailer,
  deleteTrailer,
  fetchTrailers,
  TrailerPayload,
} from "./trailersApi";
import {
  Container,
  Typography,
  Box,
  Card,
  CardContent,
  Grid,
  CircularProgress,
  Alert,
  TextField,
  Button,
  Tabs,
  Tab,
  InputAdornment,
  Snackbar,
  Avatar,
} from "@mui/material";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import LocalGasStationIcon from "@mui/icons-material/LocalGasStation";
import RvHookupIcon from "@mui/icons-material/RvHookup";
import AddIcon from "@mui/icons-material/Add";
import SearchIcon from "@mui/icons-material/Search";
import { VehiclesTabContent } from "./components/VehiclesTabContent";
import { TrailersTabContent } from "./components/TrailersTabContent";
import { FuelTypesTabContent } from "./components/FuelTypesTabContent";
import {
  VehicleDialog,
  TrailerDialog,
  FuelDialog,
  VehicleFormPayload,
  FuelFormPayload,
} from "./components/FleetDialogs";
import { canAutosaveExistingVehicleId } from "./components/vehicleDraftUtils";

async function parseApiError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    return data?.error || data?.message || fallback;
  } catch {
    return fallback;
  }
}

export default function VehiclesPage() {
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [draftVehicle, setDraftVehicle] = useState<any | null>(null);
  const [trailers, setTrailers] = useState<any[]>([]);
  const [fuelTypes, setFuelTypes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");

  // Состояния модалок (включая редактирование)
  const [vehicleDialogOpen, setVehicleDialogOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<any | null>(null);

  const [trailerDialogOpen, setTrailerDialogOpen] = useState(false);
  const [editingTrailer, setEditingTrailer] = useState<any | null>(null);

  const [fuelDialogOpen, setFuelDialogOpen] = useState(false);
  const [editingFuel, setEditingFuel] = useState<any | null>(null);

  const [toast, setToast] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  const showToast = useCallback(
    (message: string, severity: "success" | "error" = "success") => {
      setToast({ open: true, message, severity });
    },
    [],
  );

  const loadData = useCallback(async () => {
    try {
      const [vehRes, trailerData, fuelData] = await Promise.all([
        apiFetch("/dictionary/vehicles?includeDrafts=true", { method: "GET" }),
        fetchTrailers().catch(() => []),
        fetchFuelTypes().catch(() => []),
      ]);

      const vehData = vehRes.ok ? await vehRes.json() : [];
      const list = Array.isArray(vehData) ? vehData : [];
      // Черновики показываем первыми
      const sorted = [...list].sort(
        (a, b) => Number(Boolean(b.isDraft)) - Number(Boolean(a.isDraft)),
      );
      setVehicles(sorted);
      setDraftVehicle(sorted.find((v) => v.isDraft) || null);
      setTrailers(trailerData);
      setFuelTypes(fuelData);
    } catch (err: any) {
      setError(err.message || "Ошибка загрузки данных");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter(
      (v) =>
        v.brandModel?.toLowerCase().includes(q) ||
        v.licensePlate?.toLowerCase().includes(q) ||
        v.fuelType?.name?.toLowerCase().includes(q),
    );
  }, [vehicles, searchQuery]);

  const filteredTrailers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return trailers;
    return trailers.filter(
      (t) =>
        t.brandModel?.toLowerCase().includes(q) ||
        t.licensePlate?.toLowerCase().includes(q) ||
        t.garageNumber?.toLowerCase().includes(q),
    );
  }, [trailers, searchQuery]);

  // --- Топливо ---
  const handleSaveFuel = async (payload: FuelFormPayload, id?: string) => {
    try {
      if (id) {
        const res = await apiFetch(`/dictionary/fuel-types/${id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          throw new Error(
            await parseApiError(res, "Failed to update fuel type"),
          );
        }
        showToast("Марка топлива обновлена");
      } else {
        await createFuelType(payload);
        showToast("Тип топлива добавлен");
      }
      setFuelDialogOpen(false);
      setEditingFuel(null);
      await loadData();
    } catch (err: any) {
      showToast("Ошибка: " + err.message, "error");
    }
  };

  const handleDeleteFuel = async (id: string) => {
    if (!confirm("Удалить этот тип топлива?")) return;
    try {
      await deleteFuelType(id);
      showToast("Тип топлива удалён");
      await loadData();
    } catch (err: any) {
      showToast("Ошибка при удалении: " + err.message, "error");
    }
  };

  // --- Тягачи и черновики ---
  const handleAutosaveVehicleDraft = useCallback(
    async (
      payload: VehicleFormPayload,
      existingId?: string,
      options?: { silent?: boolean; keepalive?: boolean },
    ) => {
      // Не переводим готовую машину в статус черновика при редактировании
      if (!canAutosaveExistingVehicleId(vehicles, existingId)) {
        return undefined;
      }

      const draftPayload: VehicleFormPayload = {
        ...payload,
        isDraft: true,
      };

      if (options?.keepalive && typeof window !== "undefined") {
        const url = existingId
          ? `${API_BASE_URL}/dictionary/vehicles/${existingId}`
          : `${API_BASE_URL}/dictionary/vehicles`;
        const method = existingId ? "PUT" : "POST";
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        const token = getAccessToken();
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        try {
          await fetch(url, {
            method,
            headers,
            credentials: "include",
            body: JSON.stringify(draftPayload),
            keepalive: true,
          });
        } catch {
          // Игнорируем сетевую ошибку при закрытии вкладки
        }
        return;
      }

      const saved = existingId
        ? await apiFetch(`/dictionary/vehicles/${existingId}`, {
            method: "PUT",
            body: JSON.stringify(draftPayload),
          }).then((r) => (r.ok ? r.json() : null))
        : await apiFetch("/dictionary/vehicles", {
            method: "POST",
            body: JSON.stringify(draftPayload),
          }).then((r) => (r.ok ? r.json() : null));

      if (saved) {
        const normalizedSaved = {
          ...saved,
          isDraft: Boolean(saved.isDraft),
        };
        if (normalizedSaved.isDraft) {
          setDraftVehicle(normalizedSaved);
        }
        setVehicles((prev) => {
          const exists = prev.some(
            (v) => String(v.id) === String(normalizedSaved.id),
          );
          const updated = exists
            ? prev.map((v) =>
                String(v.id) === String(normalizedSaved.id)
                  ? normalizedSaved
                  : v,
              )
            : [normalizedSaved, ...prev];
          return [...updated].sort(
            (a, b) => Number(Boolean(b.isDraft)) - Number(Boolean(a.isDraft)),
          );
        });
      }
      return saved;
    },
    [vehicles],
  );

  const handleDiscardVehicleDraft = useCallback(
    async (draftId: string) => {
      try {
        await deleteVehicle(draftId);
        setDraftVehicle(null);
        setVehicles((prev) =>
          prev.filter((v) => String(v.id) !== String(draftId)),
        );
        showToast("Черновик машины удалён");
      } catch (err: any) {
        showToast("Ошибка при удалении черновика: " + err.message, "error");
      }
    },
    [showToast],
  );

  const handleSaveVehicle = async (
    payload: VehicleFormPayload,
    id?: string,
  ) => {
    try {
      const finalPayload: VehicleFormPayload = {
        ...payload,
        isDraft: false,
      };

      if (id) {
        const res = await apiFetch(`/dictionary/vehicles/${id}`, {
          method: "PUT",
          body: JSON.stringify(finalPayload),
        });
        if (!res.ok) {
          throw new Error(await parseApiError(res, "Failed to update vehicle"));
        }
        showToast("Данные тягача сохранены");
      } else {
        await createVehicle(finalPayload);
        showToast("Транспортное средство добавлено");
      }

      if (draftVehicle?.id && (!id || String(draftVehicle.id) === String(id))) {
        setDraftVehicle(null);
      }
      setVehicleDialogOpen(false);
      setEditingVehicle(null);
      await loadData();
    } catch (err: any) {
      showToast("Ошибка: " + err.message, "error");
    }
  };

  const handleDeleteVehicle = async (id: string) => {
    if (!confirm("Удалить эту машину из автопарка?")) return;
    try {
      await deleteVehicle(id);
      showToast("Машина удалена");
      await loadData();
    } catch (err: any) {
      showToast("Ошибка при удалении: " + err.message, "error");
    }
  };

  // --- Прицепы ---
  const handleSaveTrailer = async (payload: TrailerPayload, id?: string) => {
    try {
      if (id) {
        await updateTrailer(id, payload);
        showToast("Данные прицепа обновлены");
      } else {
        await createTrailer(payload);
        showToast("Прицеп добавлен");
      }
      setTrailerDialogOpen(false);
      setEditingTrailer(null);
      await loadData();
    } catch (err: any) {
      showToast("Ошибка: " + err.message, "error");
    }
  };

  const handleDeleteTrailer = async (id: string) => {
    if (!confirm("Удалить этот прицеп?")) return;
    try {
      await deleteTrailer(id);
      showToast("Прицеп удалён");
      await loadData();
    } catch (err: any) {
      showToast("Ошибка при удалении: " + err.message, "error");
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
      <Container maxWidth="lg" sx={{ mt: 4 }}>
        <Alert severity="error">Ошибка: {error}</Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }}>
      {/* Шапка страницы */}
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          justifyContent: "space-between",
          alignItems: { xs: "flex-start", sm: "center" },
          gap: 2,
          mb: 4,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <Avatar
            variant="rounded"
            sx={{
              bgcolor: "primary.main",
              width: 48,
              height: 48,
              borderRadius: 2,
            }}
          >
            <LocalShippingIcon fontSize="medium" />
          </Avatar>
          <Box>
            <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
              Автопарк
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Управление тягачами, прицепами, гаражными номерами и нормами ГСМ
            </Typography>
          </Box>
        </Box>

        {activeTab === 0 && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => {
              setEditingVehicle(null);
              setVehicleDialogOpen(true);
            }}
            sx={{ textTransform: "none", borderRadius: 2, px: 2.5 }}
          >
            Добавить тягач
          </Button>
        )}
        {activeTab === 1 && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => {
              setEditingTrailer(null);
              setTrailerDialogOpen(true);
            }}
            sx={{ textTransform: "none", borderRadius: 2, px: 2.5 }}
          >
            Добавить прицеп
          </Button>
        )}
        {activeTab === 2 && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => {
              setEditingFuel(null);
              setFuelDialogOpen(true);
            }}
            sx={{ textTransform: "none", borderRadius: 2, px: 2.5 }}
          >
            Добавить топливо
          </Button>
        )}
      </Box>

      {/* Сводные KPI-карточки */}
      <Grid container spacing={2.5} sx={{ mb: 4 }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card
            variant="outlined"
            onClick={() => setActiveTab(0)}
            sx={{
              cursor: "pointer",
              borderRadius: 2.5,
              transition: "0.2s",
              borderColor: activeTab === 0 ? "primary.main" : "divider",
              bgcolor: activeTab === 0 ? "primary.50" : "background.paper",
              "&:hover": { borderColor: "primary.main" },
            }}
          >
            <CardContent sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <Avatar
                sx={{ bgcolor: "primary.light", color: "primary.contrastText" }}
              >
                <LocalShippingIcon />
              </Avatar>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Тягачи и машины
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700 }}>
                  {vehicles.length}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Card
            variant="outlined"
            onClick={() => setActiveTab(1)}
            sx={{
              cursor: "pointer",
              borderRadius: 2.5,
              transition: "0.2s",
              borderColor: activeTab === 1 ? "primary.main" : "divider",
              bgcolor: activeTab === 1 ? "primary.50" : "background.paper",
              "&:hover": { borderColor: "primary.main" },
            }}
          >
            <CardContent sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <Avatar
                sx={{ bgcolor: "info.light", color: "info.contrastText" }}
              >
                <RvHookupIcon />
              </Avatar>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Прицепы и полуприцепы
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700 }}>
                  {trailers.length}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Card
            variant="outlined"
            onClick={() => setActiveTab(2)}
            sx={{
              cursor: "pointer",
              borderRadius: 2.5,
              transition: "0.2s",
              borderColor: activeTab === 2 ? "primary.main" : "divider",
              bgcolor: activeTab === 2 ? "primary.50" : "background.paper",
              "&:hover": { borderColor: "primary.main" },
            }}
          >
            <CardContent sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <Avatar
                sx={{ bgcolor: "warning.light", color: "warning.contrastText" }}
              >
                <LocalGasStationIcon />
              </Avatar>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Марки топлива
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700 }}>
                  {fuelTypes.length}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Основная рабочая область с вкладками */}
      <Card variant="outlined" sx={{ borderRadius: 3 }}>
        <Box
          sx={{
            borderBottom: 1,
            borderColor: "divider",
            px: { xs: 1, sm: 3 },
            pt: 1,
            display: "flex",
            flexDirection: { xs: "column", md: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "stretch", md: "center" },
            gap: 2,
          }}
        >
          <Tabs
            value={activeTab}
            onChange={(_, newValue) => setActiveTab(newValue)}
            variant="scrollable"
            scrollButtons="auto"
          >
            <Tab
              icon={<LocalShippingIcon fontSize="small" />}
              iconPosition="start"
              label={`Тягачи (${vehicles.length})`}
              sx={{ textTransform: "none", fontWeight: 600 }}
            />
            <Tab
              icon={<RvHookupIcon fontSize="small" />}
              iconPosition="start"
              label={`Прицепы (${trailers.length})`}
              sx={{ textTransform: "none", fontWeight: 600 }}
            />
            <Tab
              icon={<LocalGasStationIcon fontSize="small" />}
              iconPosition="start"
              label={`Типы топлива (${fuelTypes.length})`}
              sx={{ textTransform: "none", fontWeight: 600 }}
            />
          </Tabs>

          {activeTab !== 2 && (
            <TextField
              size="small"
              placeholder={
                activeTab === 1
                  ? "Поиск по марке, гос. или гар. №..."
                  : "Поиск по марке или гос. номеру..."
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              sx={{ width: { xs: "100%", md: 300 }, pb: { xs: 1.5, md: 0 } }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                },
              }}
            />
          )}
        </Box>

        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          {activeTab === 0 && (
            <VehiclesTabContent
              vehicles={filteredVehicles}
              searchQuery={searchQuery}
              onOpenCreate={() => {
                setEditingVehicle(null);
                setVehicleDialogOpen(true);
              }}
              onEditVehicle={(v) => {
                if (v.isDraft) {
                  setDraftVehicle(v);
                  setEditingVehicle(null);
                } else {
                  setEditingVehicle(v);
                }
                setVehicleDialogOpen(true);
              }}
              onDeleteVehicle={handleDeleteVehicle}
            />
          )}

          {activeTab === 1 && (
            <TrailersTabContent
              trailers={filteredTrailers}
              searchQuery={searchQuery}
              onOpenCreate={() => {
                setEditingTrailer(null);
                setTrailerDialogOpen(true);
              }}
              onEditTrailer={(t) => {
                setEditingTrailer(t);
                setTrailerDialogOpen(true);
              }}
              onDeleteTrailer={handleDeleteTrailer}
            />
          )}

          {activeTab === 2 && (
            <FuelTypesTabContent
              fuelTypes={fuelTypes}
              onOpenCreate={() => {
                setEditingFuel(null);
                setFuelDialogOpen(true);
              }}
              onEditFuel={(ft) => {
                setEditingFuel(ft);
                setFuelDialogOpen(true);
              }}
              onDeleteFuel={handleDeleteFuel}
            />
          )}
        </CardContent>
      </Card>

      {/* Модалки создания / редактирования */}
      <VehicleDialog
        open={vehicleDialogOpen}
        initialVehicle={editingVehicle}
        serverDraftVehicle={!editingVehicle ? draftVehicle : null}
        fuelTypes={fuelTypes}
        onClose={() => {
          setVehicleDialogOpen(false);
          setEditingVehicle(null);
        }}
        onSave={handleSaveVehicle}
        onAutosaveDraft={handleAutosaveVehicleDraft}
        onDiscardDraft={handleDiscardVehicleDraft}
      />

      <TrailerDialog
        open={trailerDialogOpen}
        initialTrailer={editingTrailer}
        onClose={() => {
          setTrailerDialogOpen(false);
          setEditingTrailer(null);
        }}
        onSave={handleSaveTrailer}
      />

      <FuelDialog
        open={fuelDialogOpen}
        initialFuel={editingFuel}
        onClose={() => {
          setFuelDialogOpen(false);
          setEditingFuel(null);
        }}
        onSave={handleSaveFuel}
      />

      {/* Всплывающее уведомление */}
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
