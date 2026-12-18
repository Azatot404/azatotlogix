"use client";

import { useState } from "react";
import {
  Grid,
  Card,
  CardContent,
  Box,
  Typography,
  TextField,
  Button,
  TableContainer,
  Paper,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  IconButton,
  Chip,
} from "@mui/material";
import WorkIcon from "@mui/icons-material/Work";
import BadgeIcon from "@mui/icons-material/Badge";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import { Position, LicenseCategory } from "../staffApi";

interface DictionariesSectionProps {
  positions: Position[];
  categories: LicenseCategory[];
  onCreatePosition: (data: {
    title: string;
    description?: string;
  }) => Promise<void>;
  onDeletePosition: (id: string) => Promise<void>;
  onCreateCategory: (data: {
    code: string;
    description?: string;
  }) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
}

export function DictionariesSection({
  positions,
  categories,
  onCreatePosition,
  onDeletePosition,
  onCreateCategory,
  onDeleteCategory,
}: DictionariesSectionProps) {
  const [newPosTitle, setNewPosTitle] = useState("");
  const [newPosDesc, setNewPosDesc] = useState("");
  const [posSubmitting, setPosSubmitting] = useState(false);

  const [newCatCode, setNewCatCode] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [catSubmitting, setCatSubmitting] = useState(false);

  const handlePosSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPosTitle.trim()) return;
    try {
      setPosSubmitting(true);
      await onCreatePosition({
        title: newPosTitle.trim(),
        description: newPosDesc.trim() || undefined,
      });
      setNewPosTitle("");
      setNewPosDesc("");
    } finally {
      setPosSubmitting(false);
    }
  };

  const handleCatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatCode.trim()) return;
    try {
      setCatSubmitting(true);
      await onCreateCategory({
        code: newCatCode.trim().toUpperCase(),
        description: newCatDesc.trim() || undefined,
      });
      setNewCatCode("");
      setNewCatDesc("");
    } finally {
      setCatSubmitting(false);
    }
  };

  return (
    <Grid
      container
      spacing={{ xs: 2, md: 3 }}
      sx={{ mb: { xs: 2.5, md: 3.5 }, width: "100%" }}
    >
      {/* Должности */}
      <Grid size={{ xs: 12, lg: 7 }}>
        <Card variant="outlined" sx={{ height: "100%", borderRadius: 3 }}>
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Box
              sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2.5 }}
            >
              <WorkIcon color="primary" fontSize="small" />
              <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
                Должности и специальности ({positions.length})
              </Typography>
            </Box>

            <Grid
              container
              spacing={1.5}
              component="form"
              onSubmit={handlePosSubmit}
              sx={{ mb: 2.5 }}
            >
              <Grid size={{ xs: 12, sm: 5 }}>
                <TextField
                  label="Название должности"
                  size="small"
                  fullWidth
                  value={newPosTitle}
                  onChange={(e) => setNewPosTitle(e.target.value)}
                  required
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Описание"
                  size="small"
                  fullWidth
                  value={newPosDesc}
                  onChange={(e) => setNewPosDesc(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 3 }}>
                <Button
                  type="submit"
                  variant="contained"
                  fullWidth
                  startIcon={<AddIcon />}
                  disabled={posSubmitting}
                  sx={{
                    textTransform: "none",
                    borderRadius: 2,
                    height: "100%",
                    minHeight: 40,
                  }}
                >
                  Добавить
                </Button>
              </Grid>
            </Grid>

            <TableContainer
              component={Paper}
              variant="outlined"
              sx={{
                maxHeight: 260,
                borderRadius: 2,
                width: "100%",
                overflowX: "auto",
              }}
            >
              <Table size="small" stickyHeader sx={{ width: "100%" }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "grey.50" }}>
                      Название
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "grey.50" }}>
                      Описание
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ fontWeight: 700, bgcolor: "grey.50" }}
                    >
                      Действия
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {positions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} align="center" sx={{ py: 3 }}>
                        <Typography variant="body2" color="text.secondary">
                          Должности пока не добавлены
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    positions.map((p) => (
                      <TableRow key={p.id} hover>
                        <TableCell sx={{ fontWeight: 600 }}>
                          {p.title}
                        </TableCell>
                        <TableCell sx={{ color: "text.secondary" }}>
                          {p.description || "—"}
                        </TableCell>
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => onDeletePosition(p.id)}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      </Grid>

      {/* Категории прав */}
      <Grid size={{ xs: 12, lg: 5 }}>
        <Card variant="outlined" sx={{ height: "100%", borderRadius: 3 }}>
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Box
              sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2.5 }}
            >
              <BadgeIcon color="primary" fontSize="small" />
              <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
                Категории прав ({categories.length})
              </Typography>
            </Box>

            <Grid
              container
              spacing={1.5}
              component="form"
              onSubmit={handleCatSubmit}
              sx={{ mb: 2.5 }}
            >
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Код (напр. CE)"
                  size="small"
                  fullWidth
                  value={newCatCode}
                  onChange={(e) => setNewCatCode(e.target.value)}
                  required
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Описание"
                  size="small"
                  fullWidth
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Button
                  type="submit"
                  variant="contained"
                  fullWidth
                  startIcon={<AddIcon />}
                  disabled={catSubmitting}
                  sx={{
                    textTransform: "none",
                    borderRadius: 2,
                    height: "100%",
                    minHeight: 40,
                  }}
                >
                  Добавить
                </Button>
              </Grid>
            </Grid>

            <TableContainer
              component={Paper}
              variant="outlined"
              sx={{
                maxHeight: 260,
                borderRadius: 2,
                width: "100%",
                overflowX: "auto",
              }}
            >
              <Table size="small" stickyHeader sx={{ width: "100%" }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "grey.50" }}>
                      Код
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "grey.50" }}>
                      Описание
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ fontWeight: 700, bgcolor: "grey.50" }}
                    >
                      Действие
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {categories.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} align="center" sx={{ py: 3 }}>
                        <Typography variant="body2" color="text.secondary">
                          Категории пока не добавлены
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    categories.map((c) => (
                      <TableRow key={c.id} hover>
                        <TableCell>
                          <Chip
                            label={c.code}
                            color="primary"
                            size="small"
                            variant="outlined"
                            sx={{ fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell sx={{ color: "text.secondary" }}>
                          {c.description || "—"}
                        </TableCell>
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => onDeleteCategory(c.id)}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}
