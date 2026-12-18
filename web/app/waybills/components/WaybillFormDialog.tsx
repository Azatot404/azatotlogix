"use client";

import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import type { WaybillFormDialogProps } from "./waybill-form/types";
import { useWaybillFormState } from "./waybill-form/useWaybillFormState";
import { DocumentDetailsSection } from "./waybill-form/DocumentDetailsSection";
import { CrewAndFleetSection } from "./waybill-form/CrewAndFleetSection";
import { RouteAndCargoSection } from "./waybill-form/RouteAndCargoSection";
import { DepartureTelemetrySection } from "./waybill-form/DepartureTelemetrySection";
import { HelpHint } from "./HelpHint";
import { CopyableErrorAlert } from "./CopyableErrorAlert";
import { shouldIgnoreDialogEscapeClose } from "./waybillUtils";
import {
  filterOtherEditors,
  formatEditorsLabel,
  useRealtimePresence,
} from "@/services/realtimeClient";

export type { WaybillFormDialogProps };

export function WaybillFormDialog(props: WaybillFormDialogProps) {
  const {
    open,
    mode,
    initialWaybill,
    copyFromWaybill,
    vehicles,
    trailers,
    drivers,
    clients,
    communicationTypes = [],
    transportTypes = [],
    ownerMarks = [],
    activeEditors = [],
    onClose,
  } = props;

  useRealtimePresence({
    entityType: "waybill",
    entityId: mode === "edit" ? initialWaybill?.id : null,
    enabled: Boolean(open && mode === "edit" && initialWaybill?.id),
    target: "form",
    targetLabel: "форма путевого листа",
  });

  const otherEditors = filterOtherEditors(activeEditors);

  const {
    values,
    saving,
    submitError,
    clearSubmitError,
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
    handleDialogClose: baseHandleDialogClose,
  } = useWaybillFormState(props);

  const [closingAutosave, setClosingAutosave] = useState(false);

  const handleCloseWithAutosave = async () => {
    if (saving || closingAutosave) return;
    try {
      setClosingAutosave(true);
      await baseHandleDialogClose();
    } catch {
      onClose();
    } finally {
      setClosingAutosave(false);
    }
  };

  const isBusy = saving || closingAutosave;

  const dialogTitle =
    mode === "edit"
      ? `Редактирование путевого листа № ${initialWaybill?.waybillNumber ?? values.waybillNumber}`
      : copyFromWaybill
        ? `Копия ПЛ № ${copyFromWaybill.waybillNumber}${values.waybillNumber ? ` → № ${values.waybillNumber}` : ""}`
        : values.waybillNumber
          ? `Новый путевой лист № ${values.waybillNumber}`
          : "Выписать новый путевой лист";

  const handleDialogCloseRequest = (
    event: object,
    reason: "backdropClick" | "escapeKeyDown",
  ) => {
    if (shouldIgnoreDialogEscapeClose(event, reason)) return;
    void handleCloseWithAutosave();
  };

  return (
    <Dialog
      open={open}
      onClose={handleDialogCloseRequest}
      fullWidth
      maxWidth="lg"
    >
      <form onSubmit={handleFormSubmit}>
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontWeight: 700,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
            <span>{dialogTitle}</span>
            {(autosaveStatus === "saving" || closingAutosave) && (
              <Chip
                size="small"
                variant="outlined"
                color="default"
                label="Страховка черновика..."
              />
            )}
            {autosaveStatus === "saved" && !closingAutosave && (
              <Chip
                size="small"
                variant="outlined"
                color="success"
                label="Черновик застрахован"
              />
            )}
          </Box>
          <IconButton
            size="small"
            onClick={() => void handleCloseWithAutosave()}
            disabled={isBusy}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          <Stack spacing={3} sx={{ pt: 0.5 }}>
            {otherEditors.length > 0 && (
              <Alert severity="warning">
                Сейчас этот путевой лист редактирует:{" "}
                <b>{formatEditorsLabel(otherEditors)}</b>
              </Alert>
            )}

            {Boolean(submitError) && (
              <CopyableErrorAlert
                error={submitError}
                fallbackMessage="Не удалось сохранить путевой лист"
                frontendWhere={`WaybillFormDialog.tsx (${mode === "edit" ? "редактирование ПЛ" : "создание ПЛ"})`}
                onClose={clearSubmitError}
              />
            )}

            <DocumentDetailsSection
              mode={mode}
              series={values.series}
              waybillNumber={values.waybillNumber}
              accountingNumber={values.accountingNumber}
              issueDate={values.issueDate}
              plannedStartAt={values.plannedStartAt}
              plannedEndAt={values.plannedEndAt}
              preTripMedicalAt={values.preTripMedicalAt}
              status={values.status}
              communicationTypeId={safeCommunicationTypeId}
              transportTypeId={safeTransportTypeId}
              ownerMarkId={safeOwnerMarkId}
              communicationTypes={communicationTypes}
              transportTypes={transportTypes}
              ownerMarks={ownerMarks}
              onChangeField={setField}
            />

            <Divider />

            <CrewAndFleetSection
              vehicles={vehicles}
              trailers={trailers}
              drivers={drivers}
              vehicleId={values.vehicleId}
              trailerIds={values.trailerIds}
              employeeId={values.employeeId}
              dispatcherId={values.dispatcherId}
              mechanicId={values.mechanicId}
              onChangeField={setField}
              onSelectVehicle={handleSelectVehicle}
            />

            <Divider />

            <RouteAndCargoSection
              clients={clients}
              departureMode={values.departureMode}
              departureClientId={values.departureClientId}
              departureAddressId={values.departureAddressId}
              departureLocationText={values.departureLocationText}
              destinationMode={values.destinationMode}
              destinationClientId={values.destinationClientId}
              destinationAddressId={values.destinationAddressId}
              destinationLocationText={values.destinationLocationText}
              isDangerousCargo={values.isDangerousCargo}
              cargoDescription={values.cargoDescription}
              onChangeField={setField}
            />

            <Divider />

            <DepartureTelemetrySection
              startOdometer={values.startOdometer}
              fuelStart={values.fuelStart}
              vehicleTanks={vehicleTanks}
              tankStartById={values.tankStartById}
              summedTankStart={summedTankStart}
              previousWaybillNumber={
                previousTelemetry?.sourceWaybillNumber ?? null
              }
              previousOdometer={previousTelemetry?.startOdometer ?? null}
              previousFuelStart={previousTelemetry?.fuelStart ?? null}
              onApplyPreviousTelemetry={handleApplyPreviousTelemetry}
              onChangeOdometer={handleChangeStartOdometer}
              onChangeFuelStart={handleChangeFuelStart}
              onChangeTankStart={handleTankStartChange}
              onFillAllTanks={handleFillAllTanks}
            />
          </Stack>
        </DialogContent>

        <DialogActions
          sx={{
            px: 3,
            py: 2,
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 1,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <Typography variant="caption" color="text.secondary">
              {!canSaveToServer
                ? `Укажите: ${missingRequiredFields.join(", ")}`
                : ""}
            </Typography>
            <HelpHint title="Сохранение черновика и оформление путёвки">
              <ul>
                <li>
                  <strong>Сохранить черновик</strong> — сохранит данные, чтобы
                  вернуться к заполнению позже. Порядковый номер ещё не
                  присвоится, скачать Excel/PDF пока нельзя.
                </li>
                <li>
                  <strong>
                    {mode === "edit"
                      ? "Сохранить изменения"
                      : "Выписать путевой лист"}
                  </strong>{" "}
                  — проведёт документ и закрепит за ним постоянный номер.
                </li>
              </ul>
            </HelpHint>
          </Box>

          <Stack direction="row" spacing={1}>
            <Button
              onClick={() => void handleCloseWithAutosave()}
              disabled={isBusy}
              sx={{ textTransform: "none" }}
            >
              Отмена
            </Button>
            {mode === "create" && (
              <Button
                type="button"
                variant="outlined"
                disabled={isBusy || !canSaveToServer}
                onClick={handleSaveDraft}
                sx={{ textTransform: "none" }}
              >
                {saving && submitMode === "draft"
                  ? "Сохранение..."
                  : "Сохранить черновик"}
              </Button>
            )}
            <Button
              type="submit"
              variant="contained"
              disabled={isBusy || !canSaveToServer}
              sx={{ textTransform: "none", px: 3 }}
            >
              {saving && submitMode === "submit"
                ? mode === "edit"
                  ? "Сохранение..."
                  : "Оформление..."
                : mode === "edit"
                  ? "Сохранить изменения"
                  : "Выписать путевой лист"}
            </Button>
          </Stack>
        </DialogActions>
      </form>
    </Dialog>
  );
}
