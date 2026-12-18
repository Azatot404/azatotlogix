"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Container,
  Typography,
  Box,
  Card,
  CardContent,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  CircularProgress,
  Alert,
} from "@mui/material";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import BadgeIcon from "@mui/icons-material/Badge";
import WorkIcon from "@mui/icons-material/Work";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";
import { fetchCategories, fetchDrivers, fetchPositions } from "@/services/api";
import {
  fetchFleetStats,
  type FleetStatsResponse,
} from "@/app/waybills/waybillsApi";
import { FleetDashboard } from "@/components/FleetDashboard";
import { subscribeRealtime } from "@/services/realtimeClient";

function HomeContent() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [drivers, setDrivers] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [fleetStats, setFleetStats] = useState<FleetStatsResponse | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [refreshingStats, setRefreshingStats] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async (month: string) => {
    setRefreshingStats(true);
    try {
      const statsData = await fetchFleetStats(month || undefined);
      setFleetStats(statsData);
    } finally {
      setRefreshingStats(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }

    let active = true;
    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const [driversData, positionsData, categoriesData, statsData] =
          await Promise.all([
            fetchDrivers().catch(() => []),
            fetchPositions(),
            fetchCategories(),
            fetchFleetStats(selectedMonth || undefined).catch(() => null),
          ]);
        if (!active) return;
        setDrivers(driversData);
        setPositions(positionsData);
        setCategories(categoriesData);
        setFleetStats(statsData);
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || "Ошибка подключения к бэкенду");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [authLoading, isAuthenticated, selectedMonth]);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeRealtime({
      onDataChanged: (event) => {
        if (event.entity === "waybills" || event.entity === "vehicles") {
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => {
            void loadStats(selectedMonth);
          }, 300);
        }
      },
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [authLoading, isAuthenticated, selectedMonth, loadStats]);

  if (loading) {
    return (
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "60vh",
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Container maxWidth="md" sx={{ mt: 8 }}>
        <Alert severity="error">Ошибка: {error}</Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: 6 }}>
      {/* Заголовок страницы */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 4 }}>
        <LocalShippingIcon color="primary" sx={{ fontSize: 40 }} />
        <Typography
          variant="h4"
          component="h1"
          color="text.primary"
          sx={{ fontWeight: "bold" }}
        >
          AzatotLogix — Управление транспортом
        </Typography>
      </Box>

      {/* Статистика и графики по автопарку */}
      <Box sx={{ mb: 5 }}>
        <FleetDashboard
          stats={fleetStats}
          selectedMonth={selectedMonth}
          onMonthChange={setSelectedMonth}
          onRefresh={() => void loadStats(selectedMonth)}
          refreshing={refreshingStats}
        />
      </Box>

      {/* Верхние карточки со статистикой / справочниками */}
      <Grid container spacing={4} sx={{ mb: 6 }}>
        {/* Должности */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Card elevation={2}>
            <CardContent>
              <Box
                sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}
              >
                <WorkIcon color="action" />
                <Typography variant="h6" component="h2">
                  Должности ({positions.length})
                </Typography>
              </Box>
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                {positions.map((p) => (
                  <Chip key={p.id} label={p.title} variant="outlined" />
                ))}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Категории прав */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Card elevation={2}>
            <CardContent>
              <Box
                sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}
              >
                <BadgeIcon color="action" />
                <Typography variant="h6" component="h2">
                  Категории прав ({categories.length})
                </Typography>
              </Box>
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                {categories.map((c) => (
                  <Chip
                    key={c.id}
                    label={c.code}
                    color="primary"
                    variant="filled"
                    size="small"
                  />
                ))}
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Таблица водителей и сотрудников */}
      <Card elevation={2}>
        <CardContent>
          <Typography variant="h5" component="h2" sx={{ mb: 3 }}>
            Список водителей и сотрудников
          </Typography>

          {drivers.length === 0 ? (
            <Typography color="text.secondary">
              Пока нет добавленных водителей.
            </Typography>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead sx={{ bgcolor: "grey.100" }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: "bold" }}>Таб. №</TableCell>
                    <TableCell sx={{ fontWeight: "bold" }}>ФИО</TableCell>
                    <TableCell sx={{ fontWeight: "bold" }}>Должность</TableCell>
                    <TableCell sx={{ fontWeight: "bold" }}>
                      Удостоверение
                    </TableCell>
                    <TableCell sx={{ fontWeight: "bold" }}>Категории</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {drivers.map((d) => (
                    <TableRow key={d.id} hover>
                      <TableCell sx={{ fontFamily: "monospace" }}>
                        {d.tabNumber || "—"}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 500 }}>
                        {`${d.lastName} ${d.firstName} ${d.middleName || ""}`}
                      </TableCell>
                      <TableCell>{d.position?.title || "—"}</TableCell>
                      <TableCell>
                        {d.license ? (
                          <Box>
                            <Typography
                              variant="body2"
                              sx={{ fontFamily: "monospace" }}
                            >
                              {d.license.number}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              от {d.license.issueDate?.slice(0, 10)}
                            </Typography>
                          </Box>
                        ) : (
                          <Typography variant="body2" color="text.disabled">
                            Нет прав
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Box
                          sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}
                        >
                          {d.license?.categories?.map((cat: any) => (
                            <Chip
                              key={cat.id}
                              label={cat.code}
                              size="small"
                              color="success"
                              variant="outlined"
                            />
                          ))}
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
    </Container>
  );
}

export default function Home() {
  return (
    <ProtectedRoute>
      <HomeContent />
    </ProtectedRoute>
  );
}
