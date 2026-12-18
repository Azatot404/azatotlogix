"use client";

import type React from "react";
import { useMemo } from "react";
import {
  Autocomplete,
  Box,
  Grid,
  MenuItem,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import RouteIcon from "@mui/icons-material/Route";
import { HelpHint } from "../HelpHint";
import type { RoutePointMode, WaybillFormValues } from "./types";

interface RouteAndCargoSectionProps {
  clients: any[];
  departureMode: RoutePointMode;
  departureClientId: string;
  departureAddressId: string;
  departureLocationText: string;
  destinationMode: RoutePointMode;
  destinationClientId: string;
  destinationAddressId: string;
  destinationLocationText: string;
  isDangerousCargo: boolean;
  cargoDescription: string;
  onChangeField: <K extends keyof WaybillFormValues>(
    key: K,
    value: WaybillFormValues[K],
  ) => void;
}

const getAddressLabel = (a: any) =>
  `${a?.city ? `${a.city}, ` : ""}${a?.address || ""}`.trim();

const resizableTextareaSx = {
  alignItems: "flex-start",
  "& textarea": {
    resize: "vertical",
    minHeight: 52,
  },
};

export function RouteAndCargoSection({
  clients,
  departureMode,
  departureClientId,
  departureAddressId,
  departureLocationText,
  destinationMode,
  destinationClientId,
  destinationAddressId,
  destinationLocationText,
  isDangerousCargo,
  cargoDescription,
  onChangeField,
}: RouteAndCargoSectionProps) {

  const selectedDepartureClient = useMemo(
    () =>
      clients.find((c) => String(c.id) === String(departureClientId)) || null,
    [clients, departureClientId],
  );

  const departureAddresses = useMemo(
    () => selectedDepartureClient?.addresses || [],
    [selectedDepartureClient],
  );

  const selectedDepartureAddress = useMemo(
    () =>
      departureAddresses.find(
        (a: any) => String(a.id) === String(departureAddressId),
      ) || null,
    [departureAddresses, departureAddressId],
  );

  const selectedDestinationClient = useMemo(
    () =>
      clients.find((c) => String(c.id) === String(destinationClientId)) || null,
    [clients, destinationClientId],
  );

  const destinationAddresses = useMemo(
    () => selectedDestinationClient?.addresses || [],
    [selectedDestinationClient],
  );

  const selectedDestinationAddress = useMemo(
    () =>
      destinationAddresses.find(
        (a: any) => String(a.id) === String(destinationAddressId),
      ) || null,
    [destinationAddresses, destinationAddressId],
  );

  const handleDepartureTabChange = (
    _: React.MouseEvent<HTMLElement>,
    nextTab: RoutePointMode | null,
  ) => {
    if (!nextTab) return;
    onChangeField("departureMode", nextTab);
  };

  const handleDestinationTabChange = (
    _: React.MouseEvent<HTMLElement>,
    nextTab: RoutePointMode | null,
  ) => {
    if (!nextTab) return;
    onChangeField("destinationMode", nextTab);
  };

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
        <RouteIcon color="primary" fontSize="small" />
        <Typography
          variant="subtitle2"
          color="primary"
          sx={{ fontWeight: 700 }}
        >
          3. Маршрут и груз
        </Typography>
        <HelpHint title="Как заполнить маршрут и груз">
          <ul>
            <li>
              <strong>По адресу:</strong> выберите заказчика (клиента) из
              справочника, затем выберите нужный адрес погрузки или разгрузки.
            </li>
            <li>
              <strong>Текстом:</strong> если клиента нет в базе или удобнее
              написать адрес вручную — переключите кнопку на «Текстом» и
              впишите место своими словами.
            </li>
            <li>
              <strong>Опасный груз:</strong> выберите «Да» только для грузов
              ДОПОГ — в печатной форме появится соответствующая отметка.
            </li>
            <li>
              <strong>Груз:</strong> в свободной форме напишите, что везёте
              (название, вес, примечания).
            </li>
          </ul>
        </HelpHint>
      </Box>

      <Grid container spacing={2}>
        {/* Откуда / место погрузки */}
        <Grid size={{ xs: 12 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 1,
              mb: 1,
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 600 }}>
              Откуда (место погрузки)
            </Typography>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={departureMode}
              onChange={handleDepartureTabChange}
            >
              <ToggleButton value="address">По адресу</ToggleButton>
              <ToggleButton value="text">Текстом</ToggleButton>
            </ToggleButtonGroup>
          </Box>

          {departureMode === "address" ? (
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Autocomplete
                  size="small"
                  options={clients}
                  value={selectedDepartureClient}
                  onChange={(_, val) => {
                    onChangeField(
                      "departureClientId",
                      val ? String(val.id) : "",
                    );
                    onChangeField("departureAddressId", "");
                  }}
                  getOptionLabel={(c) => c?.name || ""}
                  isOptionEqualToValue={(opt, val) =>
                    String(opt.id) === String(val.id)
                  }
                  noOptionsText="Клиенты не найдены"
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Пункт погрузки (Клиент)"
                      placeholder="Начните вводить название..."
                    />
                  )}
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>
                <Autocomplete
                  size="small"
                  disabled={
                    !departureClientId || departureAddresses.length === 0
                  }
                  options={departureAddresses}
                  value={selectedDepartureAddress}
                  onChange={(_, val) =>
                    onChangeField(
                      "departureAddressId",
                      val ? String(val.id) : "",
                    )
                  }
                  getOptionLabel={getAddressLabel}
                  isOptionEqualToValue={(opt, val) =>
                    String(opt.id) === String(val.id)
                  }
                  noOptionsText="Адреса не найдены"
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Адрес погрузки"
                      placeholder={
                        !departureClientId
                          ? "Сначала выберите клиента"
                          : departureAddresses.length === 0
                            ? "У клиента нет адресов"
                            : "Выберите или начните ввод..."
                      }
                    />
                  )}
                />
              </Grid>
            </Grid>
          ) : (
            <TextField
              label="Откуда (текстом)"
              placeholder="Напишите или вставьте откуда (город, адрес, склад, площадка)..."
              size="small"
              fullWidth
              multiline
              minRows={2}
              maxRows={8}
              value={departureLocationText}
              onChange={(e) =>
                onChangeField("departureLocationText", e.target.value)
              }
              slotProps={{ input: { sx: resizableTextareaSx } }}
            />
          )}
        </Grid>

        {/* Куда / место разгрузки */}
        <Grid size={{ xs: 12 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 1,
              mb: 1,
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 600 }}>
              Куда (место разгрузки)
            </Typography>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={destinationMode}
              onChange={handleDestinationTabChange}
            >
              <ToggleButton value="address">По адресу</ToggleButton>
              <ToggleButton value="text">Текстом</ToggleButton>
            </ToggleButtonGroup>
          </Box>

          {destinationMode === "address" ? (
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Autocomplete
                  size="small"
                  options={clients}
                  value={selectedDestinationClient}
                  onChange={(_, val) => {
                    onChangeField(
                      "destinationClientId",
                      val ? String(val.id) : "",
                    );
                    onChangeField("destinationAddressId", "");
                  }}
                  getOptionLabel={(c) => c?.name || ""}
                  isOptionEqualToValue={(opt, val) =>
                    String(opt.id) === String(val.id)
                  }
                  noOptionsText="Клиенты не найдены"
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Пункт разгрузки (Клиент)"
                      placeholder="Начните вводить название..."
                    />
                  )}
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>
                <Autocomplete
                  size="small"
                  disabled={
                    !destinationClientId || destinationAddresses.length === 0
                  }
                  options={destinationAddresses}
                  value={selectedDestinationAddress}
                  onChange={(_, val) =>
                    onChangeField(
                      "destinationAddressId",
                      val ? String(val.id) : "",
                    )
                  }
                  getOptionLabel={getAddressLabel}
                  isOptionEqualToValue={(opt, val) =>
                    String(opt.id) === String(val.id)
                  }
                  noOptionsText="Адреса не найдены"
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Адрес разгрузки"
                      placeholder={
                        !destinationClientId
                          ? "Сначала выберите клиента"
                          : destinationAddresses.length === 0
                            ? "У клиента нет адресов"
                            : "Выберите или начните ввод..."
                      }
                    />
                  )}
                />
              </Grid>
            </Grid>
          ) : (
            <TextField
              label="Куда (текстом)"
              placeholder="Напишите или вставьте куда (город, адрес, склад, объект)..."
              size="small"
              fullWidth
              multiline
              minRows={2}
              maxRows={8}
              value={destinationLocationText}
              onChange={(e) =>
                onChangeField("destinationLocationText", e.target.value)
              }
              slotProps={{ input: { sx: resizableTextareaSx } }}
            />
          )}
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            select
            label="Опасный груз"
            size="small"
            fullWidth
            value={isDangerousCargo ? "true" : "false"}
            onChange={(e) =>
              onChangeField("isDangerousCargo", e.target.value === "true")
            }
          >
            <MenuItem value="false">Нет</MenuItem>
            <MenuItem value="true">Да</MenuItem>
          </TextField>
        </Grid>

        <Grid size={{ xs: 12 }}>
          <TextField
            label="Груз"
            size="small"
            fullWidth
            multiline
            minRows={2}
            maxRows={8}
            value={cargoDescription}
            onChange={(e) => onChangeField("cargoDescription", e.target.value)}
            placeholder="Укажите наименование, характеристики, вес или особые отметки по грузу..."
            slotProps={{
              input: {
                sx: {
                  alignItems: "flex-start",
                  "& textarea": {
                    resize: "vertical",
                    minHeight: 48,
                  },
                },
              },
            }}
          />
        </Grid>
      </Grid>
    </Box>
  );
}
