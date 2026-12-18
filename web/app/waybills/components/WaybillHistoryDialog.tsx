"use client";

import React, { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import HistoryIcon from "@mui/icons-material/History";
import {
  fetchWaybillHistory,
  type WaybillAuditAction,
  type WaybillAuditLogItem,
} from "../waybillsApi";

const ACTION_META: Record<
  WaybillAuditAction,
  { label: string; color: "success" | "primary" | "error" | "info" | "warning" | "secondary" }
> = {
  CREATE: { label: "Создание", color: "success" },
  UPDATE: { label: "Изменение", color: "primary" },
  DELETE: { label: "Удаление", color: "error" },
  ADD_REFUELING: { label: "Добавлена заправка", color: "info" },
  DELETE_REFUELING: { label: "Удалена заправка", color: "warning" },
  RESTORE: { label: "Восстановление", color: "secondary" },
};

function formatMskDateTime(raw: string): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw || "—";
  return date.toLocaleString("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export interface WaybillHistoryDialogProps {
  open: boolean;
  waybillId: string | null;
  waybillNumber?: string | null;
  onClose: () => void;
}

export default function WaybillHistoryDialog({
  open,
  waybillId,
  waybillNumber,
  onClose,
}: WaybillHistoryDialogProps) {
  const [logs, setLogs] = useState<WaybillAuditLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !waybillId) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setLoading(true);
      setError(null);
      fetchWaybillHistory(waybillId)
        .then((items) => {
          if (active) setLogs(items);
        })
        .catch((err: unknown) => {
          if (active) {
            setError(
              err instanceof Error
                ? err.message
                : "Не удалось загрузить историю изменений",
            );
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });

    return () => {
      active = false;
    };
  }, [open, waybillId]);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <HistoryIcon color="primary" />
        <span>
          История изменений путевого листа{" "}
          {waybillNumber ? `№ ${waybillNumber}` : ""}
        </span>
      </DialogTitle>

      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}>
            <CircularProgress />
          </Box>
        ) : logs.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 2 }}>
            История изменений по этому путевому листу пока пуста.
          </Typography>
        ) : (
          <Stack spacing={2}>
            {logs.map((entry) => {
              const meta = ACTION_META[entry.action] || {
                label: entry.action,
                color: "primary" as const,
              };
              const actorLabel =
                entry.actorName ||
                entry.actorEmail ||
                "Система / Неизвестный пользователь";

              return (
                <Paper key={entry.id} variant="outlined" sx={{ p: 2 }}>
                  <Box
                    sx={{
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 1,
                      mb: entry.changes.length > 0 ? 1.5 : 0,
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Chip
                        size="small"
                        label={meta.label}
                        color={meta.color}
                      />
                      <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                        {actorLabel}
                      </Typography>
                      {entry.actorEmail && entry.actorName && (
                        <Typography variant="caption" color="text.secondary">
                          ({entry.actorEmail})
                        </Typography>
                      )}
                    </Box>

                    <Typography variant="caption" color="text.secondary">
                      {formatMskDateTime(entry.createdAt)} МСК
                    </Typography>
                  </Box>

                  {entry.summary && (
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ mb: entry.changes.length > 0 ? 1 : 0 }}
                    >
                      {entry.summary}
                    </Typography>
                  )}

                  {entry.changes.length > 0 && (
                    <TableContainer component={Paper} variant="outlined">
                      <Table size="small">
                        <TableHead sx={{ bgcolor: "grey.50" }}>
                          <TableRow>
                            <TableCell sx={{ fontWeight: "bold", width: "28%" }}>
                              Поле
                            </TableCell>
                            <TableCell sx={{ fontWeight: "bold", width: "36%" }}>
                              Было
                            </TableCell>
                            <TableCell sx={{ fontWeight: "bold", width: "36%" }}>
                              Стало
                            </TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {entry.changes.map((chg) => (
                            <TableRow key={`${entry.id}-${chg.field}`}>
                              <TableCell sx={{ fontWeight: 500 }}>
                                {chg.label}
                              </TableCell>
                              <TableCell
                                sx={{
                                  color: "text.secondary",
                                  wordBreak: "break-word",
                                }}
                              >
                                {chg.before ?? "—"}
                              </TableCell>
                              <TableCell sx={{ wordBreak: "break-word" }}>
                                {chg.after ?? "—"}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}
                </Paper>
              );
            })}
          </Stack>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Закрыть</Button>
      </DialogActions>
    </Dialog>
  );
}
