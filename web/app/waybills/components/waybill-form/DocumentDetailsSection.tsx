"use client";

import {
  Box,
  Button,
  Grid,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import EventRangeIcon from "@mui/icons-material/DateRange";
import DeleteIcon from "@mui/icons-material/Delete";
import type { WaybillStatus, DictionaryOption } from "../../waybillsApi";
import { toDateTimeLocalInput } from "../waybillUtils";
import { MskDateTimeField } from "../MskDateTimeField";
import { HelpHint } from "../HelpHint";
import type { WaybillFormValues } from "./types";

interface DocumentDetailsSectionProps {
  mode: "create" | "edit";
  series: string;
  waybillNumber: string;
  accountingNumber: string;
  issueDate: string;
  plannedStartAt: string;
  plannedEndAt: string;
  preTripMedicalAt: string;
  status: WaybillStatus;
  communicationTypeId: string;
  transportTypeId: string;
  ownerMarkId: string;
  communicationTypes: DictionaryOption[];
  transportTypes: DictionaryOption[];
  ownerMarks: DictionaryOption[];
  onChangeField: <K extends keyof WaybillFormValues>(
    key: K,
    value: WaybillFormValues[K],
  ) => void;
}

function toDateTimeLocalMskValue(value: string): string {
  if (!value) return "";
  const trimmed = value.trim();
  // Уже готовый формат поля datetime-local (YYYY-MM-DDTHH:mm) — не пересчитываем повторно
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return toDateTimeLocalInput(trimmed);
}

function formatPrintNumber(raw?: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    return `№${Number(trimmed)}`;
  }
  return trimmed.startsWith("№") ? trimmed : `№${trimmed}`;
}

