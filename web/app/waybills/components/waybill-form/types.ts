import type {
  Waybill,
  WaybillStatus,
  CreateWaybillPayload,
  DictionaryOption,
} from "../../waybillsApi";
import type { RealtimePresenceEditor } from "@/services/realtimeClient";

export type WaybillFormDialogProps = {
  open: boolean;
  mode: "create" | "edit";
  initialWaybill?: Waybill | null;
  copyFromWaybill?: Waybill | null;
  defaultNextNumber?: string;
  companyId?: string;
  vehicles: any[];
  trailers: any[];
  drivers: any[];
  clients: any[];
  communicationTypes?: DictionaryOption[];
  transportTypes?: DictionaryOption[];
  ownerMarks?: DictionaryOption[];
  activeEditors?: RealtimePresenceEditor[];
  onClose: () => void;
  onSubmit: (payload: CreateWaybillPayload) => Promise<void>;
  onAutosaveDraft?: (
    payload: CreateWaybillPayload,
    existingDraftId?: string,
    options?: { silent?: boolean; keepalive?: boolean },
  ) => Promise<Waybill | void>;
};

export type RoutePointMode = "address" | "text";

export interface WaybillFormValues {
  waybillNumber: string;
  accountingNumber: string;
  series: string;
  issueDate: string;
  plannedStartAt: string;
  plannedEndAt: string;
  actualEndAt: string;
  preTripMedicalAt: string;
  status: WaybillStatus;
  vehicleId: string;
  trailerIds: string[];
  employeeId: string;
  dispatcherId: string;
  mechanicId: string;
  isDangerousCargo: boolean;
  cargoDescription: string;
  departureMode: RoutePointMode;
  departureClientId: string;
  departureAddressId: string;
  departureLocationText: string;
  destinationMode: RoutePointMode;
  destinationClientId: string;
  destinationAddressId: string;
  destinationLocationText: string;
  communicationTypeId: string;
  transportTypeId: string;
  ownerMarkId: string;
  startOdometer: string;
  fuelStart: string;
  tankStartById: Record<string, string>;
  tankFuelStartManual: boolean;
}