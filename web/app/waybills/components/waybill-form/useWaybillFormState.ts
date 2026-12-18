"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchPreviousWaybillTelemetry,
  type CreateWaybillPayload,
  type DictionaryOption,
  type PreviousWaybillTelemetry,
  type VehicleTankRef,
  type Waybill,
  type WaybillStatus,
} from "../../waybillsApi";
import {
  addMinutesToDateTimeLocal,
  getWaybillTrailers,
  resolveReferenceDateForPreviousTelemetry,
  toDateTimeLocalInput,
  toIssueDateTimeLocalValue,
  validateRequiredTanks,
} from "../waybillUtils";
import type { WaybillFormDialogProps, WaybillFormValues } from "./types";

const MSK_TIME_ZONE = "Europe/Moscow";

const mskFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: MSK_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function getMskParts(date: Date = new Date()) {
  const parts = mskFormatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const rawHour = get("hour");
  const hour = (rawHour === "24" ? "00" : rawHour).padStart(2, "0");
  return {
    year: get("year"),
    month: get("month").padStart(2, "0"),
    day: get("day").padStart(2, "0"),
    hour,
    minute: get("minute").padStart(2, "0"),
  };
}

function getMskTodayISO(): string {
  const p = getMskParts(new Date());
  return `${p.year}-${p.month}-${p.day}`;
}

