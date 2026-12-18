"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Stack,
  Alert,
  TextField,
  MenuItem,
  InputAdornment,
  Button,
  Box,
  Typography,
  TableContainer,
  Paper,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Chip,
  Tooltip,
  Divider,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import LocalGasStationIcon from "@mui/icons-material/LocalGasStation";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import {
  Waybill,
  WaybillStatus,
  UpdateWaybillPayload,
  RefuelUnit,
  VehicleTankRef,
} from "../waybillsApi";
import {
  addMinutesToDateTimeLocal,
  toInputDate,
  toDateTimeLocalInput,
  getNowDateTimeLocal,
  shouldIgnoreDialogEscapeClose,
  validateRequiredTanks,
} from "./waybillUtils";
import { MskDateTimeField } from "./MskDateTimeField";
import { HelpHint } from "./HelpHint";
import { CopyableErrorAlert } from "./CopyableErrorAlert";
import {
  filterOtherEditors,
  formatEditorsLabel,
  RealtimePresenceEditor,
  useRealtimePresence,
} from "@/services/realtimeClient";

const GAS_KG_TO_LITERS = 0.34; // 10 кг газа = 3,4 л топлива

interface RefuelDraft {
  id?: string;
  refuelDate: string;
  tankId: string;
  fuelTypeId: string;
  unit: RefuelUnit;
  quantity: string;
  adblueLiters: string;
}

interface TelemetrySnapshot {
  endOdometer: string;
  adblueEnd: string;
  actualStartAt: string;
  actualEndAt: string;
  preTripMedicalAt: string;
  postTripMedicalAt: string;
  tankEndById: Record<string, string>;
  tankNormById: Record<string, string>;
  closingStatus: WaybillStatus;
  refuels: RefuelDraft[];
}

interface TripFuelCalculation {
  distanceKm: number | null;
  spentLiters: number;
  remainingTotalLiters: number;
  perTankEndMap: Record<string, string>;
}

function parseDecimal(val: unknown): number {
  if (val === null || val === undefined || val === "") return NaN;
  if (typeof val === "number") return Number.isFinite(val) ? val : NaN;
  const normalized = String(val).trim().replace(",", ".");
  if (!normalized) return NaN;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : NaN;
}

function calcLiters(qtyStr: string, unit: RefuelUnit): number {
  const qty = parseDecimal(qtyStr);
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  return unit === "KG"
    ? Number((qty * GAS_KG_TO_LITERS).toFixed(2))
    : Number(qty.toFixed(2));
}

function isGasName(name?: string): boolean {
  if (!name) return false;
  return /(газ|метан|пропан|кпг|суг|cng|lng|lpg)/i.test(name);
}

