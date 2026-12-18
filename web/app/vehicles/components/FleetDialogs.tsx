"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Stack,
  TextField,
  MenuItem,
  InputAdornment,
  Button,
  Box,
  Typography,
  Paper,
  Grid,
  Chip,
  Alert,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import LocalGasStationIcon from "@mui/icons-material/LocalGasStation";
import { TrailerPayload } from "../trailersApi";
import { canServerAutosaveVehicleDraft } from "./vehicleDraftUtils";

export interface VehicleTankInput {
  id?: string;
  name: string;
  capacityLiters: number;
  fuelConsumption?: number | null;
  fuelTypeId?: string;
}

export interface VehicleFormPayload {
  brandModel: string;
  licensePlate: string;
  fuelTypeId?: string;
  tanks: VehicleTankInput[];
  isDraft?: boolean;
}

export interface FuelFormPayload {
  name: string;
  description?: string;
}

interface TankDraft {
  id?: string;
  name: string;
  capacityLiters: string;
  fuelConsumption: string;
  fuelTypeId: string;
}

interface PersistedVehicleDraft {
  draftId?: string;
  brandModel: string;
  licensePlate: string;
  tanks: TankDraft[];
  savedAt: number;
}

const VEHICLE_DRAFT_STORAGE_PREFIX = "fleet_vehicle_draft_v1:";

function getVehicleDraftStorageKey(initialVehicle?: any | null): string {
  return initialVehicle?.id
    ? `${VEHICLE_DRAFT_STORAGE_PREFIX}edit:${String(initialVehicle.id)}`
    : `${VEHICLE_DRAFT_STORAGE_PREFIX}create`;
}

function readVehicleDraftFromStorage(
  storageKey: string,
): PersistedVehicleDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedVehicleDraft;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      draftId: parsed.draftId ? String(parsed.draftId) : undefined,
      brandModel: String(parsed.brandModel || ""),
      licensePlate: String(parsed.licensePlate || ""),
      tanks: Array.isArray(parsed.tanks)
        ? parsed.tanks.map((t: any, idx: number) => ({
            id: t?.id ? String(t.id) : undefined,
            name: String(t?.name ?? `Бак ${idx + 1}`),
            capacityLiters:
              t?.capacityLiters !== undefined && t?.capacityLiters !== null
                ? String(t.capacityLiters)
                : "",
            fuelConsumption:
              t?.fuelConsumption !== undefined && t?.fuelConsumption !== null
                ? String(t.fuelConsumption)
                : "",
            fuelTypeId: t?.fuelTypeId ? String(t.fuelTypeId) : "",
          }))
        : [],
      savedAt: Number(parsed.savedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

function writeVehicleDraftToStorage(
  storageKey: string,
  draft: PersistedVehicleDraft,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(draft));
  } catch {
    // Игнорируем ошибку хранилища
  }
}

function removeVehicleDraftFromStorage(storageKey: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // Игнорируем ошибку
  }
}

function hasMeaningfulTankChanges(tanks: TankDraft[]): boolean {
  return tanks.some(
    (t) =>
      String(t.capacityLiters || "").trim() !== "" ||
      String(t.fuelConsumption || "").trim() !== "",
  );
}

function mapVehicleToTankDrafts(
  vehicle: any,
  fallbackFuelTypeId: string,
): TankDraft[] {
  if (Array.isArray(vehicle?.tanks) && vehicle.tanks.length > 0) {
    return vehicle.tanks.map((t: any, idx: number) => ({
      id: t?.id ? String(t.id) : undefined,
      name: t.name || `Бак ${idx + 1}`,
      capacityLiters:
        t.capacityLiters != null && Number(t.capacityLiters) > 0
          ? String(t.capacityLiters)
          : "",
      fuelConsumption:
        t.fuelConsumption != null
          ? String(t.fuelConsumption)
          : idx === 0 && vehicle.fuelConsumption != null
            ? String(vehicle.fuelConsumption)
            : "",
      fuelTypeId: t.fuelTypeId || t.fuelType?.id || vehicle.fuelType?.id || "",
    }));
  }
  if (vehicle?.fuelType?.id) {
    return [
      {
        name: "Бак 1",
        capacityLiters: "",
        fuelConsumption:
          vehicle.fuelConsumption != null
            ? String(vehicle.fuelConsumption)
            : "",
        fuelTypeId: vehicle.fuelType.id,
      },
    ];
  }
  return [
    {
      name: "Бак 1",
      capacityLiters: "",
      fuelConsumption: "",
      fuelTypeId: fallbackFuelTypeId,
    },
  ];
}

