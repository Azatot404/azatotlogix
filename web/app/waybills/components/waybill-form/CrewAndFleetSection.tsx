"use client";

import { useMemo } from "react";
import { Autocomplete, Box, Grid, TextField, Typography } from "@mui/material";
import PersonIcon from "@mui/icons-material/Person";
import { HelpHint } from "../HelpHint";
import type { WaybillFormValues } from "./types";

interface CrewAndFleetSectionProps {
  vehicles: any[];
  trailers: any[];
  drivers: any[];
  vehicleId: string;
  trailerIds: string[];
  employeeId: string;
  dispatcherId: string;
  mechanicId: string;
  onChangeField: <K extends keyof WaybillFormValues>(
    key: K,
    value: WaybillFormValues[K],
  ) => void;
  onSelectVehicle: (nextVehicleId: string) => void;
}

const getDriverLabel = (d: any) =>
  d?.fullName ||
  `${d?.lastName || ""} ${d?.firstName || ""} ${d?.middleName || ""}`.trim();

const getVehicleLabel = (v: any) =>
  `${v?.brandModel || ""} — ${v?.licensePlate || ""}${
    v?.totalCapacityLiters ? ` (${v.totalCapacityLiters} л)` : ""
  }`.trim();

const getTrailerLabel = (t: any) =>
  `${t?.brandModel || ""} (${t?.licensePlate || ""})${
    t?.garageNumber ? ` · Гар. № ${t.garageNumber}` : ""
  }`.trim();

export function CrewAndFleetSection({
  vehicles,
  trailers,
  drivers,
  vehicleId,
  trailerIds,
  employeeId,
  dispatcherId,
  mechanicId,
  onChangeField,
  onSelectVehicle,
}: CrewAndFleetSectionProps) {
  const selectedDriver = useMemo(
    () => drivers.find((d) => String(d.id) === String(employeeId)) || null,
    [drivers, employeeId],
  );

  const selectedDispatcher = useMemo(
    () => drivers.find((d) => String(d.id) === String(dispatcherId)) || null,
    [drivers, dispatcherId],
  );

  const selectedMechanic = useMemo(
    () => drivers.find((d) => String(d.id) === String(mechanicId)) || null,
    [drivers, mechanicId],
  );

  const selectedTrailers = useMemo(
    () =>
      trailerIds
        .map((id) => trailers.find((t) => String(t.id) === String(id)))
        .filter(Boolean),
    [trailers, trailerIds],
  );

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => String(v.id) === String(vehicleId)) || null,
    [vehicles, vehicleId],
  );

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
        <PersonIcon color="primary" fontSize="small" />
        <Typography
          variant="subtitle2"
          color="primary"
          sx={{ fontWeight: 700 }}
        >
          2. Водитель, диспетчер, механик, тягач и прицепы
        </Typography>
        <HelpHint title="Выбор сотрудников и транспорта">
          <ul>
            <li>
              <strong>Водитель</strong> и <strong>Тягач / автомобиль</strong>{" "}
              — обязательные поля (отмечены звёздочкой *). Без них нельзя
              сохранить путевой лист.
            </li>
            <li>
              <strong>Как быстро найти:</strong> нажмите на поле и начните
              печатать фамилию водителя, марку машины или госномер — список сам
              сузится.
            </li>
            <li>
              <strong>Прицепы, диспетчер, механик</strong> — заполняются по
              необходимости (можно выбрать один или несколько прицепов).
            </li>
          </ul>
        </HelpHint>
      </Box>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Autocomplete
            size="small"
            options={drivers}
            value={selectedDriver}
            onChange={(_, val) =>
              onChangeField("employeeId", val ? String(val.id) : "")
            }
            getOptionLabel={getDriverLabel}
            isOptionEqualToValue={(opt, val) =>
              String(opt.id) === String(val.id)
            }
            noOptionsText="Сотрудники не найдены"
            renderInput={(params) => (
              <TextField
                {...params}
                label="Водитель"
                required
                placeholder="Начните вводить ФИО..."
              />
            )}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <Autocomplete
            multiple
            size="small"
            options={trailers}
            value={selectedTrailers}
            onChange={(_, vals) =>
              onChangeField(
                "trailerIds",
                vals.map((v: any) => String(v.id)),
              )
            }
            getOptionLabel={getTrailerLabel}
            isOptionEqualToValue={(opt, val) =>
              String(opt.id) === String(val.id)
            }
            noOptionsText="Прицепы не найдены"
            renderInput={(params) => (
              <TextField
                {...params}
                label="Прицепы (опционально)"
                placeholder={
                  selectedTrailers.length === 0
                    ? "Выберите один или несколько..."
                    : ""
                }
              />
            )}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <Autocomplete
            size="small"
            options={drivers}
            value={selectedDispatcher}
            onChange={(_, val) =>
              onChangeField("dispatcherId", val ? String(val.id) : "")
            }
            getOptionLabel={getDriverLabel}
            isOptionEqualToValue={(opt, val) =>
              String(opt.id) === String(val.id)
            }
            noOptionsText="Сотрудники не найдены"
            renderInput={(params) => (
              <TextField
                {...params}
                label="Диспетчер (опционально)"
                placeholder="Начните вводить ФИО..."
              />
            )}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <Autocomplete
            size="small"
            options={drivers}
            value={selectedMechanic}
            onChange={(_, val) =>
              onChangeField("mechanicId", val ? String(val.id) : "")
            }
            getOptionLabel={getDriverLabel}
            isOptionEqualToValue={(opt, val) =>
              String(opt.id) === String(val.id)
            }
            noOptionsText="Сотрудники не найдены"
            renderInput={(params) => (
              <TextField
                {...params}
                label="Механик (опционально)"
                placeholder="Начните вводить ФИО..."
              />
            )}
          />
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Autocomplete
            size="small"
            options={vehicles}
            value={selectedVehicle}
            onChange={(_, val) => onSelectVehicle(val ? String(val.id) : "")}
            getOptionLabel={getVehicleLabel}
            isOptionEqualToValue={(opt, val) =>
              String(opt.id) === String(val.id)
            }
            noOptionsText="Машины не найдены"
            renderInput={(params) => (
              <TextField
                {...params}
                label="Тягач / автомобиль"
                required
                placeholder="Начните вводить марку или госномер..."
              />
            )}
          />
        </Grid>
      </Grid>
    </Box>
  );
}
