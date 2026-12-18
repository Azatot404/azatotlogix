"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  LinearProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme,
} from "@mui/material";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import DescriptionIcon from "@mui/icons-material/Description";
import RouteIcon from "@mui/icons-material/Route";
import LocalGasStationIcon from "@mui/icons-material/LocalGasStation";
import SpeedIcon from "@mui/icons-material/Speed";
import RefreshIcon from "@mui/icons-material/Refresh";
import AssessmentIcon from "@mui/icons-material/Assessment";
import type { FleetStatsResponse } from "@/app/waybills/waybillsApi";

type ChartMetric = "distance" | "waybills" | "fuel";

interface BreakdownItem {
  id: string;
  title: string;
  subtitle?: string;
  waybillsCount: number;
  closedCount: number;
  distanceKm: number;
  fuelGiven: number;
  fuelConsumed: number;
  avgConsumptionPer100: number | null;
}

const MONTH_LABELS_RU = [
  "Янв",
  "Фев",
  "Мар",
  "Апр",
  "Май",
  "Июн",
  "Июл",
  "Авг",
  "Сен",
  "Окт",
  "Ноя",
  "Дек",
];

function formatNum(val: number, decimals = 0): string {
  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  const label = MONTH_LABELS_RU[idx] || m;
  return `${label} '${String(y).slice(-2)}`;
}

