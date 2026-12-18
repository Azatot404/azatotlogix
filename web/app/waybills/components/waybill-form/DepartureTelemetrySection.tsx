"use client";

import {
  Box,
  Button,
  Chip,
  Grid,
  InputAdornment,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import LocalGasStationIcon from "@mui/icons-material/LocalGasStation";
import { HelpHint } from "../HelpHint";

interface DepartureTelemetrySectionProps {
  startOdometer: string;
  fuelStart: string;
  vehicleTanks: any[];
  tankStartById: Record<string, string>;
  summedTankStart: number | null;
  previousWaybillNumber?: string | null;
  previousOdometer?: number | null;
  previousFuelStart?: number | null;
  onApplyPreviousTelemetry?: () => void;
  onChangeOdometer: (val: string) => void;
  onChangeFuelStart: (val: string) => void;
  onChangeTankStart: (tankId: string, val: string) => void;
  onFillAllTanks: (modeType: "full" | "zero" | "clear") => void;
}

export function DepartureTelemetrySection({
  startOdometer,
  fuelStart,
  vehicleTanks,
  tankStartById,
  summedTankStart,
  previousWaybillNumber,
  previousOdometer,
  previousFuelStart,
  onApplyPreviousTelemetry,
  onChangeOdometer,
  onChangeFuelStart,
  onChangeTankStart,
  onFillAllTanks,
}: DepartureTelemetrySectionProps) {
  return (
    <Box>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 1,
          mb: 1.5,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <LocalGasStationIcon color="primary" fontSize="small" />
          <Typography
            variant="subtitle2"
            color="primary"
            sx={{ fontWeight: 700 }}
          >
            4. Показания при выезде из гаража
          </Typography>
          <HelpHint title="Пробег и остаток топлива при выезде">
            <ul>
              <li>
                <strong>Одометр при выезде</strong> — показания пробега на
                приборной панели (в километрах) перед началом рейса.
              </li>
              <li>
                <strong>Остаток топлива по бакам</strong> — укажите литры по
                каждому баку машины; суммарный остаток посчитается сам.
              </li>
              <li>
                <strong>Кнопка «Из ПЛ № ...»:</strong> берёт конечный пробег и
                остаток топлива из предыдущего путевого листа этой машины (по
                дате «Отправление по графику»). При создании новой путёвки
                данные подставляются сами; при редактировании старого листа
                нажмите эту кнопку, чтобы обновить цифры вручную.
              </li>
            </ul>
          </HelpHint>
        </Box>

        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
          {previousWaybillNumber && onApplyPreviousTelemetry && (
            <Button
              size="small"
              variant="outlined"
              onClick={onApplyPreviousTelemetry}
              title={[
                previousOdometer != null ? `Одометр: ${previousOdometer} км` : null,
                previousFuelStart != null ? `Топливо: ${previousFuelStart} л` : null,
              ]
                .filter(Boolean)
                .join(" · ") || undefined}
              sx={{ textTransform: "none" }}
            >
              Из ПЛ № {previousWaybillNumber}
              {previousOdometer != null || previousFuelStart != null
                ? ` (${[
                    previousOdometer != null ? `${previousOdometer} км` : null,
                    previousFuelStart != null ? `${previousFuelStart} л` : null,
                  ]
                    .filter(Boolean)
                    .join(", ")})`
                : ""}
            </Button>
          )}

          {vehicleTanks.length > 0 && (
            <>
              <Button
                size="small"
                variant="outlined"
                onClick={() => onFillAllTanks("full")}
                sx={{ textTransform: "none" }}
              >
                Заполнить все по объёму
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => onFillAllTanks("zero")}
                sx={{ textTransform: "none" }}
              >
                Обнулить все (0)
              </Button>
              <Button
                size="small"
                variant="text"
                color="inherit"
                onClick={() => onFillAllTanks("clear")}
                sx={{ textTransform: "none" }}
              >
                Очистить
              </Button>
            </>
          )}
        </Stack>
      </Box>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="Показания одометра при выезде"
            type="number"
            size="small"
            fullWidth
            slotProps={{
              htmlInput: { min: 0 },
              input: {
                endAdornment: (
                  <InputAdornment position="end">км</InputAdornment>
                ),
              },
            }}
            value={startOdometer}
            onChange={(e) => onChangeOdometer(e.target.value)}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label={
              vehicleTanks.length > 0
                ? "Суммарный остаток топлива при выезде"
                : "Остаток топлива при выезде"
            }
            type="number"
            size="small"
            fullWidth
            slotProps={{
              htmlInput: { step: "0.01", min: 0 },
              input: {
                endAdornment: <InputAdornment position="end">л</InputAdornment>,
              },
            }}
            value={fuelStart}
            onChange={(e) => onChangeFuelStart(e.target.value)}
          />
        </Grid>

        {vehicleTanks.length > 0 && (
          <Grid size={{ xs: 12 }}>
            <Paper
              variant="outlined"
              sx={{ p: 2, borderRadius: 2, bgcolor: "action.hover" }}
            >
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", mb: 1.5, fontWeight: 600 }}
              >
                Остаток топлива по бакам при выезде ({vehicleTanks.length})
              </Typography>

              <Grid container spacing={2}>
                {vehicleTanks.map((tank: any, idx: number) => {
                  const tid = String(tank.id);
                  const label =
                    tank.name || `Бак ${tank.tankNumber ?? idx + 1}`;
                  const cap =
                    tank.capacityLiters != null
                      ? `${tank.capacityLiters} л`
                      : null;
                  const fuelName = tank.fuelType?.name || null;

                  return (
                    <Grid key={tid} size={{ xs: 12, sm: 6 }}>
                      <TextField
                        label={`${label}${cap ? ` · макс. ${cap}` : ""}`}
                        type="number"
                        size="small"
                        fullWidth
                        required
                        slotProps={{
                          htmlInput: {
                            step: "0.01",
                            min: 0,
                            ...(tank.capacityLiters > 0
                              ? { max: Number(tank.capacityLiters) }
                              : {}),
                          },
                          input: {
                            endAdornment: (
                              <InputAdornment position="end">л</InputAdornment>
                            ),
                          },
                        }}
                        value={tankStartById[tid] ?? ""}
                        onChange={(e) => onChangeTankStart(tid, e.target.value)}
                        helperText={
                          fuelName
                            ? `Топливо: ${fuelName} · обязательно (можно 0)`
                            : "Обязательно для заполнения (можно 0)"
                        }
                      />
                    </Grid>
                  );
                })}
              </Grid>

              {summedTankStart !== null && (
                <Box sx={{ mt: 1.5 }}>
                  <Chip
                    size="small"
                    color="primary"
                    variant="outlined"
                    label={`Итого по бакам: ${summedTankStart} л`}
                  />
                </Box>
              )}
            </Paper>
          </Grid>
        )}
      </Grid>
    </Box>
  );
}