function getMskDateTimeLocalNow(): string {
  const p = getMskParts(new Date());
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

function shiftDateTimeToToday(
  rawDateTime: string | null | undefined,
  todayISO: string,
  fallbackTime: string,
): string {
  const dtStr = toDateTimeLocalInput(rawDateTime);
  const timePart =
    dtStr && dtStr.includes("T") ? dtStr.split("T")[1] : fallbackTime;
  return `${todayISO}T${timePart}`;
}

function getSafeOptionId(
  currentValue: string,
  options: DictionaryOption[],
): string {
  if (!currentValue) return "";
  return options.some((opt) => String(opt.id) === String(currentValue))
    ? String(currentValue)
    : "";
}

function getVehicleTanks(vehicle: any): VehicleTankRef[] {
  if (!vehicle || !Array.isArray(vehicle.tanks)) return [];
  return vehicle.tanks.map((t: any, idx: number) => ({
    ...t,
    id: String(t.id ?? idx),
  }));
}

function mapWaybillToFormValues(
  source: Waybill,
  options: {
    waybillNumber: string;
    issueDate: string;
    plannedStartAt: string;
    plannedEndAt: string;
    actualEndAt: string;
    preTripMedicalAt: string;
    status: WaybillStatus;
  },
): WaybillFormValues {
  const initialTrailers = getWaybillTrailers(source);
  const initialTrailerIds =
    Array.isArray(source.trailerIds) && source.trailerIds.length > 0
      ? source.trailerIds.map(String)
      : initialTrailers.map((t) => String(t.id));

  const tankStartMap: Record<string, string> = {};
  for (const wt of source.telemetry?.tanks ?? []) {
    if (wt?.tankId) {
      tankStartMap[String(wt.tankId)] =
        wt.fuelStart != null && wt.fuelStart !== undefined
          ? String(wt.fuelStart)
          : "";
    }
  }

  const initialDepartureText =
    source.departureLocationText ?? source.route?.from?.locationText ?? "";
  const initialDestinationText =
    source.destinationLocationText ?? source.route?.to?.locationText ?? "";

  return {
    waybillNumber: options.waybillNumber,
    accountingNumber: source.accountingNumber || "",
    series: source.series || "",
    issueDate: options.issueDate,
    plannedStartAt: options.plannedStartAt,
    plannedEndAt: options.plannedEndAt,
    actualEndAt: options.actualEndAt,
    preTripMedicalAt: options.preTripMedicalAt,
    status: options.status,
    vehicleId: source.vehicle?.id ? String(source.vehicle.id) : "",
    trailerIds: initialTrailerIds,
    employeeId: source.driver?.id ? String(source.driver.id) : "",
    dispatcherId: source.dispatcherId
      ? String(source.dispatcherId)
      : source.dispatcher?.id
        ? String(source.dispatcher.id)
        : "",
    mechanicId: source.mechanicId
      ? String(source.mechanicId)
      : source.mechanic?.id
        ? String(source.mechanic.id)
        : "",
    isDangerousCargo: Boolean(source.isDangerousCargo),
    cargoDescription: source.cargoDescription || "",
    departureMode: initialDepartureText.trim() ? "text" : "address",
    departureClientId: source.route?.from?.clientId
      ? String(source.route.from.clientId)
      : "",
    departureAddressId: source.route?.from?.addressId
      ? String(source.route.from.addressId)
      : "",
    departureLocationText: initialDepartureText,
    destinationMode: initialDestinationText.trim() ? "text" : "address",
    destinationClientId: source.route?.to?.clientId
      ? String(source.route.to.clientId)
      : "",
    destinationAddressId: source.route?.to?.addressId
      ? String(source.route.to.addressId)
      : "",
    destinationLocationText: initialDestinationText,
    communicationTypeId: source.communicationTypeId
      ? String(source.communicationTypeId)
      : source.communicationType?.id
        ? String(source.communicationType.id)
        : "",
    transportTypeId: source.transportTypeId
      ? String(source.transportTypeId)
      : source.transportType?.id
        ? String(source.transportType.id)
        : "",
    ownerMarkId: source.ownerMarkId
      ? String(source.ownerMarkId)
      : source.ownerMark?.id
        ? String(source.ownerMark.id)
        : "",
    startOdometer:
      source.telemetry?.startOdometer != null
        ? String(source.telemetry.startOdometer)
        : "",
    fuelStart:
      source.telemetry?.fuelStart != null
        ? String(source.telemetry.fuelStart)
        : "",
    tankStartById: tankStartMap,
    tankFuelStartManual:
      Object.keys(tankStartMap).length === 0 &&
      source.telemetry?.fuelStart != null,
  };
}

function buildInitialValues(
  mode: "create" | "edit",
  initialWaybill: Waybill | null | undefined,
  defaultNextNumber: string | undefined,
  copyFromWaybill?: Waybill | null,
): WaybillFormValues {
  const today = getMskTodayISO();
  const nowDateTime = getMskDateTimeLocalNow();

  if (mode === "edit" && initialWaybill) {
    return mapWaybillToFormValues(initialWaybill, {
      waybillNumber: initialWaybill.waybillNumber || "",
      issueDate: toIssueDateTimeLocalValue(
        initialWaybill.issueDate,
        nowDateTime,
      ),
      plannedStartAt: toDateTimeLocalInput(initialWaybill.plannedStartAt),
      plannedEndAt: toDateTimeLocalInput(initialWaybill.plannedEndAt),
      actualEndAt: toDateTimeLocalInput(initialWaybill.actualEndAt),
      preTripMedicalAt: toDateTimeLocalInput(initialWaybill.preTripMedicalAt),
      status: initialWaybill.status || "CREATED",
    });
  }

  if (mode === "create" && copyFromWaybill) {
    const copiedPlannedStart = shiftDateTimeToToday(
      copyFromWaybill.plannedStartAt,
      today,
      "08:00",
    );
    return mapWaybillToFormValues(copyFromWaybill, {
      waybillNumber: defaultNextNumber || "",
      issueDate: nowDateTime,
      plannedStartAt: copiedPlannedStart,
      plannedEndAt: shiftDateTimeToToday(
        copyFromWaybill.plannedEndAt,
        today,
        "20:00",
      ),
      actualEndAt: "",
      preTripMedicalAt: addMinutesToDateTimeLocal(copiedPlannedStart, -40),
      status: "CREATED",
    });
  }

  const defaultPlannedStart = `${today}T08:00`;

  return {
    waybillNumber: defaultNextNumber || "",
    accountingNumber: "",
    series: "",
    issueDate: nowDateTime,
    plannedStartAt: defaultPlannedStart,
    plannedEndAt: `${today}T20:00`,
    actualEndAt: "",
    preTripMedicalAt: addMinutesToDateTimeLocal(defaultPlannedStart, -40),
    status: "CREATED",
    vehicleId: "",
    trailerIds: [],
    employeeId: "",
    dispatcherId: "",
    mechanicId: "",
    isDangerousCargo: false,
    cargoDescription: "",
    departureMode: "address",
    departureClientId: "",
    departureAddressId: "",
    departureLocationText: "",
    destinationMode: "address",
    destinationClientId: "",
    destinationAddressId: "",
    destinationLocationText: "",
    communicationTypeId: "",
    transportTypeId: "",
    ownerMarkId: "",
    startOdometer: "",
    fuelStart: "",
    tankStartById: {},
    tankFuelStartManual: false,
  };
}

export function useWaybillFormState(props: WaybillFormDialogProps) {
  const {
    open,
    mode,
    initialWaybill,
    copyFromWaybill,
    defaultNextNumber,
    companyId,
    vehicles,
    communicationTypes = [],
    transportTypes = [],
    ownerMarks = [],
    onClose,
    onSubmit,
    onAutosaveDraft,
  } = props;

  const [values, setValues] = useState<WaybillFormValues>(() =>
    buildInitialValues(mode, initialWaybill, defaultNextNumber, copyFromWaybill),
  );
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [submitMode, setSubmitMode] = useState<"submit" | "draft">("submit");
  const [autosaveStatus, setAutosaveStatus] = useState<
    "idle" | "saving" | "saved"
  >("idle");

  const [previousTelemetry, setPreviousTelemetry] =
    useState<PreviousWaybillTelemetry | null>(null);
  const odometerTouchedRef = useRef(false);
  const tanksTouchedRef = useRef(false);
  const plannedStartTouchedRef = useRef(false);
  const plannedEndTouchedRef = useRef(false);
  const preTripMedicalTouchedRef = useRef(mode === "edit");

  const draftIdRef = useRef<string | undefined>(
    mode === "edit" && initialWaybill?.isDraft ? initialWaybill.id : undefined,
  );
  const lastSavedSnapshotRef = useRef<string>("");
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSubmittingRef = useRef(false);

  const sessionKey = useMemo(() => {
    if (!open) return "closed";
    if (mode === "edit") {
      return `edit:${initialWaybill?.id ?? "unknown"}:${initialWaybill?.createdAt ?? ""}`;
    }
    if (copyFromWaybill?.id) {
      return `copy:${copyFromWaybill.id}:${defaultNextNumber ?? "auto"}`;
    }
    return `create:${defaultNextNumber ?? "auto"}`;
  }, [
    open,
    mode,
    initialWaybill?.id,
    initialWaybill?.createdAt,
    copyFromWaybill?.id,
    defaultNextNumber,
  ]);

  const initializedSessionKeyRef = useRef<string>("closed");

  useEffect(() => {
    if (!open) {
      initializedSessionKeyRef.current = "closed";
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      return;
    }

    if (initializedSessionKeyRef.current === sessionKey) {
      return;
    }
    initializedSessionKeyRef.current = sessionKey;

    const initial = buildInitialValues(
      mode,
      initialWaybill,
      defaultNextNumber,
      copyFromWaybill,
    );
    setValues(initial);
    setSaving(false);
    setSubmitError(null);
    setSubmitMode("submit");
    setAutosaveStatus("idle");
    setPreviousTelemetry(null);
    odometerTouchedRef.current = mode === "edit";
    tanksTouchedRef.current = mode === "edit";
    plannedStartTouchedRef.current = mode === "edit" || Boolean(copyFromWaybill);
    plannedEndTouchedRef.current = mode === "edit" || Boolean(copyFromWaybill);
    preTripMedicalTouchedRef.current = mode === "edit";
    isSubmittingRef.current = false;
    draftIdRef.current =
      mode === "edit" && initialWaybill?.isDraft
        ? initialWaybill.id
        : undefined;
    lastSavedSnapshotRef.current = "";
  }, [
    open,
    sessionKey,
    mode,
    initialWaybill,
    copyFromWaybill,
    defaultNextNumber,
  ]);

  const setField = useCallback(
    <K extends keyof WaybillFormValues>(
      key: K,
      value: WaybillFormValues[K],
    ) => {
      if (key === "plannedStartAt") {
        plannedStartTouchedRef.current = true;
      } else if (key === "plannedEndAt") {
        plannedEndTouchedRef.current = true;
      } else if (key === "preTripMedicalAt") {
        preTripMedicalTouchedRef.current = true;
      } else if (key === "issueDate" && mode === "create") {
        odometerTouchedRef.current = false;
        tanksTouchedRef.current = false;
      }

      setValues((prev) => {
        const next: WaybillFormValues = { ...prev, [key]: value };
        if (key === "issueDate" && typeof value === "string") {
          const dateMatch = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
          if (dateMatch) {
            const nextDatePart = dateMatch[1];
            if (!plannedStartTouchedRef.current) {
              const timePart = prev.plannedStartAt.includes("T")
                ? prev.plannedStartAt.split("T")[1].slice(0, 5) || "08:00"
                : "08:00";
              next.plannedStartAt = `${nextDatePart}T${timePart}`;
              if (!preTripMedicalTouchedRef.current) {
                next.preTripMedicalAt = addMinutesToDateTimeLocal(
                  next.plannedStartAt,
                  -40,
                );
              }
            }
            if (!plannedEndTouchedRef.current) {
              const timePart = prev.plannedEndAt.includes("T")
                ? prev.plannedEndAt.split("T")[1].slice(0, 5) || "20:00"
                : "20:00";
              next.plannedEndAt = `${nextDatePart}T${timePart}`;
            }
          }
        } else if (
          key === "plannedStartAt" &&
          typeof value === "string" &&
          !preTripMedicalTouchedRef.current
        ) {
          next.preTripMedicalAt = addMinutesToDateTimeLocal(value, -40);
        }
        return next;
      });
    },
    [mode],
  );

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => String(v.id) === String(values.vehicleId)),
    [vehicles, values.vehicleId],
  );

  const vehicleTanks = useMemo(
    () => getVehicleTanks(selectedVehicle),
    [selectedVehicle],
  );

  const summedTankStart = useMemo(() => {
    let hasAny = false;
    let total = 0;
    for (const tank of vehicleTanks) {
      const raw = values.tankStartById[String(tank.id)];
      if (raw !== undefined && raw !== "") {
        const num = Number(String(raw).trim().replace(",", "."));
        if (!Number.isNaN(num)) {
          hasAny = true;
          total += num;
        }
      }
    }
    return hasAny ? Number(total.toFixed(2)) : null;
  }, [vehicleTanks, values.tankStartById]);

  useEffect(() => {
    if (vehicleTanks.length > 0 && !values.tankFuelStartManual) {
      setValues((prev) => ({
        ...prev,
        fuelStart: summedTankStart !== null ? String(summedTankStart) : "",
      }));
    }
  }, [vehicleTanks.length, summedTankStart, values.tankFuelStartManual]);

  const applyPreviousTelemetryToValues = useCallback(
    (
      prev: PreviousWaybillTelemetry | null,
      tanksList: VehicleTankRef[],
      force = false,
    ) => {
      if (!prev) return;

      setValues((prevValues) => {
        const nextValues = { ...prevValues };

        if (
          (force || !odometerTouchedRef.current) &&
          prev.startOdometer !== null &&
          prev.startOdometer !== undefined
        ) {
          nextValues.startOdometer = String(prev.startOdometer);
        }

        if (force || !tanksTouchedRef.current) {
          if (tanksList.length > 0) {
            const nextTankMap: Record<string, string> = {};
            const prevTankById = new Map(
              (prev.tanks || []).map((t) => [String(t.tankId), t]),
            );
            let hasMatchedTankFuel = false;

            for (let i = 0; i < tanksList.length; i++) {
              const tank = tanksList[i];
              const tid = String(tank.id);
              const matched = prevTankById.get(tid);
              if (
                matched &&
                matched.fuelStart !== null &&
                matched.fuelStart !== undefined
              ) {
                nextTankMap[tid] = String(matched.fuelStart);
                hasMatchedTankFuel = true;
              } else if (
                i === 0 &&
                tanksList.length === 1 &&
                prev.fuelStart !== null &&
                prev.fuelStart !== undefined
              ) {
                nextTankMap[tid] = String(prev.fuelStart);
                hasMatchedTankFuel = true;
              } else {
                nextTankMap[tid] = "";
              }
            }

            nextValues.tankStartById = nextTankMap;
            if (
              !hasMatchedTankFuel &&
              prev.fuelStart !== null &&
              prev.fuelStart !== undefined
            ) {
              nextValues.fuelStart = String(prev.fuelStart);
              nextValues.tankFuelStartManual = true;
            } else {
              nextValues.tankFuelStartManual = false;
            }
          } else if (prev.fuelStart !== null && prev.fuelStart !== undefined) {
            nextValues.fuelStart = String(prev.fuelStart);
            nextValues.tankFuelStartManual = false;
          }
        }

        return nextValues;
      });
    },
    [mode],
  );

  // Ориентируемся на дату и время начала путёвки (отправление по графику), и только если не задано — на дату выписки
  const referenceDateForPrev = useMemo(
    () =>
      resolveReferenceDateForPreviousTelemetry({
        plannedStartAt: values.plannedStartAt,
        issueDate: values.issueDate,
      }),
    [values.plannedStartAt, values.issueDate],
  );

  useEffect(() => {
    if (!open || !values.vehicleId) {
      setPreviousTelemetry(null);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const prev = await fetchPreviousWaybillTelemetry({
          vehicleId: values.vehicleId,
          referenceDate: referenceDateForPrev || undefined,
          excludeWaybillId: mode === "edit" ? initialWaybill?.id : undefined,
        });
        if (cancelled) return;
        setPreviousTelemetry(prev);
        if (prev) {
          applyPreviousTelemetryToValues(prev, vehicleTanks, false);
        }
      } catch {
        if (!cancelled) {
          setPreviousTelemetry(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    open,
    values.vehicleId,
    referenceDateForPrev,
    mode,
    initialWaybill?.id,
    vehicleTanks,
    applyPreviousTelemetryToValues,
  ]);

  const safeCommunicationTypeId = useMemo(
    () => getSafeOptionId(values.communicationTypeId, communicationTypes),
    [values.communicationTypeId, communicationTypes],
  );

  const safeTransportTypeId = useMemo(
    () => getSafeOptionId(values.transportTypeId, transportTypes),
    [values.transportTypeId, transportTypes],
  );

  const safeOwnerMarkId = useMemo(
    () => getSafeOptionId(values.ownerMarkId, ownerMarks),
    [values.ownerMarkId, ownerMarks],
  );

  const handleSelectVehicle = (newVehicleId: string) => {
    const veh = vehicles.find((v) => String(v.id) === String(newVehicleId));
    const nextTanks = getVehicleTanks(veh);
    const nextTankMap: Record<string, string> = {};
    for (const t of nextTanks) {
      nextTankMap[String(t.id)] = "";
    }

    odometerTouchedRef.current = false;
    tanksTouchedRef.current = false;

    setValues((prev) => ({
      ...prev,
      vehicleId: newVehicleId,
      startOdometer:
        veh?.currentOdometer != null ? String(veh.currentOdometer) : "",
      tankStartById: nextTankMap,
      tankFuelStartManual: false,
      fuelStart: nextTanks.length > 0 ? "" : prev.fuelStart,
    }));
  };

  const handleChangeStartOdometer = (val: string) => {
    odometerTouchedRef.current = true;
    setField("startOdometer", val);
  };

  const handleChangeFuelStart = (val: string) => {
    tanksTouchedRef.current = true;
    setValues((prev) => ({
      ...prev,
      fuelStart: val,
      tankFuelStartManual: true,
    }));
  };

  const handleTankStartChange = (tankId: string, val: string) => {
    tanksTouchedRef.current = true;
    setValues((prev) => ({
      ...prev,
      tankStartById: {
        ...prev.tankStartById,
        [String(tankId)]: val,
      },
      tankFuelStartManual: false,
    }));
  };

  const handleFillAllTanks = (fillMode: "full" | "zero" | "clear") => {
    if (vehicleTanks.length === 0) return;
    tanksTouchedRef.current = true;
    setValues((prev) => {
      const nextMap = { ...prev.tankStartById };
      for (const tank of vehicleTanks) {
        const tid = String(tank.id);
        if (fillMode === "full") {
          const cap = Number(tank.capacityLiters ?? 0);
          nextMap[tid] = cap > 0 ? String(cap) : prev.tankStartById[tid] || "";
        } else if (fillMode === "zero") {
          nextMap[tid] = "0";
        } else {
          nextMap[tid] = "";
        }
      }
      return {
        ...prev,
        tankStartById: nextMap,
        tankFuelStartManual: false,
      };
    });
  };

  const handleApplyPreviousTelemetry = () => {
    odometerTouchedRef.current = false;
    tanksTouchedRef.current = false;
    applyPreviousTelemetryToValues(previousTelemetry, vehicleTanks, true);
  };

  const buildPayload = useCallback(
    (targetStatus: WaybillStatus): CreateWaybillPayload => {
      const existingTankEndById = new Map<string, number | null>();
      if (
        mode === "edit" &&
        initialWaybill?.vehicle?.id &&
        String(initialWaybill.vehicle.id) === String(values.vehicleId)
      ) {
        for (const wt of initialWaybill.telemetry?.tanks ?? []) {
          if (wt?.tankId) {
            existingTankEndById.set(String(wt.tankId), wt.fuelEnd ?? null);
          }
        }
      }

      const tankTelemetries =
        vehicleTanks.length > 0
          ? vehicleTanks.map((tank) => {
              const tid = String(tank.id);
              const rawStart = values.tankStartById[tid];
              const parsedStart =
                rawStart !== undefined && rawStart !== ""
                  ? Number(String(rawStart).trim().replace(",", "."))
                  : null;
              const preservedEnd = existingTankEndById.get(tid);
              return {
                tankId: tid,
                fuelStart:
                  parsedStart !== null && !Number.isNaN(parsedStart)
                    ? parsedStart
                    : null,
                ...(preservedEnd !== undefined ? { fuelEnd: preservedEnd } : {}),
              };
            })
          : undefined;

      const parsedManualFuelStart = Number(
        String(values.fuelStart).trim().replace(",", "."),
      );
      const resolvedFuelStart =
        vehicleTanks.length > 0
          ? values.tankFuelStartManual && values.fuelStart !== ""
            ? Number.isNaN(parsedManualFuelStart)
              ? 0
              : parsedManualFuelStart
            : (summedTankStart ?? 0)
          : values.fuelStart !== "" && !Number.isNaN(parsedManualFuelStart)
            ? parsedManualFuelStart
            : 0;

      const normalizedAccountingNumber = values.accountingNumber.trim() || null;
      const normalizedCargoDescription = values.cargoDescription.trim() || null;
      const normalizedDepartureText =
        values.departureLocationText.trim() || null;
      const normalizedDestinationText =
        values.destinationLocationText.trim() || null;

      const effectiveIssueDate =
        values.issueDate.trim() || getMskDateTimeLocalNow();
      const issueDateForSchedule = effectiveIssueDate.includes("T")
        ? effectiveIssueDate.split("T")[0]
        : effectiveIssueDate;
      const resolvedPlannedStartAt =
        values.plannedStartAt.trim() || `${issueDateForSchedule}T08:00:00`;
      const resolvedPlannedEndAt =
        values.plannedEndAt.trim() || `${issueDateForSchedule}T20:00:00`;
      const resolvedActualEndAt = values.actualEndAt.trim()
        ? values.actualEndAt.trim()
        : targetStatus === "CLOSED"
          ? getMskDateTimeLocalNow()
          : null;

      const useDepartureText = values.departureMode === "text";
      const useDestinationText = values.destinationMode === "text";

      return {
        accountingNumber: normalizedAccountingNumber,
        series: values.series.trim() || undefined,
        issueDate: effectiveIssueDate,
        plannedStartAt: resolvedPlannedStartAt,
        plannedEndAt: resolvedPlannedEndAt,
        actualEndAt: resolvedActualEndAt,
        preTripMedicalAt: values.preTripMedicalAt.trim() || null,
        companyDetailsId: companyId,
        vehicleId: values.vehicleId || undefined,
        trailerId: values.trailerIds[0] || undefined,
        trailerIds: values.trailerIds,
        employeeId: values.employeeId || undefined,
        dispatcherId: values.dispatcherId || null,
        mechanicId: values.mechanicId || null,
        isDangerousCargo: values.isDangerousCargo,
        cargoDescription: normalizedCargoDescription,
        departureClientId: useDepartureText
          ? undefined
          : values.departureClientId || undefined,
        departureAddressId: useDepartureText
          ? undefined
          : values.departureAddressId || undefined,
        departureLocationText: useDepartureText ? normalizedDepartureText : null,
        destinationClientId: useDestinationText
          ? undefined
          : values.destinationClientId || undefined,
        destinationAddressId: useDestinationText
          ? undefined
          : values.destinationAddressId || undefined,
        destinationLocationText: useDestinationText
          ? normalizedDestinationText
          : null,
        communicationTypeId: safeCommunicationTypeId || null,
        transportTypeId: safeTransportTypeId || null,
        ownerMarkId: safeOwnerMarkId || null,
        startOdometer:
          values.startOdometer !== "" ? Number(values.startOdometer) : 0,
        fuelStart: resolvedFuelStart,
        tankTelemetries,
        status: targetStatus,
      };
    },
    [
      vehicleTanks,
      values,
      summedTankStart,
      companyId,
      safeCommunicationTypeId,
      safeTransportTypeId,
      safeOwnerMarkId,
    ],
  );

  const missingRequiredFields = useMemo(() => {
    const missing: string[] = [];
    if (!values.vehicleId) missing.push("автомобиль");
    if (!values.employeeId) missing.push("водителя");
    return missing;
  }, [values.vehicleId, values.employeeId]);

  const canSaveToServer = missingRequiredFields.length === 0;

  const canAutosaveToServer = useMemo(() => {
    if (!onAutosaveDraft) return false;
    if (mode === "edit") return Boolean(initialWaybill?.isDraft);
    return canSaveToServer;
  }, [onAutosaveDraft, mode, initialWaybill?.isDraft, canSaveToServer]);

  const performServerAutosave = useCallback(
    async (options?: { silent?: boolean; keepalive?: boolean }) => {
      if (!onAutosaveDraft || !canAutosaveToServer || isSubmittingRef.current) {
        return;
      }

      const payload = buildPayload("DRAFT");
      const snapshot = JSON.stringify(payload);
      if (snapshot === lastSavedSnapshotRef.current) {
        return;
      }

      try {
        if (!options?.silent) {
          setAutosaveStatus("saving");
        }
        const saved = await onAutosaveDraft(payload, draftIdRef.current, {
          silent: true,
          keepalive: options?.keepalive,
        });
        if (saved && typeof saved === "object" && "id" in saved && saved.id) {
          draftIdRef.current = String(saved.id);
        }
        lastSavedSnapshotRef.current = snapshot;
        if (!options?.silent) {
          setAutosaveStatus("saved");
        }
      } catch {
        if (!options?.silent) {
          setAutosaveStatus("idle");
        }
      }
    },
    [onAutosaveDraft, canAutosaveToServer, buildPayload],
  );

  useEffect(() => {
    if (!open || !canAutosaveToServer || isSubmittingRef.current) return;

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = setTimeout(() => {
      void performServerAutosave();
    }, 900);

    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
  }, [open, values, canAutosaveToServer, performServerAutosave]);

  useEffect(() => {
    if (!open || !canAutosaveToServer) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        void performServerAutosave({ silent: true, keepalive: true });
      }
    };

    const handlePageHide = () => {
      void performServerAutosave({ silent: true, keepalive: true });
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [open, canAutosaveToServer, performServerAutosave]);

  const commitPayload = useCallback(
    async (payload: CreateWaybillPayload) => {
      const targetId =
        mode === "edit" && initialWaybill?.id
          ? initialWaybill.id
          : draftIdRef.current;

      if (targetId && onAutosaveDraft) {
        await onAutosaveDraft(payload, targetId, { silent: false });
        return;
      }

      await onSubmit(payload);
    },
    [mode, initialWaybill?.id, onAutosaveDraft, onSubmit],
  );

  const handleSaveDraft = async () => {
    try {
      isSubmittingRef.current = true;
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      setSaving(true);
      setSubmitError(null);
      setSubmitMode("draft");
      await commitPayload(buildPayload("DRAFT"));
    } catch (err) {
      setSubmitError(err);
    } finally {
      setSaving(false);
      isSubmittingRef.current = false;
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const tankError = validateRequiredTanks(
      vehicleTanks,
      values.tankStartById,
      "при выезде",
    );
    if (tankError) {
      setSubmitError(new Error(tankError));
      return;
    }

    try {
      isSubmittingRef.current = true;
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      setSaving(true);
      setSubmitError(null);
      setSubmitMode("submit");
      const targetStatus: WaybillStatus =
        mode === "edit"
          ? values.status === "DRAFT"
            ? "CREATED"
            : values.status
          : "CREATED";
      await commitPayload(buildPayload(targetStatus));
    } catch (err) {
      setSubmitError(err);
    } finally {
      setSaving(false);
      isSubmittingRef.current = false;
    }
  };

  const handleDialogClose = useCallback(async () => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (canAutosaveToServer && !isSubmittingRef.current) {
      await performServerAutosave({ silent: true });
    }
    onClose();
  }, [canAutosaveToServer, performServerAutosave, onClose]);

  return {
    values,
    saving,
    submitError,
    clearSubmitError: () => setSubmitError(null),
    submitMode,
    autosaveStatus,
    missingRequiredFields,
    canSaveToServer,
    safeCommunicationTypeId,
    safeTransportTypeId,
    safeOwnerMarkId,
    vehicleTanks,
    summedTankStart,
    previousTelemetry,
    setField,
    handleSelectVehicle,
    handleChangeStartOdometer,
    handleChangeFuelStart,
    handleTankStartChange,
    handleFillAllTanks,
    handleApplyPreviousTelemetry,
    handleSaveDraft,
    handleFormSubmit,
    handleDialogClose,
  };
}