function formatCompactKm(val: number): string {
  if (val >= 100000) return `${Math.round(val / 1000)}k`;
  if (val >= 1000) return `${(val / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return formatNum(val);
}

function BreakdownBarCard({
  title,
  subtitle,
  emptyText,
  items,
}: {
  title: string;
  subtitle: string;
  emptyText: string;
  items: BreakdownItem[];
}) {
  const theme = useTheme();
  const [metric, setMetric] = useState<ChartMetric>("distance");

  const maxMetric = useMemo(() => {
    if (items.length === 0) return 1;
    let maxVal = 0;
    for (const item of items) {
      if (metric === "distance") maxVal = Math.max(maxVal, item.distanceKm);
      else if (metric === "waybills") maxVal = Math.max(maxVal, item.waybillsCount);
      else maxVal = Math.max(maxVal, item.fuelGiven, item.fuelConsumed);
    }
    return maxVal > 0 ? maxVal : 1;
  }, [items, metric]);

  return (
    <Card variant="outlined" sx={{ height: "100%", borderRadius: 2.5 }}>
      <CardContent>
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1.5,
            mb: 2.5,
          }}
        >
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              {title}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {subtitle}
            </Typography>
          </Box>

          <ToggleButtonGroup
            size="small"
            exclusive
            value={metric}
            onChange={(_, val) => {
              if (val) setMetric(val);
            }}
          >
            <ToggleButton value="distance" sx={{ textTransform: "none" }}>
              Пробег
            </ToggleButton>
            <ToggleButton value="waybills" sx={{ textTransform: "none" }}>
              Путёвки
            </ToggleButton>
            <ToggleButton value="fuel" sx={{ textTransform: "none" }}>
              Топливо
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {items.length === 0 ? (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ py: 4, textAlign: "center" }}
          >
            {emptyText}
          </Typography>
        ) : (
          <Stack spacing={1.75}>
            {items.slice(0, 10).map((item) => {
              const distPct = Math.round((item.distanceKm / maxMetric) * 100);
              const wbPct = Math.round((item.waybillsCount / maxMetric) * 100);
              const givenPct = Math.round((item.fuelGiven / maxMetric) * 100);
              const consPct = Math.round((item.fuelConsumed / maxMetric) * 100);

              return (
                <Box key={item.id}>
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      mb: 0.5,
                      gap: 1,
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                      {item.title}{" "}
                      {item.subtitle && (
                        <Box
                          component="span"
                          sx={{ color: "text.secondary", fontWeight: 400 }}
                        >
                          ({item.subtitle})
                        </Box>
                      )}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ fontWeight: 700, flexShrink: 0 }}
                    >
                      {metric === "distance" && `${formatNum(item.distanceKm)} км`}
                      {metric === "waybills" &&
                        `${formatNum(item.waybillsCount)} шт. (закр. ${item.closedCount})`}
                      {metric === "fuel" &&
                        `Запр.: ${formatNum(item.fuelGiven, 0)} л · Расх.: ${formatNum(item.fuelConsumed, 0)} л`}
                    </Typography>
                  </Box>

                  {metric !== "fuel" ? (
                    <Box
                      sx={{
                        height: 12,
                        borderRadius: 999,
                        bgcolor: "action.hover",
                        overflow: "hidden",
                      }}
                    >
                      <Box
                        sx={{
                          height: "100%",
                          width: `${Math.max(metric === "distance" ? (item.distanceKm > 0 ? 3 : 0) : item.waybillsCount > 0 ? 3 : 0, metric === "distance" ? distPct : wbPct)}%`,
                          borderRadius: 999,
                          background:
                            metric === "distance"
                              ? `linear-gradient(90deg, ${theme.palette.primary.main}, ${theme.palette.info.main})`
                              : `linear-gradient(90deg, ${theme.palette.secondary.main}, ${theme.palette.primary.main})`,
                          transition: "width 0.35s ease",
                        }}
                      />
                    </Box>
                  ) : (
                    <Stack spacing={0.5}>
                      <Tooltip title={`Заправлено: ${formatNum(item.fuelGiven, 1)} л`}>
                        <Box
                          sx={{
                            height: 8,
                            borderRadius: 999,
                            bgcolor: "action.hover",
                            overflow: "hidden",
                          }}
                        >
                          <Box
                            sx={{
                              height: "100%",
                              width: `${Math.max(item.fuelGiven > 0 ? 3 : 0, givenPct)}%`,
                              borderRadius: 999,
                              bgcolor: theme.palette.success.main,
                              transition: "width 0.35s ease",
                            }}
                          />
                        </Box>
                      </Tooltip>
                      <Tooltip
                        title={`Израсходовано (факт): ${formatNum(item.fuelConsumed, 1)} л`}
                      >
                        <Box
                          sx={{
                            height: 8,
                            borderRadius: 999,
                            bgcolor: "action.hover",
                            overflow: "hidden",
                          }}
                        >
                          <Box
                            sx={{
                              height: "100%",
                              width: `${Math.max(item.fuelConsumed > 0 ? 3 : 0, consPct)}%`,
                              borderRadius: 999,
                              bgcolor: theme.palette.warning.main,
                              transition: "width 0.35s ease",
                            }}
                          />
                        </Box>
                      </Tooltip>
                    </Stack>
                  )}
                </Box>
              );
            })}

            {metric === "fuel" && (
              <Stack direction="row" spacing={2} sx={{ pt: 0.5 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                  <Box
                    sx={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      bgcolor: "success.main",
                    }}
                  />
                  <Typography variant="caption" color="text.secondary">
                    Заправлено (л)
                  </Typography>
                </Stack>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                  <Box
                    sx={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      bgcolor: "warning.main",
                    }}
                  />
                  <Typography variant="caption" color="text.secondary">
                    Израсходовано по факту (л)
                  </Typography>
                </Stack>
              </Stack>
            )}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

function BreakdownTableCard({
  title,
  entityColLabel,
  emptyText,
  items,
}: {
  title: string;
  entityColLabel: string;
  emptyText: string;
  items: BreakdownItem[];
}) {
  const maxDist = useMemo(
    () => Math.max(1, ...items.map((item) => item.distanceKm)),
    [items],
  );

  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
      <CardContent>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
          {title} ({items.length})
        </Typography>
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 700 }}>{entityColLabel}</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700 }}>
                  ПЛ (всего / закр.)
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>
                  Пробег
                </TableCell>
                <TableCell sx={{ fontWeight: 700, minWidth: 130 }}>
                  Доля пробега
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>
                  Заправлено
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>
                  Расход (факт)
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>
                  Ср. расход
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 3 }}>
                    <Typography variant="body2" color="text.secondary">
                      {emptyText}
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item) => {
                  const sharePct = Math.round((item.distanceKm / maxDist) * 100);
                  return (
                    <TableRow key={item.id} hover>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {item.title}
                        </Typography>
                        {item.subtitle && (
                          <Typography variant="caption" color="text.secondary">
                            {item.subtitle}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="center">
                        <Stack
                          direction="row"
                          spacing={0.5}
                          sx={{ justifyContent: "center", alignItems: "center" }}
                        >
                          <Chip size="small" label={item.waybillsCount} variant="outlined" />
                          <Typography variant="caption" color="text.secondary">
                            / {item.closedCount}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 600 }}>
                        {formatNum(item.distanceKm)} км
                      </TableCell>
                      <TableCell>
                        <LinearProgress
                          variant="determinate"
                          value={sharePct}
                          sx={{ height: 7, borderRadius: 999 }}
                        />
                      </TableCell>
                      <TableCell align="right">
                        {formatNum(item.fuelGiven, 1)} л
                      </TableCell>
                      <TableCell align="right">
                        {formatNum(item.fuelConsumed, 1)} л
                      </TableCell>
                      <TableCell align="right">
                        {item.avgConsumptionPer100 !== null
                          ? `${item.avgConsumptionPer100} л/100км`
                          : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </CardContent>
    </Card>
  );
}

interface FleetDashboardProps {
  stats: FleetStatsResponse | null;
  selectedMonth: string;
  onMonthChange: (nextMonth: string) => void;
  onRefresh: () => void;
  refreshing?: boolean;
}

export function FleetDashboard({
  stats,
  selectedMonth,
  onMonthChange,
  onRefresh,
  refreshing = false,
}: FleetDashboardProps) {
  const theme = useTheme();
  const summary = stats?.summary;
  const byMonth = stats?.byMonth ?? [];

  const vehicleItems = useMemo<BreakdownItem[]>(
    () =>
      (stats?.byVehicle ?? []).map((v) => ({
        id: v.vehicleId,
        title: v.brandModel,
        subtitle: v.licensePlate,
        waybillsCount: v.waybillsCount,
        closedCount: v.closedCount,
        distanceKm: v.distanceKm,
        fuelGiven: v.fuelGiven,
        fuelConsumed: v.fuelConsumed,
        avgConsumptionPer100: v.avgConsumptionPer100,
      })),
    [stats?.byVehicle],
  );

  const driverItems = useMemo<BreakdownItem[]>(
    () =>
      (stats?.byDriver ?? []).map((d) => ({
        id: d.driverId,
        title: d.fullName,
        subtitle: d.tabNumber ? `таб. № ${d.tabNumber}` : undefined,
        waybillsCount: d.waybillsCount,
        closedCount: d.closedCount,
        distanceKm: d.distanceKm,
        fuelGiven: d.fuelGiven,
        fuelConsumed: d.fuelConsumed,
        avgConsumptionPer100: d.avgConsumptionPer100,
      })),
    [stats?.byDriver],
  );

  const avgFleetConsumption = useMemo(() => {
    if (!summary || summary.totalDistanceKm <= 0 || summary.totalFuelConsumed <= 0) {
      return null;
    }
    return Number(
      ((summary.totalFuelConsumed / summary.totalDistanceKm) * 100).toFixed(1),
    );
  }, [summary]);

  const monthChartData = useMemo(() => {
    const maxDist = Math.max(1, ...byMonth.map((m) => m.distanceKm));
    const maxFuel = Math.max(
      1,
      ...byMonth.map((m) => Math.max(m.fuelGiven, m.fuelConsumed)),
    );
    return { maxDist, maxFuel };
  }, [byMonth]);

  return (
    <Stack spacing={3}>
      {/* Панель фильтров и быстрых переходов */}
      <Paper
        variant="outlined"
        sx={{
          p: 2,
          borderRadius: 2.5,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
          <TextField
            label="Период (месяц)"
            type="month"
            size="small"
            value={selectedMonth}
            onChange={(e) => onMonthChange(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ minWidth: 185 }}
          />
          {selectedMonth && (
            <Button
              size="small"
              variant="text"
              onClick={() => onMonthChange("")}
              sx={{ textTransform: "none" }}
            >
              За всё время
            </Button>
          )}
          <Button
            size="small"
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={onRefresh}
            disabled={refreshing}
            sx={{ textTransform: "none" }}
          >
            {refreshing ? "Обновление..." : "Обновить"}
          </Button>
        </Box>

        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
          <Button
            component={Link}
            href="/waybills"
            size="small"
            variant="contained"
            startIcon={<DescriptionIcon />}
            sx={{ textTransform: "none" }}
          >
            Путевые листы
          </Button>
          <Button
            component={Link}
            href="/monthly-register"
            size="small"
            variant="outlined"
            startIcon={<AssessmentIcon />}
            sx={{ textTransform: "none" }}
          >
            Реестр ГСМ
          </Button>
          <Button
            component={Link}
            href="/vehicles"
            size="small"
            variant="outlined"
            startIcon={<LocalShippingIcon />}
            sx={{ textTransform: "none" }}
          >
            Автопарк
          </Button>
        </Stack>
      </Paper>

      {/* 4 KPI карточки */}
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ height: "100%", borderRadius: 2.5 }}>
            <CardContent>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mb: 1 }}>
                <DescriptionIcon color="primary" />
                <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Путевые листы
                </Typography>
              </Stack>
              <Typography variant="h4" sx={{ fontWeight: 800 }}>
                {formatNum(summary?.totalWaybills ?? 0)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Закрыто: {formatNum(summary?.closedWaybills ?? 0)} · В работе:{" "}
                {formatNum(summary?.activeWaybills ?? 0)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ height: "100%", borderRadius: 2.5 }}>
            <CardContent>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mb: 1 }}>
                <RouteIcon color="info" />
                <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Общий пробег
                </Typography>
              </Stack>
              <Typography variant="h4" sx={{ fontWeight: 800 }}>
                {formatNum(summary?.totalDistanceKm ?? 0)} км
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Активных машин: {summary?.activeVehiclesCount ?? 0} из{" "}
                {summary?.vehiclesCount ?? 0}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ height: "100%", borderRadius: 2.5 }}>
            <CardContent>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mb: 1 }}>
                <LocalGasStationIcon color="success" />
                <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Заправлено топлива
                </Typography>
              </Stack>
              <Typography variant="h4" sx={{ fontWeight: 800 }}>
                {formatNum(summary?.totalFuelGiven ?? 0, 1)} л
              </Typography>
              <Typography variant="caption" color="text.secondary">
                По всем путевым листам
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ height: "100%", borderRadius: 2.5 }}>
            <CardContent>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mb: 1 }}>
                <SpeedIcon color="warning" />
                <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Расход топлива (факт)
                </Typography>
              </Stack>
              <Typography variant="h4" sx={{ fontWeight: 800 }}>
                {formatNum(summary?.totalFuelConsumed ?? 0, 1)} л
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {avgFleetConsumption !== null
                  ? `Средний: ${avgFleetConsumption} л / 100 км`
                  : "По закрытым путевым листам"}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Графики: Машины + Динамика по месяцам */}
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <BreakdownBarCard
            title="Статистика по машинам"
            subtitle="Сравнение автопарка по пробегу, количеству путёвок и топливу"
            emptyText="Нет данных по автомобилям за выбранный период"
            items={vehicleItems}
          />
        </Grid>

        {/* График динамики по месяцам (SVG) */}
        <Grid size={{ xs: 12, lg: 5 }}>
          <Card
            variant="outlined"
            sx={{
              height: "100%",
              borderRadius: 2.5,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <CardContent
              sx={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
              }}
            >
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                Динамика по месяцам
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", mb: 2 }}
              >
                Пробег (столбцы, км) и расход топлива (линия, л) за последние месяцы
              </Typography>

              {byMonth.length === 0 ? (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ py: 4, textAlign: "center" }}
                >
                  Пока недостаточно данных для графика
                </Typography>
              ) : (
                <Box
                  sx={{
                    flex: 1,
                    width: "100%",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    overflowX: "auto",
                  }}
                >
                  {(() => {
                    const width = 440;
                    const height = 380;
                    const padL = 16;
                    const padR = 16;
                    const padT = 30;
                    const padB = 34;
                    const plotW = width - padL - padR;
                    const plotH = height - padT - padB;
                    const count = byMonth.length;
                    const stepX = plotW / count;
                    const barW = Math.min(36, Math.max(14, stepX * 0.48));

                    const fuelPoints = byMonth.map((m, idx) => {
                      const x = padL + stepX * idx + stepX / 2;
                      const y =
                        padT +
                        plotH -
                        (m.fuelConsumed / monthChartData.maxFuel) * plotH * 0.85;
                      return { x, y, val: m.fuelConsumed };
                    });

                    const polylineStr = fuelPoints
                      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                      .join(" ");

                    return (
                      <svg
                        viewBox={`0 0 ${width} ${height}`}
                        style={{
                          width: "100%",
                          height: "100%",
                          minHeight: 300,
                          minWidth: 300,
                        }}
                      >
                        <defs>
                          <linearGradient id="fleetBarGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop
                              offset="0%"
                              stopColor={theme.palette.primary.main}
                              stopOpacity="0.9"
                            />
                            <stop
                              offset="100%"
                              stopColor={theme.palette.info.main}
                              stopOpacity="0.45"
                            />
                          </linearGradient>
                        </defs>

                        {[0.25, 0.5, 0.75, 1].map((ratio) => {
                          const y = padT + plotH * (1 - ratio);
                          return (
                            <line
                              key={ratio}
                              x1={padL}
                              y1={y}
                              x2={width - padR}
                              y2={y}
                              stroke={theme.palette.divider}
                              strokeDasharray="3 3"
                              strokeWidth={1}
                            />
                          );
                        })}

                        {byMonth.map((m, idx) => {
                          const barH = Math.max(
                            m.distanceKm > 0 ? 4 : 0,
                            (m.distanceKm / monthChartData.maxDist) * plotH,
                          );
                          const x = padL + stepX * idx + (stepX - barW) / 2;
                          const y = padT + plotH - barH;
                          return (
                            <g key={m.month}>
                              <title>
                                {`${formatMonthLabel(m.month)}: ${formatNum(m.distanceKm)} км · ${m.waybillsCount} ПЛ · Заправлено ${formatNum(m.fuelGiven, 0)} л · Расход ${formatNum(m.fuelConsumed, 0)} л`}
                              </title>
                              <rect
                                x={x}
                                y={y}
                                width={barW}
                                height={barH}
                                rx={4}
                                fill="url(#fleetBarGrad)"
                              />
                              <text
                                x={x + barW / 2}
                                y={height - 12}
                                textAnchor="middle"
                                fontSize="10"
                                fill={theme.palette.text.secondary}
                              >
                                {formatMonthLabel(m.month)}
                              </text>
                              {m.distanceKm > 0 && (
                                <text
                                  x={x + barW / 2}
                                  y={Math.max(14, y - 6)}
                                  textAnchor="middle"
                                  fontSize="9.5"
                                  fontWeight="600"
                                  fill={theme.palette.text.primary}
                                >
                                  {formatCompactKm(m.distanceKm)}
                                </text>
                              )}
                            </g>
                          );
                        })}

                        {fuelPoints.length > 1 && (
                          <polyline
                            fill="none"
                            stroke={theme.palette.warning.main}
                            strokeWidth={2.5}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={polylineStr}
                          />
                        )}

                        {fuelPoints.map((pt, idx) => (
                          <circle
                            key={byMonth[idx].month}
                            cx={pt.x}
                            cy={pt.y}
                            r={4}
                            fill={theme.palette.warning.main}
                            stroke={theme.palette.background.paper}
                            strokeWidth={1.5}
                          >
                            <title>{`Расход: ${formatNum(pt.val, 1)} л`}</title>
                          </circle>
                        ))}
                      </svg>
                    );
                  })()}

                  <Stack
                    direction="row"
                    spacing={2}
                    sx={{ justifyContent: "center", mt: 1 }}
                  >
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                      <Box
                        sx={{
                          width: 10,
                          height: 10,
                          borderRadius: 0.5,
                          bgcolor: "primary.main",
                        }}
                      />
                      <Typography variant="caption" color="text.secondary">
                        Пробег (км)
                      </Typography>
                    </Stack>
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                      <Box
                        sx={{
                          width: 10,
                          height: 10,
                          borderRadius: "50%",
                          bgcolor: "warning.main",
                        }}
                      />
                      <Typography variant="caption" color="text.secondary">
                        Расход топлива (л)
                      </Typography>
                    </Stack>
                  </Stack>
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* График по водителям */}
      <BreakdownBarCard
        title="Статистика по водителям"
        subtitle="Сравнение водителей по пробегу, количеству путёвок и топливу"
        emptyText="Нет данных по водителям за выбранный период"
        items={driverItems}
      />

      {/* Сводные таблицы */}
      <BreakdownTableCard
        title="Сводка по автомобилям"
        entityColLabel="Автомобиль"
        emptyText="Автомобили не найдены"
        items={vehicleItems}
      />

      <BreakdownTableCard
        title="Сводка по водителям"
        entityColLabel="Водитель"
        emptyText="Нет путевых листов по водителям за выбранный период"
        items={driverItems}
      />
    </Stack>
  );
}