interface VehicleDialogProps {
  open: boolean;
  initialVehicle?: any | null;
  serverDraftVehicle?: any | null;
  fuelTypes: any[];
  onClose: () => void;
  onSave: (payload: VehicleFormPayload, id?: string) => Promise<void>;
  onAutosaveDraft?: (
    payload: VehicleFormPayload,
    existingVehicleId?: string,
    options?: { silent?: boolean; keepalive?: boolean },
  ) => Promise<any>;
  onDiscardDraft?: (draftId: string) => Promise<void>;
}

export function VehicleDialog({
  open,
  initialVehicle,
  serverDraftVehicle,
  fuelTypes,
  onClose,
  onSave,
  onAutosaveDraft,
  onDiscardDraft,
}: VehicleDialogProps) {
  const [brandModel, setBrandModel] = useState("");
  const [licensePlate, setLicensePlate] = useState("");
  const [tanks, setTanks] = useState<TankDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<
    "idle" | "saving" | "saved"
  >("idle");

  const storageKey = useMemo(
    () => getVehicleDraftStorageKey(initialVehicle),
    [initialVehicle],
  );

  const canServerAutosaveDraft = canServerAutosaveVehicleDraft(
    Boolean(onAutosaveDraft),
    initialVehicle,
  );

  const isDirtyRef = useRef(false);
  const skipNextDirtyRef = useRef(false);
  const isSubmittingFinalRef = useRef(false);
  const serverVehicleIdRef = useRef<string | undefined>(undefined);
  const inFlightDraftPromiseRef = useRef<Promise<any> | null>(null);
  const lastSavedSignatureRef = useRef<string>("");

  const buildDefaultTanks = useCallback((): TankDraft[] => {
    const defaultFuel = fuelTypes[0]?.id || "";
    if (initialVehicle) {
      return mapVehicleToTankDrafts(initialVehicle, defaultFuel);
    }
    return [
      {
        name: "Бак 1",
        capacityLiters: "",
        fuelConsumption: "",
        fuelTypeId: defaultFuel,
      },
    ];
  }, [initialVehicle, fuelTypes]);

  useEffect(() => {
    if (!open) {
      setAutosaveStatus("idle");
      setRestoredFromDraft(false);
      isDirtyRef.current = false;
      isSubmittingFinalRef.current = false;
      inFlightDraftPromiseRef.current = null;
      lastSavedSignatureRef.current = "";
      return;
    }

    skipNextDirtyRef.current = true;
    isDirtyRef.current = false;
    isSubmittingFinalRef.current = false;
    inFlightDraftPromiseRef.current = null;
    setAutosaveStatus("idle");

    const defaultFuel = fuelTypes[0]?.id || "";
    const localDraft = readVehicleDraftFromStorage(storageKey);

    if (initialVehicle) {
      serverVehicleIdRef.current = String(initialVehicle.id);
      const hasLocalEdit =
        localDraft &&
        (localDraft.brandModel.trim() !== "" ||
          localDraft.licensePlate.trim() !== "" ||
          hasMeaningfulTankChanges(localDraft.tanks));

      if (hasLocalEdit) {
        setBrandModel(localDraft.brandModel);
        setLicensePlate(localDraft.licensePlate);
        setTanks(localDraft.tanks);
        setRestoredFromDraft(true);
        isDirtyRef.current = true;
      } else {
        setBrandModel(initialVehicle.brandModel || "");
        setLicensePlate(initialVehicle.licensePlate || "");
        setTanks(buildDefaultTanks());
        setRestoredFromDraft(false);
      }
      return;
    }

    // Режим создания: приоритет у серверного черновика, если он есть
    if (serverDraftVehicle?.id) {
      serverVehicleIdRef.current = String(serverDraftVehicle.id);
      const srvBrand =
        serverDraftVehicle.brandModel === "Черновик"
          ? ""
          : serverDraftVehicle.brandModel || "";
      const srvPlate = String(serverDraftVehicle.licensePlate || "").startsWith(
        "DRAFT-",
      )
        ? ""
        : serverDraftVehicle.licensePlate || "";

      setBrandModel(srvBrand);
      setLicensePlate(srvPlate);
      setTanks(mapVehicleToTankDrafts(serverDraftVehicle, defaultFuel));
      setRestoredFromDraft(true);
      isDirtyRef.current = false;
      return;
    }

    const hasLocalCreateDraft =
      localDraft &&
      (localDraft.brandModel.trim() !== "" ||
        localDraft.licensePlate.trim() !== "" ||
        hasMeaningfulTankChanges(localDraft.tanks));

    if (hasLocalCreateDraft) {
      serverVehicleIdRef.current = localDraft.draftId;
      setBrandModel(localDraft.brandModel);
      setLicensePlate(localDraft.licensePlate);
      setTanks(localDraft.tanks);
      setRestoredFromDraft(true);
      isDirtyRef.current = true;
      return;
    }

    serverVehicleIdRef.current = undefined;
    setBrandModel("");
    setLicensePlate("");
    setTanks(buildDefaultTanks());
    setRestoredFromDraft(false);
  }, [
    open,
    initialVehicle,
    serverDraftVehicle,
    storageKey,
    fuelTypes,
    buildDefaultTanks,
  ]);

  const formSignature = useMemo(
    () =>
      JSON.stringify({
        brandModel,
        licensePlate,
        tanks,
      }),
    [brandModel, licensePlate, tanks],
  );

  const formSignatureRef = useRef(formSignature);
  useEffect(() => {
    formSignatureRef.current = formSignature;
  }, [formSignature]);

  useEffect(() => {
    if (!open) return;
    if (skipNextDirtyRef.current) {
      skipNextDirtyRef.current = false;
      return;
    }
    isDirtyRef.current = true;
  }, [open, formSignature]);

  const buildPayload = useCallback(
    (isDraft: boolean): VehicleFormPayload => {
      const normalizedTanks: VehicleTankInput[] = tanks.map((t, idx) => ({
        ...(t.id ? { id: t.id } : {}),
        name: t.name.trim() || `Бак ${idx + 1}`,
        capacityLiters: t.capacityLiters ? parseFloat(t.capacityLiters) : 0,
        fuelConsumption:
          t.fuelConsumption !== "" ? parseFloat(t.fuelConsumption) : null,
        fuelTypeId: t.fuelTypeId || undefined,
      }));

      return {
        brandModel: brandModel.trim(),
        licensePlate: licensePlate.trim().toUpperCase(),
        fuelTypeId: normalizedTanks[0]?.fuelTypeId || undefined,
        tanks: normalizedTanks,
        isDraft,
      };
    },
    [brandModel, licensePlate, tanks],
  );

  const buildPayloadRef = useRef(buildPayload);
  useEffect(() => {
    buildPayloadRef.current = buildPayload;
  }, [buildPayload]);

  const persistLocalDraft = useCallback(() => {
    if (!open) return;
    const hasAnyData =
      brandModel.trim() !== "" ||
      licensePlate.trim() !== "" ||
      hasMeaningfulTankChanges(tanks);

    if (!hasAnyData) {
      removeVehicleDraftFromStorage(storageKey);
      return;
    }

    writeVehicleDraftToStorage(storageKey, {
      draftId: serverVehicleIdRef.current,
      brandModel,
      licensePlate,
      tanks,
      savedAt: Date.now(),
    });
  }, [open, brandModel, licensePlate, tanks, storageKey]);

  const triggerServerDraftSave = useCallback(
    async (options?: { silent?: boolean; keepalive?: boolean }) => {
      if (!open || !canServerAutosaveDraft || !onAutosaveDraft || !isDirtyRef.current) return;
      if (isSubmittingFinalRef.current) return;

      const hasAnyContent =
        brandModel.trim() !== "" ||
        licensePlate.trim() !== "" ||
        hasMeaningfulTankChanges(tanks);
      if (!hasAnyContent && !serverVehicleIdRef.current) return;

      const sigAtStart = formSignatureRef.current;
      if (!options?.keepalive && sigAtStart === lastSavedSignatureRef.current) {
        isDirtyRef.current = false;
        return;
      }

      if (inFlightDraftPromiseRef.current && !options?.keepalive) {
        try {
          await inFlightDraftPromiseRef.current;
        } catch {
          // Игнорируем ошибку предыдущего запроса
        }
        if (formSignatureRef.current === lastSavedSignatureRef.current) {
          isDirtyRef.current = false;
          return;
        }
      }

      if (!options?.silent) {
        setAutosaveStatus("saving");
      }

      const runSave = async () => {
        const payload = buildPayloadRef.current(true);
        const saved = await onAutosaveDraft(
          payload,
          serverVehicleIdRef.current,
          {
            silent: options?.silent,
            keepalive: options?.keepalive,
          },
        );
        if (saved && typeof saved === "object" && "id" in saved && saved.id) {
          serverVehicleIdRef.current = String(saved.id);
          writeVehicleDraftToStorage(storageKey, {
            draftId: String(saved.id),
            brandModel,
            licensePlate,
            tanks,
            savedAt: Date.now(),
          });
        }
        lastSavedSignatureRef.current = sigAtStart;
        if (formSignatureRef.current === sigAtStart) {
          isDirtyRef.current = false;
        }
      };

      const promise = runSave();
      if (!options?.keepalive) {
        inFlightDraftPromiseRef.current = promise;
      }

      try {
        await promise;
        if (!options?.silent) {
          setAutosaveStatus("saved");
        }
      } catch {
        if (!options?.silent) {
          setAutosaveStatus("idle");
        }
      } finally {
        if (inFlightDraftPromiseRef.current === promise) {
          inFlightDraftPromiseRef.current = null;
        }
      }
    },
    [open, canServerAutosaveDraft, onAutosaveDraft, brandModel, licensePlate, tanks, storageKey],
  );

  useEffect(() => {
    if (!open || !isDirtyRef.current || isSubmittingFinalRef.current) return;

    persistLocalDraft();

    if (!canServerAutosaveDraft) return;
    const timer = window.setTimeout(() => {
      void triggerServerDraftSave({ silent: false, keepalive: false });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    open,
    formSignature,
    persistLocalDraft,
    canServerAutosaveDraft,
    triggerServerDraftSave,
  ]);

  useEffect(() => {
    if (!open) return;

    const handlePageExit = () => {
      persistLocalDraft();
      if (canServerAutosaveDraft) {
        void triggerServerDraftSave({ silent: true, keepalive: true });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        persistLocalDraft();
        if (canServerAutosaveDraft) {
          void triggerServerDraftSave({ silent: true, keepalive: true });
        }
      }
    };

    window.addEventListener("pagehide", handlePageExit);
    window.addEventListener("beforeunload", handlePageExit);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("pagehide", handlePageExit);
      window.removeEventListener("beforeunload", handlePageExit);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [open, persistLocalDraft, canServerAutosaveDraft, triggerServerDraftSave]);

  const handleDiscardDraft = async () => {
    const activeDraftId = !initialVehicle
      ? serverVehicleIdRef.current || serverDraftVehicle?.id
      : undefined;

    removeVehicleDraftFromStorage(storageKey);
    setRestoredFromDraft(false);
    setAutosaveStatus("idle");
    skipNextDirtyRef.current = true;
    isDirtyRef.current = false;

    if (activeDraftId && onDiscardDraft) {
      await onDiscardDraft(String(activeDraftId));
      serverVehicleIdRef.current = undefined;
    }

    if (initialVehicle) {
      setBrandModel(initialVehicle.brandModel || "");
      setLicensePlate(initialVehicle.licensePlate || "");
    } else {
      setBrandModel("");
      setLicensePlate("");
    }
    setTanks(buildDefaultTanks());
  };

  const handleAddTank = () => {
    setTanks((prev) => [
      ...prev,
      {
        name: `Бак ${prev.length + 1}`,
        capacityLiters: "",
        fuelConsumption: "",
        fuelTypeId: prev[prev.length - 1]?.fuelTypeId || fuelTypes[0]?.id || "",
      },
    ]);
  };

  const handleRemoveTank = (index: number) => {
    setTanks((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleTankChange = (
    index: number,
    field: keyof TankDraft,
    value: string,
  ) => {
    setTanks((prev) =>
      prev.map((tank, idx) =>
        idx === index ? { ...tank, [field]: value } : tank,
      ),
    );
  };

  const totalLiters = tanks.reduce((acc, t) => {
    const val = parseFloat(t.capacityLiters);
    return acc + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandModel.trim() || !licensePlate.trim()) return;

    try {
      isSubmittingFinalRef.current = true;
      setSubmitting(true);
      await onSave(
        buildPayload(false),
        serverVehicleIdRef.current || initialVehicle?.id,
      );
      removeVehicleDraftFromStorage(storageKey);
      isDirtyRef.current = false;
    } finally {
      setSubmitting(false);
      isSubmittingFinalRef.current = false;
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <form onSubmit={handleSubmit}>
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontWeight: 700,
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              flexWrap: "wrap",
            }}
          >
            <span>
              {initialVehicle
                ? `Редактировать тягач ${initialVehicle.licensePlate}`
                : "Новый тягач / автомобиль"}
            </span>
            {autosaveStatus === "saving" && (
              <Chip
                size="small"
                variant="outlined"
                color="default"
                label="Сохранение черновика..."
              />
            )}
            {autosaveStatus === "saved" && (
              <Chip
                size="small"
                variant="outlined"
                color="success"
                label="Черновик сохранён на сервере"
              />
            )}
          </Box>
          <IconButton size="small" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5} sx={{ pt: 0.5 }}>
            {restoredFromDraft && (
              <Alert
                severity="info"
                sx={{ borderRadius: 2 }}
                action={
                  <Button
                    color="inherit"
                    size="small"
                    onClick={handleDiscardDraft}
                    sx={{ textTransform: "none" }}
                  >
                    Удалить черновик
                  </Button>
                }
              >
                Восстановлен сохранённый черновик машины — можно продолжить
                заполнение.
              </Alert>
            )}

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Марка, модель"
                  placeholder="Например: DAYUN CGC 4180"
                  fullWidth
                  required
                  autoFocus
                  value={brandModel}
                  onChange={(e) => setBrandModel(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Гос. номер"
                  placeholder="Например: С 552 КА 198"
                  fullWidth
                  required
                  value={licensePlate}
                  onChange={(e) => setLicensePlate(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Paper
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    bgcolor: "grey.50",
                    borderRadius: 2,
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <LocalGasStationIcon color="warning" fontSize="small" />
                    <Typography variant="body2" color="text.secondary">
                      Объём баков:
                    </Typography>
                  </Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    {totalLiters} л
                  </Typography>
                </Paper>
              </Grid>
            </Grid>

            {/* Блок баков автомобиля */}
            <Box>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  mb: 1.5,
                }}
              >
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  Топливные баки и нормы расхода ({tanks.length})
                </Typography>
                <Button
                  type="button"
                  size="small"
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={handleAddTank}
                  sx={{ textTransform: "none", borderRadius: 2 }}
                >
                  Добавить бак
                </Button>
              </Box>

              {tanks.length === 0 ? (
                <Paper
                  variant="outlined"
                  sx={{
                    p: 2.5,
                    textAlign: "center",
                    borderStyle: "dashed",
                    borderRadius: 2,
                  }}
                >
                  <Typography variant="body2" color="text.secondary">
                    Баки не указаны. Нажмите «Добавить бак», чтобы указать
                    объём, тип топлива и норму расхода.
                  </Typography>
                </Paper>
              ) : (
                <Stack spacing={1.5}>
                  {tanks.map((tank, index) => (
                    <Paper
                      key={index}
                      variant="outlined"
                      sx={{
                        p: 1.5,
                        borderRadius: 2,
                        bgcolor: "background.paper",
                      }}
                    >
                      <Grid
                        container
                        spacing={1.5}
                        sx={{ alignItems: "center" }}
                      >
                        <Grid size={{ xs: 12, sm: 2.5 }}>
                          <TextField
                            label="Название"
                            size="small"
                            fullWidth
                            value={tank.name}
                            onChange={(e) =>
                              handleTankChange(index, "name", e.target.value)
                            }
                          />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 2.5 }}>
                          <TextField
                            label="Объём"
                            type="number"
                            size="small"
                            fullWidth
                            required
                            slotProps={{
                              inputLabel: { shrink: true },
                              htmlInput: { step: "0.1", min: "0" },
                              input: {
                                endAdornment: (
                                  <InputAdornment position="end">
                                    л
                                  </InputAdornment>
                                ),
                              },
                            }}
                            value={tank.capacityLiters}
                            onChange={(e) =>
                              handleTankChange(
                                index,
                                "capacityLiters",
                                e.target.value,
                              )
                            }
                          />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 3 }}>
                          <TextField
                            label="Норма расхода"
                            type="number"
                            size="small"
                            fullWidth
                            slotProps={{
                              inputLabel: { shrink: true },
                              htmlInput: { step: "0.01", min: "0" },
                              input: {
                                endAdornment: (
                                  <InputAdornment position="end">
                                    л/100км
                                  </InputAdornment>
                                ),
                              },
                            }}
                            value={tank.fuelConsumption}
                            onChange={(e) =>
                              handleTankChange(
                                index,
                                "fuelConsumption",
                                e.target.value,
                              )
                            }
                          />
                        </Grid>
                        <Grid size={{ xs: 10, sm: 3 }}>
                          <TextField
                            select
                            label="Тип топлива"
                            size="small"
                            fullWidth
                            value={tank.fuelTypeId}
                            onChange={(e) =>
                              handleTankChange(
                                index,
                                "fuelTypeId",
                                e.target.value,
                              )
                            }
                          >
                            <MenuItem value="">
                              <em>Не выбрано</em>
                            </MenuItem>
                            {fuelTypes.map((ft) => (
                              <MenuItem key={ft.id} value={ft.id}>
                                {ft.name}
                              </MenuItem>
                            ))}
                          </TextField>
                        </Grid>
                        <Grid
                          size={{ xs: 2, sm: 1 }}
                          sx={{ display: "flex", justifyContent: "flex-end" }}
                        >
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleRemoveTank(index)}
                            title="Удалить бак"
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Grid>
                      </Grid>
                    </Paper>
                  ))}
                </Stack>
              )}
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} sx={{ textTransform: "none" }}>
            Отмена
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={submitting}
            sx={{ textTransform: "none" }}
          >
            {submitting
              ? "Сохранение..."
              : initialVehicle
                ? "Сохранить изменения"
                : "Сохранить тягач"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

interface TrailerDialogProps {
  open: boolean;
  initialTrailer?: any | null;
  onClose: () => void;
  onSave: (payload: TrailerPayload, id?: string) => Promise<void>;
}

export function TrailerDialog({
  open,
  initialTrailer,
  onClose,
  onSave,
}: TrailerDialogProps) {
  const [brandModel, setBrandModel] = useState("");
  const [licensePlate, setLicensePlate] = useState("");
  const [garageNumber, setGarageNumber] = useState("");
  const [payloadCapacity, setPayloadCapacity] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialTrailer) {
      setBrandModel(initialTrailer.brandModel || "");
      setLicensePlate(initialTrailer.licensePlate || "");
      setGarageNumber(initialTrailer.garageNumber || "");
      setPayloadCapacity(
        initialTrailer.payloadCapacity != null
          ? String(initialTrailer.payloadCapacity)
          : "",
      );
    } else {
      setBrandModel("");
      setLicensePlate("");
      setGarageNumber("");
      setPayloadCapacity("");
    }
  }, [open, initialTrailer]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandModel.trim() || !licensePlate.trim()) return;
    try {
      setSubmitting(true);
      await onSave(
        {
          brandModel: brandModel.trim(),
          licensePlate: licensePlate.trim().toUpperCase(),
          garageNumber: garageNumber.trim() || undefined,
          payloadCapacity: payloadCapacity
            ? parseFloat(payloadCapacity)
            : undefined,
        },
        initialTrailer?.id,
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <form onSubmit={handleSubmit}>
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontWeight: 700,
          }}
        >
          {initialTrailer
            ? `Редактировать прицеп ${initialTrailer.licensePlate}`
            : "Новый прицеп / полуприцеп"}
          <IconButton size="small" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5} sx={{ pt: 0.5 }}>
            <TextField
              label="Марка, модель прицепа"
              placeholder="Например: Schmitz Cargobull SKO 24"
              fullWidth
              required
              autoFocus
              value={brandModel}
              onChange={(e) => setBrandModel(e.target.value)}
            />
            <TextField
              label="Гос. номер"
              placeholder="Например: АА 1234 78"
              fullWidth
              required
              value={licensePlate}
              onChange={(e) => setLicensePlate(e.target.value)}
            />
            <TextField
              label="Гаражный номер"
              placeholder="Например: П-014 или 104"
              fullWidth
              value={garageNumber}
              onChange={(e) => setGarageNumber(e.target.value)}
            />
            <TextField
              label="Грузоподъёмность"
              type="number"
              slotProps={{
                htmlInput: { step: "0.01", min: "0" },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">тонн</InputAdornment>
                  ),
                },
              }}
              fullWidth
              value={payloadCapacity}
              onChange={(e) => setPayloadCapacity(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} sx={{ textTransform: "none" }}>
            Отмена
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={submitting}
            sx={{ textTransform: "none" }}
          >
            {submitting
              ? "Сохранение..."
              : initialTrailer
                ? "Сохранить изменения"
                : "Сохранить прицеп"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

interface FuelDialogProps {
  open: boolean;
  initialFuel?: any | null;
  onClose: () => void;
  onSave: (payload: FuelFormPayload, id?: string) => Promise<void>;
}

export function FuelDialog({
  open,
  initialFuel,
  onClose,
  onSave,
}: FuelDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialFuel) {
      setName(initialFuel.name || "");
      setDescription(initialFuel.description || "");
    } else {
      setName("");
      setDescription("");
    }
  }, [open, initialFuel]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      setSubmitting(true);
      await onSave(
        {
          name: name.trim(),
          description: description.trim() || undefined,
        },
        initialFuel?.id,
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={handleSubmit}>
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontWeight: 700,
          }}
        >
          {initialFuel ? "Редактировать марку топлива" : "Новая марка топлива"}
          <IconButton size="small" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5} sx={{ pt: 0.5 }}>
            <TextField
              label="Название (марка)"
              placeholder="Например: ДТ, АИ-95"
              fullWidth
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <TextField
              label="Описание (необязательно)"
              placeholder="Дизельное топливо зимнее"
              fullWidth
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} sx={{ textTransform: "none" }}>
            Отмена
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={submitting}
            sx={{ textTransform: "none" }}
          >
            {submitting
              ? "Сохранение..."
              : initialFuel
                ? "Сохранить изменения"
                : "Добавить"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