function parseNormNumber(tank: VehicleTankRef): number {
  const tankRecord = tank as unknown as Record<string, unknown>;
  const raw = tank.fuelConsumption ?? tankRecord.fuel_consumption;
  const num = parseDecimal(raw);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function resolveEffectiveTankNorm(
  tank: VehicleTankRef,
  tankNormById?: Record<string, string>,
): number {
  const tid = String(tank.id);
  const rawOverride = tankNormById?.[tid];
  if (rawOverride !== undefined && rawOverride.trim() !== "") {
    const parsed = parseDecimal(rawOverride);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return parseNormNumber(tank);
}

function resolveTankFuelLabel(
  tank: VehicleTankRef,
  fuelTypes: Array<{ id: string; name: string }>,
): string {
  if (tank.fuelType?.name) return tank.fuelType.name;
  const fid = tank.fuelTypeId || tank.fuelType?.id;
  if (fid) {
    const matched = fuelTypes.find((f) => String(f.id) === String(fid));
    if (matched?.name) return matched.name;
  }
  return "Тип топлива не указан";
}

function formatTankOptionLabel(
  tank: VehicleTankRef,
  fuelTypes: Array<{ id: string; name: string }>,
): string {
  const base = tank.name || `Бак ${tank.tankNumber ?? ""}`.trim();
  const details: string[] = [resolveTankFuelLabel(tank, fuelTypes)];
  if (tank.capacityLiters) details.push(`${tank.capacityLiters} л`);
  return details.length > 0 ? `${base} (${details.join(", ")})` : base;
}

function computeTripFuelCalculation(params: {
  tanks: VehicleTankRef[];
  fuelStart?: number | string | null;
  tankTelemetries?: Array<{
    tankId?: string | null;
    fuelStart?: number | null;
    fuelEnd?: number | null;
    fuelConsumption?: number | null;
    customFuelConsumption?: number | null;
  }>;
  tankNormById?: Record<string, string>;
  refuels?: Array<{ tankId?: string; quantity: string; unit: RefuelUnit }>;
  totalRefuelLiters: number;
  startOdometer?: number | string | null;
  endOdometerStr: string;
}): TripFuelCalculation {
  const {
    tanks,
    fuelStart,
    tankTelemetries = [],
    tankNormById,
    refuels = [],
    totalRefuelLiters,
    startOdometer,
    endOdometerStr,
  } = params;

  const parsedStartFuel = parseDecimal(fuelStart);
  const startFuel = Number.isFinite(parsedStartFuel) ? parsedStartFuel : 0;
  const availableFuel = Number((startFuel + totalRefuelLiters).toFixed(2));

  const parsedStartOdo = parseDecimal(startOdometer);
  const parsedEndOdo = parseDecimal(endOdometerStr);

  const distanceKm =
    Number.isFinite(parsedStartOdo) &&
    Number.isFinite(parsedEndOdo) &&
    parsedEndOdo >= parsedStartOdo
      ? Number((parsedEndOdo - parsedStartOdo).toFixed(2))
      : null;

  const totalNormPer100 = tanks.reduce(
    (acc, t) => acc + resolveEffectiveTankNorm(t, tankNormById),
    0,
  );

  let spentLiters = 0;
  if (distanceKm !== null) {
    spentLiters =
      totalNormPer100 > 0
        ? Number(((distanceKm * totalNormPer100) / 100).toFixed(2))
        : 0;
  }

  const remainingTotalLiters = Math.max(
    0,
    Number((availableFuel - spentLiters).toFixed(2)),
  );

  const startByTankId = new Map<string, number>();
  for (const wt of tankTelemetries) {
    if (wt?.tankId && wt.fuelStart !== null && wt.fuelStart !== undefined) {
      const val = parseDecimal(wt.fuelStart);
      if (Number.isFinite(val)) {
        startByTankId.set(String(wt.tankId), val);
      }
    }
  }

  const refuelsByTankId = new Map<string, number>();
  for (const r of refuels) {
    if (!r.tankId) continue;
    const tid = String(r.tankId);
    refuelsByTankId.set(
      tid,
      Number(
        ((refuelsByTankId.get(tid) ?? 0) + calcLiters(r.quantity, r.unit)).toFixed(
          2,
        ),
      ),
    );
  }

  const perTankEndMap: Record<string, string> = {};
  if (tanks.length > 0) {
    const hasPerTankStart = tanks.some((t) => startByTankId.has(String(t.id)));
    const fallbackPerTank =
      tanks.length >= 2
        ? Number((remainingTotalLiters / tanks.length).toFixed(2))
        : remainingTotalLiters;

    for (const tank of tanks) {
      const tid = String(tank.id);
      let tankRemaining = fallbackPerTank;
      if (hasPerTankStart) {
        const tankStart = startByTankId.get(tid) ?? 0;
        const tankRef = refuelsByTankId.get(tid) ?? 0;
        const tankNorm = resolveEffectiveTankNorm(tank, tankNormById);
        const tankSpent =
          distanceKm !== null && tankNorm > 0
            ? Number(((distanceKm * tankNorm) / 100).toFixed(2))
            : 0;
        tankRemaining = Math.max(
          0,
          Number((tankStart + tankRef - tankSpent).toFixed(2)),
        );
      }
      const cap = parseDecimal(tank.capacityLiters);
      const clamped =
        Number.isFinite(cap) && cap > 0
          ? Math.min(tankRemaining, cap)
          : tankRemaining;
      perTankEndMap[tid] = String(Number(clamped.toFixed(2)));
    }
  }

  return {
    distanceKm,
    spentLiters,
    remainingTotalLiters,
    perTankEndMap,
  };
}

export type WaybillTelemetryDialogProps = {
  waybill: Waybill | null;
  vehicles?: any[];
  fuelTypes: Array<{ id: string; name: string }>;
  activeEditors?: RealtimePresenceEditor[];
  onClose: () => void;
  onSubmit: (id: string, payload: UpdateWaybillPayload) => Promise<void>;
};

export function WaybillTelemetryDialog({
  waybill,
  vehicles = [],
  fuelTypes,
  activeEditors = [],
  onClose,
  onSubmit,
}: WaybillTelemetryDialogProps) {
  useRealtimePresence({
    entityType: "waybill",
    entityId: waybill?.id,
    enabled: Boolean(waybill?.id),
    target: "telemetry",
    targetLabel: "закрытие / заправки",
  });

  const otherEditors = filterOtherEditors(activeEditors);
  const [endOdometer, setEndOdometer] = useState("");
  const [adblueEnd, setAdblueEnd] = useState("");
  const [actualStartAt, setActualStartAt] = useState("");
  const [actualEndAt, setActualEndAt] = useState("");
  const [preTripMedicalAt, setPreTripMedicalAt] = useState("");
  const [postTripMedicalAt, setPostTripMedicalAt] = useState("");
  const postTripMedicalTouchedRef = useRef(false);
  const [tankEndById, setTankEndById] = useState<Record<string, string>>({});
  const [tankNormById, setTankNormById] = useState<Record<string, string>>({});
  const [manuallyEditedTanks, setManuallyEditedTanks] = useState<
    Record<string, boolean>
  >({});
  const [closingStatus, setClosingStatus] = useState<WaybillStatus>("CLOSED");
  const [refuels, setRefuels] = useState<RefuelDraft[]>([]);
  const [updating, setUpdating] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);

  const initializedWaybillKeyRef = useRef<string | null>(null);
  const latestSnapshotRef = useRef<TelemetrySnapshot | null>(null);
  const lastSavedSigRef = useRef<string>("");

  const vehicleTanks = useMemo<VehicleTankRef[]>(() => {
    const vehicle = waybill?.vehicle;
    if (!vehicle?.id) return [];
    const directTanks = vehicle.tanks;
    if (Array.isArray(directTanks) && directTanks.length > 0) {
      return directTanks.map((t, idx) => ({
        ...t,
        id: String(t.id ?? idx),
      }));
    }
    const matchedVehicle = vehicles.find(
      (v) => String(v.id) === String(vehicle.id),
    );
    if (Array.isArray(matchedVehicle?.tanks)) {
      return matchedVehicle.tanks.map((t: any, idx: number) => ({
        ...t,
        id: String(t.id ?? idx),
      }));
    }
    return [];
  }, [waybill, vehicles]);

  const defaultTankId = useMemo(
    () => (vehicleTanks[0]?.id ? String(vehicleTanks[0].id) : ""),
    [vehicleTanks],
  );

  const defaultFuelTypeId = useMemo(() => {
    const firstTank = vehicleTanks[0];
    const vehicle = waybill?.vehicle;
    return (
      firstTank?.fuelTypeId ||
      firstTank?.fuelType?.id ||
      vehicle?.tanks?.[0]?.fuelTypeId ||
      vehicle?.tanks?.[0]?.fuelType?.id ||
      fuelTypes[0]?.id ||
      ""
    );
  }, [vehicleTanks, waybill, fuelTypes]);

  const totalRefuelLiters = useMemo(
    () =>
      Number(
        refuels
          .reduce((sum, r) => sum + calcLiters(r.quantity, r.unit), 0)
          .toFixed(2),
      ),
    [refuels],
  );

  const totalAdblueLiters = useMemo(
    () =>
      Number(
        refuels
          .reduce((sum, r) => {
            const v = parseDecimal(r.adblueLiters);
            return sum + (Number.isFinite(v) ? v : 0);
          }, 0)
          .toFixed(2),
      ),
    [refuels],
  );

  const tripCalc = useMemo(
    () =>
      computeTripFuelCalculation({
        tanks: vehicleTanks,
        fuelStart: waybill?.telemetry?.fuelStart,
        tankTelemetries: waybill?.telemetry?.tanks,
        tankNormById,
        refuels,
        totalRefuelLiters,
        startOdometer: waybill?.telemetry?.startOdometer,
        endOdometerStr: endOdometer,
      }),
    [
      vehicleTanks,
      waybill?.telemetry?.fuelStart,
      waybill?.telemetry?.tanks,
      waybill?.telemetry?.startOdometer,
      tankNormById,
      refuels,
      totalRefuelLiters,
      endOdometer,
    ],
  );

  const summedTankEnd = useMemo<number | null>(() => {
    let hasAny = false;
    let total = 0;
    for (const tank of vehicleTanks) {
      const raw = tankEndById[String(tank.id)];
      if (raw !== undefined && raw.trim() !== "") {
        const num = parseDecimal(raw);
        if (Number.isFinite(num)) {
          hasAny = true;
          total += num;
        }
      }
    }
    return hasAny ? Number(total.toFixed(2)) : null;
  }, [vehicleTanks, tankEndById]);

  const applyAutoTankEnd = useCallback(
    (
      forceAll = false,
      currentEndOdo = endOdometer,
      currentRefs = refuels,
      currentNormById = tankNormById,
    ) => {
      if (vehicleTanks.length === 0) return;
      const refuelSum = Number(
        currentRefs
          .reduce((sum, r) => sum + calcLiters(r.quantity, r.unit), 0)
          .toFixed(2),
      );
      const { perTankEndMap } = computeTripFuelCalculation({
        tanks: vehicleTanks,
        fuelStart: waybill?.telemetry?.fuelStart,
        tankTelemetries: waybill?.telemetry?.tanks,
        tankNormById: currentNormById,
        refuels: currentRefs,
        totalRefuelLiters: refuelSum,
        startOdometer: waybill?.telemetry?.startOdometer,
        endOdometerStr: currentEndOdo,
      });

      setTankEndById((prev) => {
        const next = { ...prev };
        for (const tank of vehicleTanks) {
          const tid = String(tank.id);
          if (forceAll || !manuallyEditedTanks[tid]) {
            next[tid] = perTankEndMap[tid] ?? "";
          }
        }
        return next;
      });

      if (forceAll) {
        setManuallyEditedTanks({});
      }
    },
    [
      vehicleTanks,
      waybill?.telemetry?.fuelStart,
      waybill?.telemetry?.tanks,
      waybill?.telemetry?.startOdometer,
      endOdometer,
      refuels,
      tankNormById,
      manuallyEditedTanks,
    ],
  );

  const handleEndOdometerChange = (nextEndOdo: string) => {
    setEndOdometer(nextEndOdo);
    if (initializedWaybillKeyRef.current) {
      applyAutoTankEnd(false, nextEndOdo, refuels);
    }
  };

  const buildPayloadFromSnapshot = useCallback(
    (
      snap: TelemetrySnapshot,
      options?: { keepSheetOpen?: boolean },
    ): UpdateWaybillPayload | null => {
      if (!waybill) return null;
      const keepSheetOpen = Boolean(options?.keepSheetOpen);

      const existingTankMap = new Map<
        string,
        {
          fuelStart?: number | null;
          fuelEnd?: number | null;
          customFuelConsumption?: number | null;
        }
      >();
      for (const wt of waybill.telemetry?.tanks ?? []) {
        if (wt?.tankId) {
          existingTankMap.set(String(wt.tankId), {
            fuelStart: wt.fuelStart ?? null,
            fuelEnd: wt.fuelEnd ?? null,
            customFuelConsumption: wt.customFuelConsumption ?? null,
          });
        }
      }

      const tankTelemetries =
        vehicleTanks.length > 0
          ? vehicleTanks.map((tank) => {
              const tid = String(tank.id);
              const rawEnd = snap.tankEndById[tid];
              const rawNorm = snap.tankNormById?.[tid];
              const prev = existingTankMap.get(tid);
              const parsedEnd =
                rawEnd !== undefined && rawEnd.trim() !== ""
                  ? parseDecimal(rawEnd)
                  : (prev?.fuelEnd ?? null);
              const baseNorm = parseNormNumber(tank);
              let resolvedCustomNorm: number | null = null;
              if (rawNorm !== undefined && rawNorm.trim() !== "") {
                const parsedNorm = parseDecimal(rawNorm);
                if (Number.isFinite(parsedNorm) && parsedNorm >= 0) {
                  const roundedNorm = Number(parsedNorm.toFixed(2));
                  const matchesBase =
                    baseNorm > 0 && Math.abs(roundedNorm - baseNorm) < 0.001;
                  resolvedCustomNorm =
                    matchesBase && prev?.customFuelConsumption == null
                      ? null
                      : roundedNorm;
                }
              }
              return {
                tankId: tid,
                fuelStart: prev?.fuelStart ?? null,
                fuelEnd:
                  parsedEnd !== null && Number.isFinite(parsedEnd)
                    ? Number(parsedEnd.toFixed(2))
                    : null,
                fuelConsumption: resolvedCustomNorm,
              };
            })
          : undefined;

      const preparedRefuelings = snap.refuels
        .filter((r) => {
          const q = parseDecimal(r.quantity);
          const a = parseDecimal(r.adblueLiters);
          return (
            (Number.isFinite(q) && q > 0) ||
            (Number.isFinite(a) && a > 0) ||
            Boolean(r.fuelTypeId) ||
            Boolean(r.tankId)
          );
        })
        .map((r) => {
          const q = parseDecimal(r.quantity);
          const a = parseDecimal(r.adblueLiters);
          return {
            id: r.id,
            refuelDate: r.refuelDate,
            tankId: r.tankId || null,
            fuelTypeId: r.fuelTypeId || null,
            unit: r.unit,
            quantity: Number.isFinite(q) && q > 0 ? Number(q.toFixed(2)) : 0,
            adblueLiters:
              Number.isFinite(a) && a > 0 ? Number(a.toFixed(2)) : 0,
          };
        });

      let hasAnyTankEnd = false;
      let calculatedTotalFuelEnd = 0;
      for (const tank of vehicleTanks) {
        const raw = snap.tankEndById[String(tank.id)];
        if (raw !== undefined && raw.trim() !== "") {
          const num = parseDecimal(raw);
          if (Number.isFinite(num)) {
            hasAnyTankEnd = true;
            calculatedTotalFuelEnd += num;
          }
        }
      }
      calculatedTotalFuelEnd = Number(calculatedTotalFuelEnd.toFixed(2));

      const calculatedFuelGiven = Number(
        snap.refuels
          .reduce((sum, r) => sum + calcLiters(r.quantity, r.unit), 0)
          .toFixed(2),
      );

      const resolvedFuelEnd =
        vehicleTanks.length > 0
          ? hasAnyTankEnd
            ? calculatedTotalFuelEnd
            : null
          : (waybill.telemetry?.fuelEnd ?? null);

      const parsedAdblueEnd = parseDecimal(snap.adblueEnd);
      const resolvedAdblueEnd =
        snap.adblueEnd.trim() !== "" && Number.isFinite(parsedAdblueEnd)
          ? Number(parsedAdblueEnd.toFixed(2))
          : null;

      const targetStatus: WaybillStatus = keepSheetOpen
        ? waybill.status === "CLOSED"
          ? "CLOSED"
          : waybill.status
        : snap.closingStatus;

      const resolvedActualStartAt = keepSheetOpen
        ? (waybill.actualStartAt ?? null)
        : snap.actualStartAt.trim()
          ? snap.actualStartAt.trim()
          : null;

      const resolvedActualEndAt = keepSheetOpen
        ? (waybill.actualEndAt ?? null)
        : snap.actualEndAt.trim()
          ? snap.actualEndAt.trim()
          : targetStatus === "CLOSED"
            ? snap.actualEndAt || getNowDateTimeLocal()
            : null;

      const resolvedPreTripMedicalAt = keepSheetOpen
        ? (waybill.preTripMedicalAt ?? null)
        : snap.preTripMedicalAt.trim()
          ? snap.preTripMedicalAt.trim()
          : null;

      const resolvedPostTripMedicalAt = keepSheetOpen
        ? (waybill.postTripMedicalAt ?? null)
        : snap.postTripMedicalAt.trim()
          ? snap.postTripMedicalAt.trim()
          : null;

      const parsedEndOdo = parseDecimal(snap.endOdometer);

      return {
        endOdometer:
          snap.endOdometer.trim() !== "" && Number.isFinite(parsedEndOdo)
            ? parsedEndOdo
            : null,
        fuelGiven: calculatedFuelGiven,
        fuelEnd: resolvedFuelEnd,
        adblueEnd: resolvedAdblueEnd,
        actualStartAt: resolvedActualStartAt,
        actualEndAt: resolvedActualEndAt,
        preTripMedicalAt: resolvedPreTripMedicalAt,
        postTripMedicalAt: resolvedPostTripMedicalAt,
        tankTelemetries,
        status: targetStatus,
        refuelings: preparedRefuelings,
      };
    },
    [waybill, vehicleTanks],
  );

  useEffect(() => {
    const snap: TelemetrySnapshot = {
      endOdometer,
      adblueEnd,
      actualStartAt,
      actualEndAt,
      preTripMedicalAt,
      postTripMedicalAt,
      tankEndById,
      tankNormById,
      closingStatus,
      refuels,
    };
    latestSnapshotRef.current = snap;
  }, [
    endOdometer,
    adblueEnd,
    actualStartAt,
    actualEndAt,
    preTripMedicalAt,
    postTripMedicalAt,
    tankEndById,
    tankNormById,
    closingStatus,
    refuels,
  ]);

  useEffect(() => {
    if (!waybill) {
      initializedWaybillKeyRef.current = null;
      lastSavedSigRef.current = "";
      setSaveError(null);
      return;
    }

    const waybillKey = `${waybill.id}:${waybill.status}`;
    if (initializedWaybillKeyRef.current === waybillKey) {
      return;
    }
    initializedWaybillKeyRef.current = waybillKey;
    setSaveError(null);
    setManuallyEditedTanks({});

    const fallbackTankId = vehicleTanks[0]?.id
      ? String(vehicleTanks[0].id)
      : "";
    const fallbackFuelId =
      vehicleTanks[0]?.fuelTypeId ||
      vehicleTanks[0]?.fuelType?.id ||
      fuelTypes[0]?.id ||
      "";

    const initEndOdometer =
      waybill.telemetry?.endOdometer != null
        ? String(waybill.telemetry.endOdometer)
        : "";
    const initAdblueEnd =
      waybill.telemetry?.adblueEnd != null
        ? String(waybill.telemetry.adblueEnd)
        : "";

    const nextStatus: WaybillStatus =
      waybill.status === "CREATED" || waybill.status === "IN_PROGRESS"
        ? "CLOSED"
        : waybill.status;

    const existingStartTime = toDateTimeLocalInput(waybill.actualStartAt);
    const initActualStartAt =
      existingStartTime ||
      toDateTimeLocalInput(waybill.plannedStartAt) ||
      toDateTimeLocalInput(waybill.issueDate) ||
      "";

    const existingCloseTime = toDateTimeLocalInput(waybill.actualEndAt);
    const initActualEndAt =
      existingCloseTime ||
      (nextStatus === "CLOSED" ? getNowDateTimeLocal() : "");

    const initPreTripMedicalAt = toDateTimeLocalInput(waybill.preTripMedicalAt);
    const existingPostTripMedical = toDateTimeLocalInput(
      waybill.postTripMedicalAt,
    );
    const initPostTripMedicalAt =
      existingPostTripMedical ||
      (waybill.status !== "CLOSED" && initActualEndAt
        ? addMinutesToDateTimeLocal(initActualEndAt, 20)
        : "");
    postTripMedicalTouchedRef.current =
      Boolean(existingPostTripMedical) || waybill.status === "CLOSED";

    const existingRefs: RefuelDraft[] = Array.isArray(waybill.refuelings)
      ? waybill.refuelings.map((r) => {
          const resolvedTankId = r.tankId
            ? String(r.tankId)
            : r.tank?.id
              ? String(r.tank.id)
              : fallbackTankId;
          const matchedTank = vehicleTanks.find(
            (t) => String(t.id) === resolvedTankId,
          );
          const resolvedFuelId =
            r.fuelTypeId ||
            r.fuelType?.id ||
            matchedTank?.fuelTypeId ||
            matchedTank?.fuelType?.id ||
            fallbackFuelId;

          return {
            id: r.id,
            refuelDate: toInputDate(r.refuelDate || waybill.issueDate),
            tankId: resolvedTankId,
            fuelTypeId: resolvedFuelId,
            unit: r.unit === "KG" ? "KG" : "LITERS",
            quantity: r.quantity != null ? String(r.quantity) : "",
            adblueLiters:
              r.adblueLiters != null && r.adblueLiters > 0
                ? String(r.adblueLiters)
                : "",
          };
        })
      : [];

    const initialRefuelSum = Number(
      existingRefs
        .reduce((sum, r) => sum + calcLiters(r.quantity, r.unit), 0)
        .toFixed(2),
    );

    const endMap: Record<string, string> = {};
    const normMap: Record<string, string> = {};
    const savedTankMap = new Map<string, number | null | undefined>();
    const savedNormMap = new Map<string, number | null | undefined>();
    for (const wt of waybill.telemetry?.tanks ?? []) {
      if (wt?.tankId) {
        savedTankMap.set(String(wt.tankId), wt.fuelEnd);
        const normFromWt =
          wt.customFuelConsumption !== undefined &&
          wt.customFuelConsumption !== null
            ? wt.customFuelConsumption
            : wt.fuelConsumption;
        if (normFromWt !== undefined && normFromWt !== null) {
          savedNormMap.set(String(wt.tankId), normFromWt);
        }
      }
    }

    for (const tank of vehicleTanks) {
      const tid = String(tank.id);
      const savedNorm = savedNormMap.get(tid);
      if (savedNorm !== null && savedNorm !== undefined) {
        normMap[tid] = String(savedNorm);
      } else {
        const baseNorm = parseNormNumber(tank);
        normMap[tid] = baseNorm > 0 ? String(baseNorm) : "";
      }
    }

    const { perTankEndMap } = computeTripFuelCalculation({
      tanks: vehicleTanks,
      fuelStart: waybill.telemetry?.fuelStart,
      tankTelemetries: waybill.telemetry?.tanks,
      tankNormById: normMap,
      refuels: existingRefs,
      totalRefuelLiters: initialRefuelSum,
      startOdometer: waybill.telemetry?.startOdometer,
      endOdometerStr: initEndOdometer,
    });

    for (const tank of vehicleTanks) {
      const tid = String(tank.id);
      const savedVal = savedTankMap.get(tid);
      if (savedVal !== null && savedVal !== undefined) {
        endMap[tid] = String(savedVal);
      } else {
        endMap[tid] = perTankEndMap[tid] ?? "";
      }
    }

    setEndOdometer(initEndOdometer);
    setAdblueEnd(initAdblueEnd);
    setClosingStatus(nextStatus);
    setActualStartAt(initActualStartAt);
    setActualEndAt(initActualEndAt);
    setPreTripMedicalAt(initPreTripMedicalAt);
    setPostTripMedicalAt(initPostTripMedicalAt);
    setTankEndById(endMap);
    setTankNormById(normMap);
    setRefuels(existingRefs);

    const initialSnap: TelemetrySnapshot = {
      endOdometer: initEndOdometer,
      adblueEnd: initAdblueEnd,
      actualStartAt: initActualStartAt,
      actualEndAt: initActualEndAt,
      preTripMedicalAt: initPreTripMedicalAt,
      postTripMedicalAt: initPostTripMedicalAt,
      tankEndById: endMap,
      tankNormById: normMap,
      closingStatus: nextStatus,
      refuels: existingRefs,
    };
    latestSnapshotRef.current = initialSnap;
    const initialPayload = buildPayloadFromSnapshot(initialSnap, {
      keepSheetOpen: true,
    });
    lastSavedSigRef.current = initialPayload
      ? JSON.stringify(initialPayload)
      : "";
  }, [waybill, vehicleTanks, fuelTypes, buildPayloadFromSnapshot]);

  const handleClosingStatusChange = (nextStatus: WaybillStatus) => {
    setClosingStatus(nextStatus);
    if (nextStatus === "CLOSED" && !actualEndAt.trim()) {
      setActualEndAt(getNowDateTimeLocal());
    }
  };

  const handleTankEndChange = (tankId: string, value: string) => {
    const tid = String(tankId);
    setManuallyEditedTanks((prev) => ({ ...prev, [tid]: true }));
    setTankEndById((prev) => ({
      ...prev,
      [tid]: value,
    }));
  };

  const handleTankNormChange = (tankId: string, value: string) => {
    const tid = String(tankId);
    const nextNormMap = {
      ...tankNormById,
      [tid]: value,
    };
    setTankNormById(nextNormMap);
    if (initializedWaybillKeyRef.current) {
      applyAutoTankEnd(false, endOdometer, refuels, nextNormMap);
    }
  };

  const handleFillAllEndTanks = (modeType: "full" | "zero" | "clear") => {
    if (vehicleTanks.length === 0) return;
    setManuallyEditedTanks(
      Object.fromEntries(vehicleTanks.map((t) => [String(t.id), true])),
    );
    setTankEndById((prev) => {
      const next = { ...prev };
      for (const tank of vehicleTanks) {
        const tid = String(tank.id);
        if (modeType === "full") {
          const cap = parseDecimal(tank.capacityLiters);
          next[tid] =
            Number.isFinite(cap) && cap > 0 ? String(cap) : prev[tid] || "";
        } else if (modeType === "zero") {
          next[tid] = "0";
        } else {
          next[tid] = "";
        }
      }
      return next;
    });
  };

  const handleFillAllTanksWithRefuels = () => {
    if (vehicleTanks.length === 0) return;
    const baseDate = toInputDate(waybill?.issueDate);
    setRefuels(
      vehicleTanks.map((tank) => {
        const tid = String(tank.id);
        const fuelId =
          tank.fuelTypeId || tank.fuelType?.id || defaultFuelTypeId || "";
        const fuel = fuelTypes.find((f) => f.id === fuelId);
        return {
          refuelDate: baseDate,
          tankId: tid,
          fuelTypeId: fuelId,
          unit: isGasName(fuel?.name) ? "KG" : "LITERS",
          quantity: "",
          adblueLiters: "",
        };
      }),
    );
  };

  const handleAddRefuel = () => {
    const tank = vehicleTanks.find((t) => String(t.id) === defaultTankId);
    const fuelId =
      tank?.fuelTypeId || tank?.fuelType?.id || defaultFuelTypeId || "";
    const fuel = fuelTypes.find((f) => f.id === fuelId);

    setRefuels((prev) => [
      ...prev,
      {
        refuelDate: toInputDate(waybill?.issueDate),
        tankId: defaultTankId,
        fuelTypeId: fuelId,
        unit: isGasName(fuel?.name) ? "KG" : "LITERS",
        quantity: "",
        adblueLiters: "",
      },
    ]);
  };

  const handleRemoveRefuel = (index: number) => {
    setRefuels((prev) => {
      const next = prev.filter((_, i) => i !== index);
      applyAutoTankEnd(false, endOdometer, next);
      return next;
    });
  };

  const handleRefuelChange = (
    index: number,
    field: keyof RefuelDraft,
    value: string,
  ) => {
    setRefuels((prev) => {
      const next: RefuelDraft[] = prev.map((item, i) => {
        if (i !== index) return item;

        if (field === "tankId") {
          const tank = vehicleTanks.find((t) => String(t.id) === value);
          const nextFuelId =
            tank?.fuelTypeId || tank?.fuelType?.id || item.fuelTypeId;
          const fuel = fuelTypes.find((f) => f.id === nextFuelId);
          const nextUnit: RefuelUnit = isGasName(fuel?.name) ? "KG" : "LITERS";
          return {
            ...item,
            tankId: value,
            fuelTypeId: nextFuelId,
            unit: nextUnit,
          };
        }

        if (field === "fuelTypeId") {
          const fuel = fuelTypes.find((f) => f.id === value);
          const nextUnit: RefuelUnit = isGasName(fuel?.name) ? "KG" : "LITERS";
          return {
            ...item,
            fuelTypeId: value,
            unit: nextUnit,
          };
        }

        if (field === "unit") {
          const nextUnit: RefuelUnit = value === "KG" ? "KG" : "LITERS";
          return {
            ...item,
            unit: nextUnit,
          };
        }

        return {
          ...item,
          [field]: value,
        };
      });

      if (field === "quantity" || field === "unit") {
        applyAutoTankEnd(false, endOdometer, next);
      }
      return next;
    });
  };

  const handleDialogClose = async () => {
    if (updating) return;
    setSaveError(null);
    onClose();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waybill || updating) return;
    setSaveError(null);

    if (closingStatus === "CLOSED" && vehicleTanks.length > 0) {
      const tankError = validateRequiredTanks(
        vehicleTanks,
        tankEndById,
        "при возвращении",
      );
      if (tankError) {
        setSaveError(new Error(tankError));
        return;
      }
    }

    const snap: TelemetrySnapshot = {
      endOdometer,
      adblueEnd,
      actualStartAt:
        actualStartAt.trim() ||
        toDateTimeLocalInput(waybill.plannedStartAt) ||
        toDateTimeLocalInput(waybill.issueDate) ||
        "",
      actualEndAt:
        actualEndAt.trim() ||
        (closingStatus === "CLOSED" ? getNowDateTimeLocal() : ""),
      preTripMedicalAt,
      postTripMedicalAt,
      tankEndById,
      tankNormById,
      closingStatus,
      refuels,
    };
    const payload = buildPayloadFromSnapshot(snap, { keepSheetOpen: false });
    if (!payload) return;

    try {
      setUpdating(true);
      await onSubmit(waybill.id, payload);
      lastSavedSigRef.current = JSON.stringify(payload);
      onClose();
    } catch (err: unknown) {
      setSaveError(err);
    } finally {
      setUpdating(false);
    }
  };

  const isAlreadyClosed = waybill?.status === "CLOSED";
  const displayedTotalFuelEnd =
    summedTankEnd !== null
      ? `${summedTankEnd} л`
      : waybill?.telemetry?.fuelEnd != null
        ? `${waybill.telemetry.fuelEnd} л`
        : "—";

  const parsedStartOdoForInput = parseDecimal(
    waybill?.telemetry?.startOdometer,
  );

  const handleDialogCloseRequest = (
    event: object,
    reason: "backdropClick" | "escapeKeyDown",
  ) => {
    if (shouldIgnoreDialogEscapeClose(event, reason)) return;
    void handleDialogClose();
  };

  return (
    <Dialog
      open={Boolean(waybill)}
      onClose={handleDialogCloseRequest}
      fullWidth
      maxWidth="lg"
    >
      <form onSubmit={handleSave}>
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontWeight: 700,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <span>
              {isAlreadyClosed
                ? `Показания и заправки ПЛ № ${waybill?.waybillNumber}`
                : `Закрытие ПЛ № ${waybill?.waybillNumber}`}
            </span>
            <HelpHint title="Как правильно закрыть путевой лист">
              <ul>
                <li>
                  <strong>1. Одометр при возвращении</strong> — запишите
                  показания пробега по возвращении машины в гараж (не меньше
                  пробега при выезде).
                </li>
                <li>
                  <strong>2. Заправки</strong> — если машина заправлялась в
                  рейсе, добавьте строки в таблице ниже.
                </li>
                <li>
                  <strong>3. Остаток по бакам</strong> — программа рассчитает
                  его сама по норме расхода. Если на датчиках или по факту
                  другая цифра — поправьте вручную.
                </li>
                <li>
                  <strong>4. Время закрытия</strong> — дата и время возвращения
                  по МСК (при статусе «Закрыт» подставляется автоматически).
                </li>
              </ul>
            </HelpHint>
          </Box>
          <IconButton
            size="small"
            onClick={() => void handleDialogClose()}
            disabled={updating}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          <Stack spacing={2.5} sx={{ pt: 0.5 }}>
            {otherEditors.length > 0 && (
              <Alert severity="warning">
                Сейчас этот путевой лист редактирует:{" "}
                <b>{formatEditorsLabel(otherEditors)}</b>
              </Alert>
            )}

            {Boolean(saveError) && (
              <CopyableErrorAlert
                error={saveError}
                fallbackMessage="Не удалось сохранить данные путевого листа"
                frontendWhere={`WaybillTelemetryDialog.tsx (закрытие/заправки ПЛ № ${waybill?.waybillNumber ?? ""})`}
                onClose={() => setSaveError(null)}
              />
            )}

            <Alert severity="info" sx={{ py: 0.5 }}>
              {waybill?.vehicle?.brandModel} ({waybill?.vehicle?.licensePlate})
              · Выезд: одометр{" "}
              <b>{waybill?.telemetry?.startOdometer ?? "—"} км</b>, топливо{" "}
              <b>{waybill?.telemetry?.fuelStart ?? "—"} л</b>
            </Alert>

            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  sm: "repeat(2, 1fr)",
                  md: "repeat(4, 1fr)",
                },
                gap: 2,
              }}
            >
              <TextField
                label="Одометр при возвращении"
                type="number"
                size="small"
                fullWidth
                slotProps={{
                  htmlInput: {
                    step: "any",
                    min: Number.isFinite(parsedStartOdoForInput)
                      ? parsedStartOdoForInput
                      : 0,
                  },
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">км</InputAdornment>
                    ),
                  },
                }}
                value={endOdometer}
                onChange={(e) => handleEndOdometerChange(e.target.value)}
              />

              <TextField
                label="Остаток мочевины при возвращении"
                type="number"
                size="small"
                fullWidth
                slotProps={{
                  htmlInput: { step: "0.01", min: 0 },
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">л</InputAdornment>
                    ),
                  },
                }}
                value={adblueEnd}
                onChange={(e) => setAdblueEnd(e.target.value)}
              />

              <MskDateTimeField
                label="Фактический выезд (МСК)"
                size="small"
                fullWidth
                value={actualStartAt}
                onChangeValue={(next) => setActualStartAt(next)}
              />

              <MskDateTimeField
                label="Фактическое возвращение (МСК)"
                size="small"
                fullWidth
                value={actualEndAt}
                onChangeValue={(next) => {
                  setActualEndAt(next);
                  if (!postTripMedicalTouchedRef.current && next.trim()) {
                    setPostTripMedicalAt(addMinutesToDateTimeLocal(next, 20));
                  }
                }}
              />

              <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.75 }}>
                <MskDateTimeField
                  label="Предрейсовый медосмотр (МСК)"
                  size="small"
                  fullWidth
                  value={preTripMedicalAt}
                  onChangeValue={(next) => setPreTripMedicalAt(next)}
                />
                {preTripMedicalAt && (
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => setPreTripMedicalAt("")}
                    sx={{ minWidth: 32, px: 0.75, mt: 0.25 }}
                    title="Удалить предрейсовый медосмотр"
                  >
                    ×
                  </Button>
                )}
              </Box>

              <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.75 }}>
                <MskDateTimeField
                  label="Послерейсовый медосмотр (МСК)"
                  size="small"
                  fullWidth
                  value={postTripMedicalAt}
                  onChangeValue={(next) => {
                    postTripMedicalTouchedRef.current = true;
                    setPostTripMedicalAt(next);
                  }}
                  helperText="Авто +20 мин после прибытия"
                />
                {postTripMedicalAt && (
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => {
                      postTripMedicalTouchedRef.current = true;
                      setPostTripMedicalAt("");
                    }}
                    sx={{ minWidth: 32, px: 0.75, mt: 0.25 }}
                    title="Удалить послерейсовый медосмотр"
                  >
                    ×
                  </Button>
                )}
              </Box>

              <TextField
                select
                label="Статус документа"
                size="small"
                fullWidth
                value={closingStatus}
                onChange={(e) =>
                  handleClosingStatusChange(e.target.value as WaybillStatus)
                }
              >
                <MenuItem value="CREATED">Оформлен</MenuItem>
                <MenuItem value="IN_PROGRESS">В рейсе</MenuItem>
                <MenuItem value="CLOSED">Закрыт (рейс завершён)</MenuItem>
                <MenuItem value="CANCELLED">Отменён</MenuItem>
              </TextField>
            </Box>

            <Paper
              variant="outlined"
              sx={{
                p: 1.5,
                px: 2,
                borderRadius: 2,
                bgcolor: "grey.50",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 2,
              }}
            >
              <Typography variant="body2">
                Путь (выезд − возвращение):{" "}
                <b>
                  {tripCalc.distanceKm !== null
                    ? `${tripCalc.distanceKm} км`
                    : "—"}
                </b>
              </Typography>
              <Typography variant="body2">
                Расход по норме: <b>{tripCalc.spentLiters} л</b>
              </Typography>
              <Typography variant="body2">
                Расчётный остаток: <b>{tripCalc.remainingTotalLiters} л</b>
              </Typography>
              <Typography variant="body2">
                Факт по бакам: <b>{displayedTotalFuelEnd}</b> · Заправлено:{" "}
                <b>{totalRefuelLiters} л</b>
              </Typography>
            </Paper>

            {vehicleTanks.length > 0 && (
              <Paper
                variant="outlined"
                sx={{ p: 2, borderRadius: 2, bgcolor: "grey.50" }}
              >
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 1,
                    mb: 1.5,
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                      Остаток топлива по бакам при возвращении (
                      {vehicleTanks.length})
                    </Typography>
                    <HelpHint title="Расчёт остатка топлива при возвращении">
                      <p>
                        Когда вы вводите конечный одометр и заправки, система
                        сама вычисляет остаток топлива по норме расхода.
                      </p>
                      <ul>
                        <li>
                          <strong>Автозаполнить</strong> — пересчитывает все
                          баки по пробегу, заправкам и норме расхода заново.
                        </li>
                        <li>
                          Если нужно указать реальные цифры по датчикам или
                          линейке — просто введите их в поля баков вручную.
                        </li>
                      </ul>
                    </HelpHint>
                  </Box>
                  <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
                    <Button
                      type="button"
                      size="small"
                      variant="contained"
                      startIcon={<AutoFixHighIcon />}
                      onClick={() => applyAutoTankEnd(true)}
                      sx={{ textTransform: "none" }}
                    >
                      Автозаполнить
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="outlined"
                      onClick={() => handleFillAllEndTanks("full")}
                      sx={{ textTransform: "none" }}
                    >
                      Заполнить все по объёму
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="outlined"
                      onClick={() => handleFillAllEndTanks("zero")}
                      sx={{ textTransform: "none" }}
                    >
                      Обнулить все (0)
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="text"
                      color="inherit"
                      onClick={() => handleFillAllEndTanks("clear")}
                      sx={{ textTransform: "none" }}
                    >
                      Очистить
                    </Button>
                  </Stack>
                </Box>

                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" },
                    gap: 2,
                  }}
                >
                  {vehicleTanks.map((tank, idx) => {
                    const tid = String(tank.id);
                    const label =
                      tank.name || `Бак ${tank.tankNumber ?? idx + 1}`;
                    const fuelName = resolveTankFuelLabel(tank, fuelTypes);
                    const cap =
                      tank.capacityLiters != null
                        ? `${tank.capacityLiters} л`
                        : null;
                    const baseNormValue = parseNormNumber(tank);
                    const effectiveNormValue = resolveEffectiveTankNorm(
                      tank,
                      tankNormById,
                    );
                    const isCustomNorm =
                      tankNormById[tid] !== undefined &&
                      tankNormById[tid].trim() !== "" &&
                      Math.abs(effectiveNormValue - baseNormValue) >= 0.001;
                    const norm =
                      effectiveNormValue > 0
                        ? `${effectiveNormValue} л/100км`
                        : "норма не задана";
                    const parsedCap = parseDecimal(tank.capacityLiters);

                    return (
                      <Box
                        key={tid}
                        sx={{
                          p: 1.5,
                          borderRadius: 1.5,
                          bgcolor: "background.paper",
                          border: "1px solid",
                          borderColor: isCustomNorm ? "primary.main" : "divider",
                        }}
                      >
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 1,
                            mb: 1,
                          }}
                        >
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {label}
                            {cap ? ` · макс. ${cap}` : ""} · норма {norm}
                          </Typography>
                          <Stack
                            direction="row"
                            spacing={0.5}
                            sx={{ alignItems: "center" }}
                          >
                            {isCustomNorm && (
                              <Chip
                                size="small"
                                label="своя норма"
                                color="warning"
                                variant="outlined"
                              />
                            )}
                            <Chip
                              size="small"
                              label={fuelName}
                              variant="outlined"
                              color="primary"
                            />
                          </Stack>
                        </Box>
                        <Box
                          sx={{
                            display: "grid",
                            gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                            gap: 1.5,
                          }}
                        >
                          <TextField
                            label={`Остаток (${fuelName})`}
                            type="number"
                            size="small"
                            fullWidth
                            required={closingStatus === "CLOSED"}
                            helperText="Обязательно при закрытии (можно 0)"
                            slotProps={{
                              htmlInput: {
                                step: "0.01",
                                min: 0,
                                ...(Number.isFinite(parsedCap) && parsedCap > 0
                                  ? { max: parsedCap }
                                  : {}),
                              },
                              input: {
                                endAdornment: (
                                  <InputAdornment position="end">
                                    л
                                  </InputAdornment>
                                ),
                              },
                            }}
                            value={tankEndById[tid] ?? ""}
                            onChange={(e) =>
                              handleTankEndChange(tid, e.target.value)
                            }
                          />
                          <TextField
                            label="Норма расхода (ПЛ)"
                            type="number"
                            size="small"
                            fullWidth
                            placeholder={
                              baseNormValue > 0 ? String(baseNormValue) : "0"
                            }
                            helperText={
                              isCustomNorm ? (
                                <Box
                                  component="span"
                                  sx={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 0.75,
                                  }}
                                >
                                  <span>
                                    Базовая: {baseNormValue} л/100км
                                  </span>
                                  <Button
                                    type="button"
                                    size="small"
                                    sx={{
                                      minWidth: 0,
                                      p: 0,
                                      fontSize: "0.72rem",
                                      textTransform: "none",
                                    }}
                                    onClick={() =>
                                      handleTankNormChange(
                                        tid,
                                        baseNormValue > 0
                                          ? String(baseNormValue)
                                          : "",
                                      )
                                    }
                                  >
                                    Сбросить
                                  </Button>
                                </Box>
                              ) : baseNormValue > 0 ? (
                                `Базовая: ${baseNormValue} л/100км`
                              ) : (
                                "Базовая норма не задана"
                              )
                            }
                            slotProps={{
                              htmlInput: {
                                step: "0.01",
                                min: 0,
                              },
                              input: {
                                endAdornment: (
                                  <InputAdornment position="end">
                                    л/100км
                                  </InputAdornment>
                                ),
                              },
                            }}
                            value={tankNormById[tid] ?? ""}
                            onChange={(e) =>
                              handleTankNormChange(tid, e.target.value)
                            }
                          />
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
              </Paper>
            )}

            <Divider />

            <Box>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 1,
                  mb: 1.5,
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <LocalGasStationIcon color="warning" fontSize="small" />
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    Заправки в баки ({refuels.length})
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    (10 кг газа = 3,4 л топлива)
                  </Typography>
                  <HelpHint title="Как вносить заправки">
                    <ul>
                      <li>
                        Нажмите <strong>«Добавить заправку»</strong> для каждого
                        чека/заправки и выберите нужный <strong>Бак</strong> —
                        тип топлива подтянется сам.
                      </li>
                      <li>
                        Для газа выберите единицу <strong>«кг (газ)»</strong> —
                        система сама переведёт килограммы в литры (10 кг = 3,4
                        л).
                      </li>
                      <li>
                        <strong>Мочевина, л</strong> — указывается отдельно от
                        основного топлива.
                      </li>
                    </ul>
                  </HelpHint>
                </Box>

                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                  {vehicleTanks.length > 1 && (
                    <Button
                      type="button"
                      size="small"
                      variant="outlined"
                      onClick={handleFillAllTanksWithRefuels}
                      sx={{ textTransform: "none", borderRadius: 2 }}
                    >
                      Строки на все баки ({vehicleTanks.length})
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="small"
                    variant="outlined"
                    startIcon={<AddIcon />}
                    onClick={handleAddRefuel}
                    sx={{ textTransform: "none", borderRadius: 2 }}
                  >
                    Добавить заправку
                  </Button>
                </Box>
              </Box>

              {refuels.length === 0 ? (
                <Paper
                  variant="outlined"
                  sx={{
                    p: 2,
                    textAlign: "center",
                    borderStyle: "dashed",
                    borderRadius: 2,
                  }}
                >
                  <Typography variant="body2" color="text.secondary">
                    Заправок пока нет. Нажмите «Добавить заправку», чтобы
                    выбрать бак и внести данные по топливу или мочевине.
                  </Typography>
                </Paper>
              ) : (
                <TableContainer
                  component={Paper}
                  variant="outlined"
                  sx={{ borderRadius: 2 }}
                >
                  <Table size="small">
                    <TableHead sx={{ bgcolor: "grey.50" }}>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 700, minWidth: 135 }}>
                          Дата
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 190 }}>
                          Бак
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 150 }}>
                          Тип топлива
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 105 }}>
                          Ед.
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 125 }}>
                          Кол-во
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 110 }}>
                          В литрах
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 120 }}>
                          Мочевина, л
                        </TableCell>
                        <TableCell align="right" sx={{ width: 48 }} />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {refuels.map((r, idx) => {
                        const litersEq = calcLiters(r.quantity, r.unit);
                        return (
                          <TableRow key={r.id || idx} hover>
                            <TableCell>
                              <TextField
                                type="date"
                                size="small"
                                fullWidth
                                value={r.refuelDate}
                                onChange={(e) =>
                                  handleRefuelChange(
                                    idx,
                                    "refuelDate",
                                    e.target.value,
                                  )
                                }
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                select
                                size="small"
                                fullWidth
                                value={r.tankId}
                                onChange={(e) =>
                                  handleRefuelChange(
                                    idx,
                                    "tankId",
                                    e.target.value,
                                  )
                                }
                              >
                                <MenuItem value="">
                                  <em>
                                    {vehicleTanks.length === 0
                                      ? "Баки не заданы"
                                      : "Не выбран"}
                                  </em>
                                </MenuItem>
                                {vehicleTanks.map((tank) => (
                                  <MenuItem
                                    key={String(tank.id)}
                                    value={String(tank.id)}
                                  >
                                    {formatTankOptionLabel(tank, fuelTypes)}
                                  </MenuItem>
                                ))}
                              </TextField>
                            </TableCell>
                            <TableCell>
                              <TextField
                                select
                                size="small"
                                fullWidth
                                value={r.fuelTypeId}
                                onChange={(e) =>
                                  handleRefuelChange(
                                    idx,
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
                            </TableCell>
                            <TableCell>
                              <TextField
                                select
                                size="small"
                                fullWidth
                                value={r.unit}
                                onChange={(e) =>
                                  handleRefuelChange(
                                    idx,
                                    "unit",
                                    e.target.value as RefuelUnit,
                                  )
                                }
                              >
                                <MenuItem value="LITERS">л</MenuItem>
                                <MenuItem value="KG">кг (газ)</MenuItem>
                              </TextField>
                            </TableCell>
                            <TableCell>
                              <TextField
                                type="number"
                                size="small"
                                fullWidth
                                placeholder="0"
                                slotProps={{
                                  htmlInput: { step: "0.01", min: "0" },
                                  input: {
                                    endAdornment: (
                                      <InputAdornment position="end">
                                        {r.unit === "KG" ? "кг" : "л"}
                                      </InputAdornment>
                                    ),
                                  },
                                }}
                                value={r.quantity}
                                onChange={(e) =>
                                  handleRefuelChange(
                                    idx,
                                    "quantity",
                                    e.target.value,
                                  )
                                }
                              />
                            </TableCell>
                            <TableCell>
                              <Chip
                                size="small"
                                label={`${litersEq} л`}
                                variant="outlined"
                                color={r.unit === "KG" ? "info" : "default"}
                                sx={{
                                  fontWeight: 700,
                                  fontFamily: "monospace",
                                }}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                type="number"
                                size="small"
                                fullWidth
                                placeholder="0"
                                slotProps={{
                                  htmlInput: { step: "0.01", min: "0" },
                                  input: {
                                    endAdornment: (
                                      <InputAdornment position="end">
                                        л
                                      </InputAdornment>
                                    ),
                                  },
                                }}
                                value={r.adblueLiters}
                                onChange={(e) =>
                                  handleRefuelChange(
                                    idx,
                                    "adblueLiters",
                                    e.target.value,
                                  )
                                }
                              />
                            </TableCell>
                            <TableCell align="right">
                              <Tooltip title="Удалить заправку">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => handleRemoveRefuel(idx)}
                                >
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}

              <Box
                sx={{
                  mt: 1.5,
                  p: 1.25,
                  px: 2,
                  borderRadius: 2,
                  bgcolor: "grey.50",
                  border: "1px solid",
                  borderColor: "divider",
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 2,
                }}
              >
                <Typography variant="body2">
                  Выдано / заправлено (экв.): <b>{totalRefuelLiters} л</b>
                </Typography>
                <Typography variant="body2">
                  Заправлено мочевины: <b>{totalAdblueLiters} л</b> · Остаток
                  мочевины:{" "}
                  <b>{adblueEnd.trim() !== "" ? `${adblueEnd} л` : "—"}</b>
                </Typography>
              </Box>
            </Box>
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button
            onClick={() => void handleDialogClose()}
            disabled={updating}
            sx={{ textTransform: "none" }}
          >
            Отмена
          </Button>
          <Button
            type="submit"
            variant="contained"
            color="success"
            disabled={updating}
            sx={{ textTransform: "none" }}
          >
            {updating
              ? "Сохранение..."
              : isAlreadyClosed
                ? "Сохранить заправки и данные"
                : "Сохранить и закрыть лист"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
