"use client";

import {
  Box,
  Typography,
  Button,
  Stack,
  Card,
  IconButton,
  Chip,
  TableContainer,
  Paper,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Tooltip,
} from "@mui/material";
import RvHookupIcon from "@mui/icons-material/RvHookup";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import { LicensePlateBadge } from "./LicensePlateBadge";

interface TrailersTabContentProps {
  trailers: any[];
  searchQuery: string;
  onOpenCreate: () => void;
  onEditTrailer: (trailer: any) => void;
  onDeleteTrailer: (id: string) => void;
}

export function TrailersTabContent({
  trailers,
  searchQuery,
  onOpenCreate,
  onEditTrailer,
  onDeleteTrailer,
}: TrailersTabContentProps) {
  if (trailers.length === 0) {
    return (
      <Box sx={{ textAlign: "center", py: 6 }}>
        <RvHookupIcon sx={{ fontSize: 48, color: "text.disabled", mb: 1 }} />
        <Typography variant="h6" color="text.secondary" gutterBottom>
          {searchQuery
            ? "По вашему запросу прицепы не найдены"
            : "В автопарке пока нет прицепов"}
        </Typography>
        {!searchQuery && (
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={onOpenCreate}
            sx={{ mt: 1, textTransform: "none" }}
          >
            Добавить первый прицеп
          </Button>
        )}
      </Box>
    );
  }

  return (
    <>
      {/* Мобильные карточки */}
      <Stack spacing={2} sx={{ display: { xs: "flex", md: "none" } }}>
        {trailers.map((t) => (
          <Card key={t.id} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                mb: 1.5,
              }}
            >
              <Box>
                <Typography
                  variant="subtitle1"
                  sx={{ fontWeight: 700, mb: 0.5 }}
                >
                  {t.brandModel}
                </Typography>
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    flexWrap: "wrap",
                  }}
                >
                  <LicensePlateBadge plate={t.licensePlate} />
                  {t.garageNumber && (
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontFamily: "monospace", fontWeight: 600 }}
                    >
                      Гар. № {t.garageNumber}
                    </Typography>
                  )}
                </Box>
              </Box>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                <IconButton
                  size="small"
                  color="primary"
                  onClick={() => onEditTrailer(t)}
                >
                  <EditIcon fontSize="small" />
                </IconButton>
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => onDeleteTrailer(t.id)}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            </Box>

            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                pt: 1.5,
                borderTop: "1px dashed",
                borderColor: "divider",
              }}
            >
              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block" }}
                >
                  Гаражный номер
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ fontFamily: "monospace", fontWeight: 600 }}
                >
                  {t.garageNumber || "—"}
                </Typography>
              </Box>
              <Box sx={{ textAlign: "right" }}>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block" }}
                >
                  Грузоподъёмность
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {t.payloadCapacity ? `${t.payloadCapacity} т` : "—"}
                </Typography>
              </Box>
            </Box>
          </Card>
        ))}
      </Stack>

      {/* Таблица ПК */}
      <TableContainer
        component={Paper}
        variant="outlined"
        sx={{ display: { xs: "none", md: "block" }, borderRadius: 2 }}
      >
        <Table>
          <TableHead sx={{ bgcolor: "grey.50" }}>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>Марка, модель</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Гос. номер</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Гаражный №</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Грузоподъёмность</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700 }}>
                Действия
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {trailers.map((t) => (
              <TableRow key={t.id} hover>
                <TableCell sx={{ fontWeight: 600 }}>{t.brandModel}</TableCell>
                <TableCell>
                  <LicensePlateBadge plate={t.licensePlate} />
                </TableCell>
                <TableCell sx={{ fontFamily: "monospace", fontWeight: 600 }}>
                  {t.garageNumber || "—"}
                </TableCell>
                <TableCell>
                  {t.payloadCapacity ? (
                    <Chip
                      label={`${t.payloadCapacity} т`}
                      size="small"
                      color="info"
                      variant="outlined"
                      sx={{ fontWeight: 600 }}
                    />
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell align="right">
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "flex-end",
                      alignItems: "center",
                      gap: 0.5,
                    }}
                  >
                    <Tooltip title="Редактировать прицеп">
                      <IconButton
                        size="small"
                        color="primary"
                        onClick={() => onEditTrailer(t)}
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Удалить прицеп">
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => onDeleteTrailer(t.id)}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );
}