export function DocumentDetailsSection({
  mode,
  series,
  waybillNumber,
  accountingNumber,
  issueDate,
  plannedStartAt,
  plannedEndAt,
  preTripMedicalAt,
  status,
  communicationTypeId,
  transportTypeId,
  ownerMarkId,
  communicationTypes,
  transportTypes,
  ownerMarks,
  onChangeField,
}: DocumentDetailsSectionProps) {
  const formattedNumber = formatPrintNumber(waybillNumber);

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.75 }}>
        <DescriptionOutlinedIcon color="primary" fontSize="small" />
        <Typography
          variant="subtitle1"
          color="primary"
          sx={{ fontWeight: 700, letterSpacing: 0.1 }}
        >
          1. Реквизиты и сроки документа
        </Typography>
        <HelpHint title="Как заполнить реквизиты документа">
          <p>
            <strong>Номер путевого листа</strong> программа присвоит сама
            после нажатия кнопки «Выписать путевой лист».
          </p>
          <ul>
            <li>
              <strong>Серия</strong> и <strong>Бухгалтерский номер</strong> —
              заполняйте, только если у вас принят отдельный внутренний учёт
              (например, серия «ПЛ», бухгалтерский № «БУХ-0001»). Поля
              необязательные.
            </li>
            <li>
              <strong>Дата выдачи</strong> — когда путевой лист выписан (по
              московскому времени).
            </li>
            <li>
              <strong>Вид сообщения, перевозок, отметки владельца</strong> —
              справочные отметки для печатной формы. Если не нужно, оставьте «Не
              выбрано».
            </li>
          </ul>
        </HelpHint>
      </Box>

      <Stack spacing={2}>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            alignItems: { xs: "flex-start", sm: "center" },
            gap: 2,
          }}
        >
          {formattedNumber && (
            <Typography
              variant="h6"
              component="span"
              sx={{
                fontWeight: 700,
                lineHeight: 1.2,
                pr: 0.5,
                flexShrink: 0,
              }}
            >
              {formattedNumber}
            </Typography>
          )}

          <Grid container spacing={2} sx={{ flex: 1, width: "100%" }}>
            <Grid size={{ xs: 12, sm: mode === "edit" ? 2.5 : 3 }}>
              <TextField
                label="Серия"
                placeholder="ПЛ"
                size="small"
                fullWidth
                value={series}
                onChange={(e) => onChangeField("series", e.target.value)}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: mode === "edit" ? 3.5 : 4.5 }}>
              <TextField
                label="Бухгалтерский номер"
                placeholder="БУХ-0001"
                size="small"
                fullWidth
                value={accountingNumber}
                onChange={(e) =>
                  onChangeField("accountingNumber", e.target.value)
                }
              />
            </Grid>

            <Grid size={{ xs: 12, sm: mode === "edit" ? 3 : 4.5 }}>
              <MskDateTimeField
                label="Дата выдачи"
                size="small"
                fullWidth
                required
                value={toDateTimeLocalMskValue(issueDate)}
                onChangeValue={(next) => onChangeField("issueDate", next)}
              />
            </Grid>

            {mode === "edit" && (
              <Grid size={{ xs: 12, sm: 3 }}>
                <TextField
                  select
                  label="Статус"
                  size="small"
                  fullWidth
                  value={status}
                  onChange={(e) =>
                    onChangeField("status", e.target.value as WaybillStatus)
                  }
                >
                  <MenuItem value="DRAFT">Черновик</MenuItem>
                  <MenuItem value="CREATED">Оформлен</MenuItem>
                  <MenuItem value="IN_PROGRESS">В рейсе</MenuItem>
                  <MenuItem value="CLOSED">Закрыт</MenuItem>
                  <MenuItem value="CANCELLED">Отменён</MenuItem>
                </TextField>
              </Grid>
            )}
          </Grid>
        </Box>

        <Paper
          variant="outlined"
          sx={{
            p: 1.75,
            borderRadius: 2,
            bgcolor: "grey.50",
            borderColor: "divider",
          }}
        >
          <Box
            sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1.25 }}
          >
            <EventRangeIcon sx={{ fontSize: 16, color: "text.secondary" }} />
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontWeight: 600 }}
            >
              Плановые дата и время по графику (МСК)
            </Typography>
            <HelpHint title="Плановые дата и время рейса (МСК)">
              <p>
                Укажите планируемые дату и время выезда и возвращения машины по
                московскому времени (обычно 08:00 — 20:00).
              </p>
              <p>
                <strong>На что влияет:</strong> именно по времени{" "}
                <em>«Отправление по графику»</em> программа находит предыдущий
                путевой лист этой машины, чтобы подставить начальный пробег и
                остаток топлива.
              </p>
              <p>
                <strong>Совет по вводу:</strong> можно нажать на значок
                календаря справа в поле или ввести цифры с клавиатуры по очереди
                (день, месяц, год, часы, минуты).
              </p>
            </HelpHint>
          </Box>

          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <MskDateTimeField
                label="Отправление по графику (дата и время)"
                size="small"
                fullWidth
                sx={{ bgcolor: "background.paper" }}
                value={toDateTimeLocalMskValue(plannedStartAt)}
                onChangeValue={(next) => onChangeField("plannedStartAt", next)}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <MskDateTimeField
                label="Окончание по графику (дата и время)"
                size="small"
                fullWidth
                sx={{ bgcolor: "background.paper" }}
                value={toDateTimeLocalMskValue(plannedEndAt)}
                onChangeValue={(next) => onChangeField("plannedEndAt", next)}
              />
            </Grid>

            <Grid size={{ xs: 12 }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1.5,
                  flexWrap: "wrap",
                  pt: 0.5,
                }}
              >
                <Box sx={{ flex: "1 1 280px" }}>
                  <MskDateTimeField
                    label="Предрейсовый медосмотр (МСК)"
                    size="small"
                    fullWidth
                    sx={{ bgcolor: "background.paper" }}
                    value={toDateTimeLocalMskValue(preTripMedicalAt)}
                    onChangeValue={(next) =>
                      onChangeField("preTripMedicalAt", next)
                    }
                    helperText="По умолчанию -40 мин до планового выезда; можно изменить или удалить"
                  />
                </Box>
                {preTripMedicalAt && (
                  <Button
                    size="small"
                    color="inherit"
                    variant="outlined"
                    startIcon={<DeleteIcon />}
                    onClick={() => onChangeField("preTripMedicalAt", "")}
                    sx={{ textTransform: "none", mb: 2.5 }}
                  >
                    Удалить осмотр
                  </Button>
                )}
              </Box>
            </Grid>
          </Grid>
        </Paper>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              select
              label="Вид сообщения"
              size="small"
              fullWidth
              value={communicationTypeId}
              onChange={(e) =>
                onChangeField("communicationTypeId", e.target.value)
              }
            >
              <MenuItem value="">
                <em>Не выбрано</em>
              </MenuItem>
              {communicationTypes.map((item) => (
                <MenuItem key={item.id} value={String(item.id)}>
                  {item.name}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              select
              label="Вид перевозок"
              size="small"
              fullWidth
              value={transportTypeId}
              onChange={(e) => onChangeField("transportTypeId", e.target.value)}
            >
              <MenuItem value="">
                <em>Не выбрано</em>
              </MenuItem>
              {transportTypes.map((item) => (
                <MenuItem key={item.id} value={String(item.id)}>
                  {item.name}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              select
              label="Отметки владельца"
              size="small"
              fullWidth
              value={ownerMarkId}
              onChange={(e) => onChangeField("ownerMarkId", e.target.value)}
            >
              <MenuItem value="">
                <em>Не выбрано</em>
              </MenuItem>
              {ownerMarks.map((item) => (
                <MenuItem key={item.id} value={String(item.id)}>
                  {item.name}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
        </Grid>
      </Stack>
    </Box>
  );
}
